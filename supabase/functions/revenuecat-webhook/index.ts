// @ts-nocheck
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, content-type, x-revenuecat-webhook-signature",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const UUID_RX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

function resolvePlanKey(productId: string): "monthly" | "annual" | "lifetime" {
  const mId = (Deno.env.get("REVENUECAT_MONTHLY_PRODUCT_ID") || "").trim();
  const aId = (Deno.env.get("REVENUECAT_ANNUAL_PRODUCT_ID") || "").trim();
  const lId = (Deno.env.get("REVENUECAT_LIFETIME_PRODUCT_ID") || "").trim();

  if (lId && productId === lId) return "lifetime";
  if (aId && productId === aId) return "annual";
  if (mId && productId === mId) return "monthly";

  const low = productId.toLowerCase();
  if (low.includes("lifetime")) return "lifetime";
  if (low.includes("annual") || low.includes("yearly") || low.includes("year")) return "annual";
  return "monthly";
}

function mapStore(rawStore: string | undefined): string {
  const s = String(rawStore || "").toUpperCase();
  if (s === "PLAY_STORE") return "play_store";
  if (s === "APP_STORE" || s === "MAC_APP_STORE") return "app_store";
  return s.toLowerCase() || "mobile";
}

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { status: 200, headers: corsHeaders });
  }

  if (req.method !== "POST") {
    return new Response("Method Not Allowed", { status: 405, headers: corsHeaders });
  }

  try {
    const expectedAuth = (Deno.env.get("REVENUECAT_WEBHOOK_AUTH") || "").trim();
    if (!expectedAuth) {
      console.error("REVENUECAT_WEBHOOK_AUTH is not configured");
      return new Response(JSON.stringify({ error: "Webhook auth not configured" }), { status: 500 });
    }

    const authHeader = (req.headers.get("authorization") || "").trim();
    const providedToken = authHeader.toLowerCase().startsWith("bearer ")
      ? authHeader.slice(7).trim()
      : authHeader;

    if (!providedToken || !timingSafeEqual(providedToken, expectedAuth)) {
      return new Response(JSON.stringify({ error: "Unauthorized RevenueCat webhook" }), { status: 401 });
    }

    const body = await req.json().catch(() => null);
    const event = body?.event;
    if (!event || !event.id || !event.type) {
      return new Response(JSON.stringify({ error: "Invalid RevenueCat webhook payload" }), { status: 400 });
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
    const supabase = createClient(supabaseUrl, serviceRoleKey);

    // Idempotency guard
    const { error: eventErr } = await supabase.from("billing_events").insert({
      provider: "revenuecat",
      event_id: String(event.id),
      event_type: String(event.type),
      payload: body,
    });
    if (eventErr) {
      if (eventErr.code === "23505") {
        return new Response(JSON.stringify({ received: true, duplicate: true }), { status: 200 });
      }
      throw eventErr;
    }

    const eventType = String(event.type).toUpperCase();
    if (eventType === "TEST") {
      return new Response(JSON.stringify({ received: true, test: true }), { status: 200, headers: corsHeaders });
    }

    const appUserId = String(event.app_user_id || event.original_app_user_id || "").trim();
    if (!UUID_RX.test(appUserId)) {
      // Anonymous RC user ID without Supabase UUID cannot be bound safely
      return new Response(JSON.stringify({ received: true, ignored: "non_uuid_app_user_id" }), {
        status: 200,
        headers: corsHeaders,
      });
    }

    // Never upsert billing rows for a user whose LiftTrove account has already been deleted
    const { data: existingProfile } = await supabase
      .from("profiles")
      .select("id")
      .eq("id", appUserId)
      .maybeSingle();
    if (!existingProfile?.id) {
      return new Response(JSON.stringify({ received: true, ignored: "user_deleted" }), {
        status: 200,
        headers: corsHeaders,
      });
    }

    const rawProductId =
      eventType === "PRODUCT_CHANGE" && event.new_product_id
        ? String(event.new_product_id)
        : String(event.product_id || "");
    const planKey = eventType === "NON_RENEWING_PURCHASE" ? "lifetime" : resolvePlanKey(rawProductId);
    const externalSubId = String(event.original_transaction_id || event.transaction_id || `${appUserId}_${planKey}`);
    const periodStart = typeof event.purchased_at_ms === "number" ? new Date(event.purchased_at_ms).toISOString() : null;
    const periodEnd = typeof event.expiration_at_ms === "number" ? new Date(event.expiration_at_ms).toISOString() : null;
    const graceEnd = typeof event.grace_period_expiration_at_ms === "number"
      ? new Date(event.grace_period_expiration_at_ms).toISOString()
      : null;

    await supabase.from("billing_customers").upsert({
      user_id: appUserId,
      revenuecat_app_user_id: appUserId,
      updated_at: new Date().toISOString(),
    });

    let nextStatus = "";
    let cancelAtPeriodEnd = false;
    let canceledAt: string | null = null;

    if (
      eventType === "INITIAL_PURCHASE" ||
      eventType === "RENEWAL" ||
      eventType === "UNCANCELLATION" ||
      eventType === "PRODUCT_CHANGE" ||
      eventType === "NON_RENEWING_PURCHASE" ||
      eventType === "REFUND_REVERSED"
    ) {
      nextStatus = event.period_type === "TRIAL" ? "trialing" : "active";
      cancelAtPeriodEnd = false;
    } else if (eventType === "CANCELLATION") {
      const reason = String(event.cancel_reason || "").toUpperCase();
      if (reason === "CUSTOMER_SUPPORT") {
        // Immediate store refund
        nextStatus = "refunded";
        cancelAtPeriodEnd = false;
      } else {
        // Voluntary cancel: keep Pro until expiration_at_ms
        nextStatus = "canceled";
        cancelAtPeriodEnd = true;
      }
      canceledAt = new Date().toISOString();
    } else if (eventType === "BILLING_ISSUE") {
      nextStatus = "past_due";
    } else if (eventType === "SUBSCRIPTION_PAUSED") {
      nextStatus = "paused";
    } else if (eventType === "EXPIRATION") {
      nextStatus = "expired";
      cancelAtPeriodEnd = true;
    } else {
      // Ignore informational / non-entitlement events (e.g. TRANSFER, INVOICE_ISSUANCE, EXPERIMENT_*)
      return new Response(JSON.stringify({ received: true, ignored: "unhandled_event_type", eventType }), {
        status: 200,
        headers: corsHeaders,
      });
    }

    await supabase.from("subscriptions").upsert(
      {
        user_id: appUserId,
        provider: "revenuecat",
        external_subscription_id: externalSubId,
        external_transaction_id: event.transaction_id ? String(event.transaction_id) : null,
        product_id: rawProductId || null,
        plan_key: planKey,
        status: nextStatus,
        store: mapStore(event.store),
        current_period_start: periodStart,
        current_period_end: planKey === "lifetime" ? null : periodEnd,
        cancel_at_period_end: cancelAtPeriodEnd,
        canceled_at: canceledAt,
        grace_period_expires_at: graceEnd,
        raw_metadata: {
          rc_event_type: eventType,
          cancel_reason: event.cancel_reason || null,
          expiration_reason: event.expiration_reason || null,
          environment: event.environment || null,
        },
        updated_at: new Date().toISOString(),
      },
      { onConflict: "provider,external_subscription_id" }
    );

    return new Response(JSON.stringify({ received: true }), { status: 200, headers: corsHeaders });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error("revenuecat-webhook error:", msg);
    return new Response(JSON.stringify({ error: msg }), { status: 500, headers: corsHeaders });
  }
});
