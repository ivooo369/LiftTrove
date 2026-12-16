// @ts-nocheck
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "content-type, paddle-signature",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function timingSafeEqualHex(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

async function verifyPaddleSignature(rawBody: string, headerValue: string, secret: string): Promise<boolean> {
  if (!headerValue || !secret) return false;
  const parts = headerValue.split(";").map((p) => p.trim());
  const tsPart = parts.find((p) => p.startsWith("ts="));
  const h1Parts = parts.filter((p) => p.startsWith("h1=")).map((p) => p.slice(3));
  if (!tsPart || h1Parts.length === 0) return false;

  const tsNum = Number(tsPart.slice(3));
  if (!Number.isFinite(tsNum)) return false;
  // Reject webhooks older than 5 minutes to prevent replay attacks
  if (Math.abs(Math.floor(Date.now() / 1000) - tsNum) > 300) {
    return false;
  }

  const signedPayload = `${tsPart.slice(3)}:${rawBody}`;
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const sigBytes = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(signedPayload));
  const computedHex = Array.from(new Uint8Array(sigBytes))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");

  return h1Parts.some((h1) => timingSafeEqualHex(computedHex, h1.toLowerCase()));
}

function getPaddleApiConfig() {
  const apiKey = (Deno.env.get("PADDLE_API_KEY") || "").trim();
  const env = (Deno.env.get("PADDLE_ENV") || "sandbox").trim().toLowerCase() === "production"
    ? "production"
    : "sandbox";
  const baseUrl = env === "production" ? "https://api.paddle.com" : "https://sandbox-api.paddle.com";
  return {
    apiKey,
    baseUrl,
    monthlyPrice: (Deno.env.get("PADDLE_PRICE_MONTHLY") || "").trim(),
    annualPrice: (Deno.env.get("PADDLE_PRICE_ANNUAL") || "").trim(),
    lifetimePrice: (Deno.env.get("PADDLE_PRICE_LIFETIME") || "").trim(),
  };
}

function resolvePlanKey(
  customPlan: string | undefined,
  priceId: string | null | undefined,
  cfg: ReturnType<typeof getPaddleApiConfig>
): "monthly" | "annual" | "lifetime" {
  if (priceId && priceId === cfg.lifetimePrice) return "lifetime";
  if (priceId && priceId === cfg.annualPrice) return "annual";
  if (priceId && priceId === cfg.monthlyPrice) return "monthly";
  if (customPlan === "lifetime" || customPlan === "annual" || customPlan === "monthly") return customPlan;
  return "monthly";
}

function mapPaddleStatus(rawStatus: string | undefined): string {
  const s = String(rawStatus || "").toLowerCase();
  if (s === "canceled") return "canceled";
  if (s === "past_due") return "past_due";
  if (s === "paused") return "paused";
  if (s === "trialing") return "trialing";
  return "active";
}

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { status: 200, headers: corsHeaders });
  }

  if (req.method !== "POST") {
    return new Response("Method Not Allowed", { status: 405, headers: corsHeaders });
  }

  try {
    const rawBody = await req.text();
    const webhookSecret = (Deno.env.get("PADDLE_WEBHOOK_SECRET") || "").trim();
    const sigHeader = req.headers.get("paddle-signature") || "";

    if (!webhookSecret) {
      console.error("PADDLE_WEBHOOK_SECRET is not configured");
      return new Response(JSON.stringify({ error: "Webhook secret not configured" }), { status: 500 });
    }

    const verified = await verifyPaddleSignature(rawBody, sigHeader, webhookSecret);
    if (!verified) {
      return new Response(JSON.stringify({ error: "Invalid Paddle signature" }), { status: 401 });
    }

    const payload = JSON.parse(rawBody);
    const eventId = String(payload?.event_id || "");
    const eventType = String(payload?.event_type || "");
    const data = payload?.data || {};

    if (!eventId || !eventType) {
      return new Response(JSON.stringify({ error: "Invalid Paddle payload" }), { status: 400 });
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
    const supabase = createClient(supabaseUrl, serviceRoleKey);

    // Idempotency guard
    const { error: eventInsertErr } = await supabase.from("billing_events").insert({
      provider: "paddle",
      event_id: eventId,
      event_type: eventType,
      payload,
    });
    if (eventInsertErr) {
      if (eventInsertErr.code === "23505") {
        return new Response(JSON.stringify({ received: true, duplicate: true }), { status: 200 });
      }
      throw eventInsertErr;
    }

    const cfg = getPaddleApiConfig();

    // Resolve user_id via custom_data or billing_customers fallback
    let userId: string | null =
      typeof data?.custom_data?.user_id === "string" ? data.custom_data.user_id : null;
    const customerId: string | null =
      typeof data?.customer_id === "string" ? data.customer_id : null;

    if (!userId && customerId) {
      const { data: custRow } = await supabase
        .from("billing_customers")
        .select("user_id")
        .eq("paddle_customer_id", customerId)
        .maybeSingle();
      userId = custRow?.user_id ?? null;
    }

    if (userId) {
      const { data: existingProfile } = await supabase
        .from("profiles")
        .select("id")
        .eq("id", userId)
        .maybeSingle();

      if (!existingProfile) {
        return new Response(
          JSON.stringify({ received: true, ignored: "user_deleted" }),
          { status: 200, headers: corsHeaders }
        );
      }
    }

    if (userId && customerId) {
      await supabase.from("billing_customers").upsert({
        user_id: userId,
        paddle_customer_id: customerId,
        revenuecat_app_user_id: userId,
        updated_at: new Date().toISOString(),
      });
    }

    // 1. Subscription lifecycle events
    if (
      eventType === "subscription.created" ||
      eventType === "subscription.activated" ||
      eventType === "subscription.updated" ||
      eventType === "subscription.past_due" ||
      eventType === "subscription.paused" ||
      eventType === "subscription.resumed" ||
      eventType === "subscription.canceled"
    ) {
      if (userId && data?.id) {
        const priceId = data?.items?.[0]?.price?.id || null;
        const productId = data?.items?.[0]?.price?.product_id || null;
        const planKey = resolvePlanKey(data?.custom_data?.plan_key, priceId, cfg);
        const hasCancelSchedule = data?.scheduled_change?.action === "cancel";
        const mappedStatus = mapPaddleStatus(data?.status);

        await supabase.from("subscriptions").upsert(
          {
            user_id: userId,
            provider: "paddle",
            external_subscription_id: data.id,
            product_id: productId,
            price_id: priceId,
            plan_key: planKey === "lifetime" ? "monthly" : planKey,
            status: mappedStatus,
            store: "web",
            current_period_start: data?.current_billing_period?.starts_at || null,
            current_period_end: data?.current_billing_period?.ends_at || null,
            cancel_at_period_end: hasCancelSchedule,
            canceled_at: data?.canceled_at || (hasCancelSchedule ? new Date().toISOString() : null),
            raw_metadata: { paddle_status: data?.status, scheduled_change: data?.scheduled_change || null },
            updated_at: new Date().toISOString(),
          },
          { onConflict: "provider,external_subscription_id" }
        );
      }
    }

    // 2. One-time Lifetime transaction completion
    if (eventType === "transaction.completed" && userId && data?.id) {
      const priceId = data?.items?.[0]?.price?.id || data?.items?.[0]?.price_id || null;
      const productId = data?.items?.[0]?.price?.product_id || null;
      const planKey = resolvePlanKey(data?.custom_data?.plan_key, priceId, cfg);

      if (planKey === "lifetime" || !data?.subscription_id) {
        await supabase.from("subscriptions").upsert(
          {
            user_id: userId,
            provider: "paddle",
            external_transaction_id: data.id,
            product_id: productId,
            price_id: priceId,
            plan_key: "lifetime",
            status: "active",
            store: "web",
            current_period_start: data?.billed_at || new Date().toISOString(),
            current_period_end: null,
            cancel_at_period_end: false,
            raw_metadata: { transaction_status: data?.status },
            updated_at: new Date().toISOString(),
          },
          { onConflict: "provider,external_transaction_id" }
        );

        // Cancel any lingering recurring Paddle subscription immediately so user isn't billed after Lifetime upgrade
        if (cfg.apiKey) {
          const { data: recurringSubs } = await supabase
            .from("subscriptions")
            .select("id, external_subscription_id")
            .eq("user_id", userId)
            .eq("provider", "paddle")
            .neq("plan_key", "lifetime")
            .in("status", ["active", "trialing", "past_due"]);

          for (const rec of recurringSubs || []) {
            if (!rec.external_subscription_id) continue;
            await fetch(`${cfg.baseUrl}/subscriptions/${encodeURIComponent(rec.external_subscription_id)}/cancel`, {
              method: "POST",
              headers: {
                Authorization: `Bearer ${cfg.apiKey}`,
                "Content-Type": "application/json",
              },
              body: JSON.stringify({ effective_from: "immediately" }),
            }).catch((e) => console.warn("Failed auto-cancel prior sub after lifetime:", e));

            await supabase
              .from("subscriptions")
              .update({ status: "canceled", cancel_at_period_end: false, current_period_end: new Date().toISOString() })
              .eq("id", rec.id);
          }
        }
      }
    }

    // 3. Full refunds & chargebacks immediately revoke entitlement (keep access on partial goodwill refunds)
    if (eventType === "adjustment.created" || eventType === "adjustment.updated") {
      const action = String(data?.action || "").toLowerCase();
      const adjStatus = String(data?.status || "").toLowerCase();
      const adjType = String(data?.type || "full").toLowerCase();
      const shouldRevoke =
        adjStatus === "approved" &&
        (action === "chargeback" || (action === "refund" && adjType !== "partial"));

      if (shouldRevoke) {
        if (data?.subscription_id) {
          await supabase
            .from("subscriptions")
            .update({ status: "refunded", updated_at: new Date().toISOString() })
            .eq("provider", "paddle")
            .eq("external_subscription_id", data.subscription_id);
        } else if (data?.transaction_id) {
          await supabase
            .from("subscriptions")
            .update({ status: "refunded", updated_at: new Date().toISOString() })
            .eq("provider", "paddle")
            .eq("external_transaction_id", data.transaction_id);
        }
      }
    }

    return new Response(JSON.stringify({ received: true }), { status: 200, headers: corsHeaders });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error("paddle-webhook error:", msg);
    return new Response(JSON.stringify({ error: msg }), { status: 500, headers: corsHeaders });
  }
});
