// @ts-nocheck
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

type PlanKey = "monthly" | "annual" | "lifetime";

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function getPaddleConfig() {
  const apiKey = (Deno.env.get("PADDLE_API_KEY") || "").trim();
  const env = (Deno.env.get("PADDLE_ENV") || "sandbox").trim().toLowerCase() === "production"
    ? "production"
    : "sandbox";
  const baseUrl = env === "production"
    ? "https://api.paddle.com"
    : "https://sandbox-api.paddle.com";
  const prices: Record<PlanKey, string> = {
    monthly: (Deno.env.get("PADDLE_PRICE_MONTHLY") || "").trim(),
    annual: (Deno.env.get("PADDLE_PRICE_ANNUAL") || "").trim(),
    lifetime: (Deno.env.get("PADDLE_PRICE_LIFETIME") || "").trim(),
  };
  return { apiKey, env, baseUrl, prices };
}

async function paddleFetch(baseUrl: string, apiKey: string, path: string, init: RequestInit = {}) {
  const res = await fetch(`${baseUrl}${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
      ...(init.headers || {}),
    },
  });
  const json = await res.json().catch(() => null);
  if (!res.ok) {
    const detail = json?.error?.detail || json?.error?.code || `Paddle API HTTP ${res.status}`;
    throw new Error(detail);
  }
  return json?.data;
}

function resolvePlanKey(
  priceId: string | null | undefined,
  prices: Record<PlanKey, string>,
  customPlan?: string | null
): PlanKey {
  if (priceId) {
    if (priceId === prices.lifetime) return "lifetime";
    if (priceId === prices.annual) return "annual";
    if (priceId === prices.monthly) return "monthly";
  }
  if (customPlan === "lifetime" || customPlan === "annual" || customPlan === "monthly") {
    return customPlan;
  }
  return "monthly";
}

function mapPaddleStatus(rawStatus: string | null | undefined, hasCancelSchedule: boolean): string {
  const s = String(rawStatus || "").toLowerCase();
  if (s === "canceled") return "canceled";
  if (s === "past_due") return "past_due";
  if (s === "paused") return "paused";
  if (s === "trialing") return "trialing";
  return hasCancelSchedule ? "active" : "active";
}

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { status: 200, headers: corsHeaders });
  }

  if (req.method !== "POST") {
    return jsonResponse({ error: "METHOD_NOT_ALLOWED", message: "Method not allowed." }, 405);
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
    const supabase = createClient(supabaseUrl, serviceRoleKey);

    const authHeader = req.headers.get("authorization") || "";
    const token = authHeader.toLowerCase().startsWith("bearer ")
      ? authHeader.slice(7).trim()
      : "";
    if (!token) {
      return jsonResponse({ error: "UNAUTHORIZED", message: "Please sign in first." }, 401);
    }

    const { data: userData, error: userErr } = await supabase.auth.getUser(token);
    const user = userData?.user;
    if (userErr || !user) {
      return jsonResponse({ error: "UNAUTHORIZED", message: "Invalid or expired session." }, 401);
    }

    const body = await req.json().catch(() => ({}));
    const action = String(body?.action || "create_checkout");

    const { apiKey, env, baseUrl, prices } = getPaddleConfig();
    if (!apiKey && action !== "cancel_for_account_deletion") {
      return jsonResponse(
        {
          error: "BILLING_NOT_CONFIGURED",
          message: "Paddle billing is not configured on the server yet (missing PADDLE_API_KEY).",
        },
        503
      );
    }

    // Load authoritative entitlement & existing subscriptions
    await supabase.rpc("recalculate_user_subscription_tier", { p_user_id: user.id });

    const [{ data: profile }, { data: subs }, { data: billingCust }] = await Promise.all([
      supabase.from("profiles").select("subscription_tier, full_name, username").eq("id", user.id).maybeSingle(),
      supabase.from("subscriptions").select("*").eq("user_id", user.id).order("updated_at", { ascending: false }),
      supabase.from("billing_customers").select("*").eq("user_id", user.id).maybeSingle(),
    ]);

    const activeSubs = (subs || []).filter((s: any) => {
      if (s.plan_key === "lifetime" && s.status === "active") return true;
      if (s.status === "active" || s.status === "trialing" || s.status === "past_due") return true;
      if (s.status === "canceled" && s.current_period_end && new Date(s.current_period_end).getTime() > Date.now()) {
        return true;
      }
      return false;
    });

    const activeMobileSub = activeSubs.find((s: any) => s.provider === "revenuecat");
    const activePaddleSub = activeSubs.find((s: any) => s.provider === "paddle" && s.plan_key !== "lifetime");
    const hasLifetime = profile?.subscription_tier === "lifetime" || activeSubs.some((s: any) => s.plan_key === "lifetime");

    // 1. Sync & verify right after Paddle Overlay closes (before/alongside webhook)
    if (action === "refresh_entitlement") {
      const txnId = typeof body?.transactionId === "string" ? body.transactionId.trim() : "";
      if (txnId) {
        const txn = await paddleFetch(
          baseUrl,
          apiKey,
          `/transactions/${encodeURIComponent(txnId)}?include=subscription`
        );
        const txnUserId = txn?.custom_data?.user_id;
        if (txn && (!txnUserId || txnUserId === user.id)) {
          if (txn.customer_id) {
            await supabase.from("billing_customers").upsert({
              user_id: user.id,
              paddle_customer_id: txn.customer_id,
              revenuecat_app_user_id: user.id,
              updated_at: new Date().toISOString(),
            });
          }

          const priceId = txn?.items?.[0]?.price?.id || txn?.items?.[0]?.price_id || null;
          const planKey = resolvePlanKey(priceId, prices, txn?.custom_data?.plan_key);
          const txnDone = txn.status === "completed" || txn.status === "paid" || txn.status === "billed";

          if (txnDone && txn.subscription_id) {
            const sub = txn.subscription || (await paddleFetch(baseUrl, apiKey, `/subscriptions/${encodeURIComponent(txn.subscription_id)}`));
            if (sub) {
              const hasCancel = sub?.scheduled_change?.action === "cancel";
              await supabase.from("subscriptions").upsert(
                {
                  user_id: user.id,
                  provider: "paddle",
                  external_subscription_id: sub.id,
                  external_transaction_id: txn.id,
                  product_id: sub?.items?.[0]?.price?.product_id || null,
                  price_id: sub?.items?.[0]?.price?.id || priceId,
                  plan_key: planKey === "lifetime" ? "monthly" : planKey,
                  status: mapPaddleStatus(sub.status, hasCancel),
                  store: "web",
                  current_period_start: sub?.current_billing_period?.starts_at || null,
                  current_period_end: sub?.current_billing_period?.ends_at || null,
                  cancel_at_period_end: hasCancel,
                  canceled_at: sub.canceled_at || null,
                  updated_at: new Date().toISOString(),
                },
                { onConflict: "provider,external_subscription_id" }
              );
            }
          } else if (txnDone && planKey === "lifetime") {
            await supabase.from("subscriptions").upsert(
              {
                user_id: user.id,
                provider: "paddle",
                external_transaction_id: txn.id,
                product_id: txn?.items?.[0]?.price?.product_id || null,
                price_id: priceId,
                plan_key: "lifetime",
                status: "active",
                store: "web",
                current_period_start: txn.billed_at || new Date().toISOString(),
                current_period_end: null,
                cancel_at_period_end: false,
                updated_at: new Date().toISOString(),
              },
              { onConflict: "provider,external_transaction_id" }
            );

            // Fallback auto-cancel prior recurring Paddle sub immediately if webhook hasn't arrived yet
            const { data: recurringSubs } = await supabase
              .from("subscriptions")
              .select("id, external_subscription_id")
              .eq("user_id", user.id)
              .eq("provider", "paddle")
              .neq("plan_key", "lifetime")
              .in("status", ["active", "trialing", "past_due"]);

            for (const rec of recurringSubs || []) {
              if (!rec.external_subscription_id) continue;
              await paddleFetch(
                baseUrl,
                apiKey,
                `/subscriptions/${encodeURIComponent(rec.external_subscription_id)}/cancel`,
                {
                  method: "POST",
                  body: JSON.stringify({ effective_from: "immediately" }),
                }
              ).catch((e) => console.warn("Fallback auto-cancel after lifetime skipped/failed:", e));

              await supabase
                .from("subscriptions")
                .update({
                  status: "canceled",
                  cancel_at_period_end: false,
                  current_period_end: new Date().toISOString(),
                  updated_at: new Date().toISOString(),
                })
                .eq("id", rec.id);
            }
          }
        }
      }

      const { data: syncData } = await supabase.rpc("recalculate_user_subscription_tier", {
        p_user_id: user.id,
      });
      const { data: latestSubs } = await supabase
        .from("subscriptions")
        .select("id, provider, plan_key, status, store, current_period_start, current_period_end, cancel_at_period_end, canceled_at, updated_at")
        .eq("user_id", user.id)
        .order("updated_at", { ascending: false });

      const priorityRank = (s: any): number => {
        if (s.plan_key === "lifetime" && s.status === "active") return 0;
        if (s.status === "active" || s.status === "trialing" || s.status === "past_due") return 1;
        if (s.status === "canceled" && s.current_period_end && new Date(s.current_period_end).getTime() > Date.now()) return 2;
        return 3;
      };
      const primarySub = [...(latestSubs || [])].sort((a, b) => priorityRank(a) - priorityRank(b))[0] ?? null;

      return jsonResponse({
        success: true,
        tier: syncData || "free",
        subscription: primarySub,
      });
    }

    // 2. Customer Portal URL for 1-click cancellation / payment method / invoices
    if (action === "create_portal_session") {
      if (activeMobileSub && !activePaddleSub) {
        return jsonResponse(
          {
            error: "MANAGED_BY_MOBILE_STORE",
            message: "Your subscription is billed via Google Play. Please manage it in your Google Play settings.",
          },
          409
        );
      }

      const customerId = billingCust?.paddle_customer_id;
      if (!customerId) {
        return jsonResponse(
          { error: "NO_BILLING_ACCOUNT", message: "No Web billing profile found for your account yet." },
          404
        );
      }

      const payload: Record<string, unknown> = {};
      if (activePaddleSub?.external_subscription_id) {
        payload["subscription_ids"] = [activePaddleSub.external_subscription_id];
      }

      const portal = await paddleFetch(
        baseUrl,
        apiKey,
        `/customers/${encodeURIComponent(customerId)}/portal-sessions`,
        { method: "POST", body: JSON.stringify(payload) }
      );

      const portalUrl =
        portal?.urls?.general?.overview ||
        portal?.urls?.subscriptions?.[0]?.update_subscription_payment_method ||
        portal?.urls?.subscriptions?.[0]?.cancel_subscription;

      if (!portalUrl) {
        return jsonResponse({ error: "PORTAL_UNAVAILABLE", message: "Could not create billing portal session." }, 502);
      }

      return jsonResponse({ success: true, portalUrl });
    }

    // 3. Schedule cancel at period end or resume scheduled cancel directly
    if (action === "cancel_subscription" || action === "resume_subscription") {
      if (!activePaddleSub?.external_subscription_id) {
        return jsonResponse({ error: "NO_ACTIVE_SUB", message: "No active Web recurring subscription found." }, 404);
      }

      const subId = activePaddleSub.external_subscription_id;
      const updated = action === "cancel_subscription"
        ? await paddleFetch(baseUrl, apiKey, `/subscriptions/${encodeURIComponent(subId)}/cancel`, {
            method: "POST",
            body: JSON.stringify({ effective_from: "next_billing_period" }),
          })
        : await paddleFetch(baseUrl, apiKey, `/subscriptions/${encodeURIComponent(subId)}`, {
            method: "PATCH",
            body: JSON.stringify({ scheduled_change: null }),
          });

      const hasCancelSchedule = updated?.scheduled_change?.action === "cancel";
      await supabase
        .from("subscriptions")
        .update({
          status: mapPaddleStatus(updated?.status, hasCancelSchedule),
          cancel_at_period_end: updated?.status === "canceled" || hasCancelSchedule,
          canceled_at: updated?.canceled_at || (action === "cancel_subscription" ? new Date().toISOString() : null),
          current_period_end: updated?.current_billing_period?.ends_at || activePaddleSub.current_period_end,
          updated_at: new Date().toISOString(),
        })
        .eq("id", activePaddleSub.id);

      const { data: tier } = await supabase.rpc("recalculate_user_subscription_tier", { p_user_id: user.id });
      return jsonResponse({ success: true, tier: tier || "free" });
    }

    // 3b. Cancel all active recurring Paddle subscriptions immediately before deleting account
    if (action === "cancel_for_account_deletion") {
      const recurringToCancel = (subs || []).filter(
        (s: any) =>
          s.provider === "paddle" &&
          s.plan_key !== "lifetime" &&
          s.external_subscription_id &&
          ["active", "trialing", "past_due", "paused"].includes(String(s.status || "").toLowerCase())
      );

      if (recurringToCancel.length > 0 && !apiKey) {
        return jsonResponse(
          {
            error: "BILLING_NOT_CONFIGURED",
            message: "Paddle billing is not configured on the server yet (missing PADDLE_API_KEY).",
          },
          503
        );
      }

      for (const rec of recurringToCancel) {
        try {
          await paddleFetch(
            baseUrl,
            apiKey,
            `/subscriptions/${encodeURIComponent(rec.external_subscription_id)}/cancel`,
            {
              method: "POST",
              body: JSON.stringify({ effective_from: "immediately" }),
            }
          );
        } catch (cancelErr) {
          const errMsg = cancelErr instanceof Error ? cancelErr.message.toLowerCase() : String(cancelErr).toLowerCase();
          // Already canceled / finished in Paddle is safe to treat as resolved
          if (!errMsg.includes("canceled") && !errMsg.includes("cancelled")) {
            throw cancelErr;
          }
        }

        await supabase
          .from("subscriptions")
          .update({
            status: "canceled",
            cancel_at_period_end: false,
            canceled_at: new Date().toISOString(),
            current_period_end: new Date().toISOString(),
            updated_at: new Date().toISOString(),
          })
          .eq("id", rec.id);
      }

      return jsonResponse({ success: true, canceledCount: recurringToCancel.length });
    }

    // 4. Create checkout or switch Monthly <-> Annual plan cleanly without double-charging
    if (action === "create_checkout") {
      const planKey = String(body?.planKey || "") as PlanKey;
      if (planKey !== "monthly" && planKey !== "annual" && planKey !== "lifetime") {
        return jsonResponse({ error: "INVALID_PLAN", message: "Invalid subscription plan." }, 400);
      }

      const targetPriceId = prices[planKey];
      if (!targetPriceId) {
        return jsonResponse(
          {
            error: "PRICE_NOT_CONFIGURED",
            message: `Paddle price ID for "${planKey}" is not configured yet (PADDLE_PRICE_${planKey.toUpperCase()}).`,
          },
          503
        );
      }

      if (hasLifetime) {
        return jsonResponse(
          { error: "ALREADY_LIFETIME", message: "You already own the Lifetime Pass." },
          409
        );
      }

      if (activeMobileSub && !(planKey === "lifetime" && activeMobileSub.cancel_at_period_end)) {
        return jsonResponse(
          {
            error: "MANAGED_BY_MOBILE_STORE",
            message: "Your Pro plan is currently active via Google Play. Please manage or cancel it in Google Play first to avoid duplicate charges.",
          },
          409
        );
      }

      if (activePaddleSub && planKey !== "lifetime") {
        if (activePaddleSub.status === "past_due") {
          return jsonResponse(
            {
              error: "PAYMENT_PAST_DUE",
              message: "Your current payment is past due. Please update your payment method in the Billing Portal before switching plans.",
            },
            409
          );
        }

        if (activePaddleSub.plan_key === planKey && !activePaddleSub.cancel_at_period_end) {
          return jsonResponse(
            { error: "ALREADY_ON_PLAN", message: `You are already subscribed to the ${planKey} plan.` },
            409
          );
        }

        // Paddle requires immediate/do_not_bill proration for billing interval changes;
        // prorated_immediately preserves unused Annual value as customer credit on downgrades too.
        const prorationMode = "prorated_immediately";

        const subPath = `/subscriptions/${encodeURIComponent(activePaddleSub.external_subscription_id)}`;
        if (activePaddleSub.cancel_at_period_end) {
          await paddleFetch(baseUrl, apiKey, subPath, {
            method: "PATCH",
            body: JSON.stringify({ scheduled_change: null }),
          });
        }

        const switchBody = JSON.stringify({
          items: [{ price_id: targetPriceId, quantity: 1 }],
          proration_billing_mode: prorationMode,
          custom_data: { user_id: user.id, plan_key: planKey },
        });

        let updatedSub: any;
        try {
          updatedSub = await paddleFetch(baseUrl, apiKey, subPath, {
            method: "PATCH",
            body: switchBody,
          });
        } catch (switchErr) {
          const errMsg = switchErr instanceof Error ? switchErr.message.toLowerCase() : String(switchErr).toLowerCase();
          if (errMsg.includes("scheduled_change") || errMsg.includes("scheduled change")) {
            await paddleFetch(baseUrl, apiKey, subPath, {
              method: "PATCH",
              body: JSON.stringify({ scheduled_change: null }),
            });
            updatedSub = await paddleFetch(baseUrl, apiKey, subPath, {
              method: "PATCH",
              body: switchBody,
            });
          } else {
            throw switchErr;
          }
        }

        await supabase
          .from("subscriptions")
          .update({
            plan_key: planKey,
            price_id: targetPriceId,
            status: mapPaddleStatus(updatedSub?.status, false),
            cancel_at_period_end: false,
            canceled_at: null,
            current_period_start: updatedSub?.current_billing_period?.starts_at || activePaddleSub.current_period_start,
            current_period_end: updatedSub?.current_billing_period?.ends_at || activePaddleSub.current_period_end,
            updated_at: new Date().toISOString(),
          })
          .eq("id", activePaddleSub.id);

        await supabase.rpc("recalculate_user_subscription_tier", { p_user_id: user.id });

        return jsonResponse({
          success: true,
          mode: "switched",
          planKey,
          environment: env,
        });
      }

      // Ensure Paddle Customer exists for this user
      let paddleCustomerId = billingCust?.paddle_customer_id || "";
      if (!paddleCustomerId && user.email) {
        const createdCust = await paddleFetch(baseUrl, apiKey, "/customers", {
          method: "POST",
          body: JSON.stringify({
            email: user.email,
            name: profile?.full_name || profile?.username || undefined,
            custom_data: { user_id: user.id },
          }),
        }).catch(async () => {
          // If customer with same email already exists in Paddle, look them up
          const search = await paddleFetch(
            baseUrl,
            apiKey,
            `/customers?email=${encodeURIComponent(user.email!)}`
          );
          return Array.isArray(search) ? search[0] : null;
        });

        if (createdCust?.id) {
          paddleCustomerId = createdCust.id;
          await supabase.from("billing_customers").upsert({
            user_id: user.id,
            paddle_customer_id: paddleCustomerId,
            revenuecat_app_user_id: user.id,
            updated_at: new Date().toISOString(),
          });
        }
      }

      const txnPayload: Record<string, unknown> = {
        items: [{ price_id: targetPriceId, quantity: 1 }],
        custom_data: { user_id: user.id, plan_key: planKey },
      };
      if (paddleCustomerId) {
        txnPayload["customer_id"] = paddleCustomerId;
      }

      const txn = await paddleFetch(baseUrl, apiKey, "/transactions", {
        method: "POST",
        body: JSON.stringify(txnPayload),
      });

      return jsonResponse({
        success: true,
        mode: "checkout",
        transactionId: txn?.id,
        checkoutUrl: txn?.checkout?.url || null,
        environment: env,
      });
    }

    return jsonResponse({ error: "INVALID_ACTION", message: "Unsupported billing action." }, 400);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error("paddle-checkout error:", msg);
    return jsonResponse({ error: "SERVER_ERROR", message: msg }, 500);
  }
});
