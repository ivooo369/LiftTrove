// @ts-nocheck
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-webhook-secret",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const EVENT_LABELS: Record<string, string> = {
  auto_quarantine: "Auto-Quarantine",
  auto_suspension: "Auto-Suspension",
  subscription_change: "Subscription & Billing",
  ai_outage: "AI Coach Outage",
  user_signup: "Athlete Signup",
  account_deleted: "Account Deletion",
};

const SEVERITY_COLORS: Record<string, { hex: string; int: number }> = {
  urgent: { hex: "#ff7675", int: 0xff7675 },
  warning: { hex: "#ffc409", int: 0xffc409 },
  success: { hex: "#2dd55b", int: 0x2dd55b },
  info: { hex: "#00e5ff", int: 0x00e5ff },
};

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function formatKey(key: string): string {
  return key
    .replace(/_/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { status: 200, headers: corsHeaders });
  }

  try {
    const expectedSecret = Deno.env.get("REPORT_WEBHOOK_SECRET");
    if (expectedSecret && req.headers.get("x-webhook-secret") !== expectedSecret) {
      return new Response(
        JSON.stringify({ error: "Unauthorized webhook request." }),
        { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const payload = await req.json().catch(() => null);
    const recordId = payload?.record?.id;
    if (!recordId || typeof recordId !== "string") {
      return new Response(
        JSON.stringify({ error: "Missing notification record.id" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
    const supabase = createClient(supabaseUrl, serviceRoleKey);

    // Re-read verified notification row from DB
    const { data: notif, error: fetchErr } = await supabase
      .from("app_notifications")
      .select("id, event_type, channel_scope, severity, title, summary, metadata, created_at")
      .eq("id", recordId)
      .maybeSingle();

    if (fetchErr || !notif) {
      return new Response(
        JSON.stringify({ error: fetchErr?.message || "Notification not found." }),
        { status: 404, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const eventType = String(notif.event_type || "info");
    const channelScope = notif.channel_scope === "both" ? "both" : "discord";
    const severityKey = String(notif.severity || "info");
    const palette = SEVERITY_COLORS[severityKey] ?? SEVERITY_COLORS["info"];
    const categoryLabel = EVENT_LABELS[eventType] ?? eventType;
    const meta =
      notif.metadata && typeof notif.metadata === "object" && !Array.isArray(notif.metadata)
        ? (notif.metadata as Record<string, unknown>)
        : {};

    // Route Discord webhook by category with graceful fallbacks
    const isModeration = eventType === "auto_quarantine" || eventType === "auto_suspension";
    const isActivity = eventType === "user_signup" || eventType === "account_deleted";

    const discordWebhookUrl = (
      isModeration
        ? Deno.env.get("DISCORD_MOD_ALERTS_WEBHOOK_URL") ||
          Deno.env.get("DISCORD_ALERTS_WEBHOOK_URL") ||
          Deno.env.get("DISCORD_REPORT_WEBHOOK_URL") ||
          ""
        : isActivity
          ? Deno.env.get("DISCORD_ACTIVITY_WEBHOOK_URL") ||
            Deno.env.get("DISCORD_GROWTH_WEBHOOK_URL") ||
            Deno.env.get("DISCORD_ALERTS_WEBHOOK_URL") ||
            Deno.env.get("DISCORD_CONTACT_WEBHOOK_URL") ||
            Deno.env.get("DISCORD_REPORT_WEBHOOK_URL") ||
            ""
          : Deno.env.get("DISCORD_OPS_WEBHOOK_URL") ||
            Deno.env.get("DISCORD_ALERTS_WEBHOOK_URL") ||
            Deno.env.get("DISCORD_CONTACT_WEBHOOK_URL") ||
            Deno.env.get("DISCORD_REPORT_WEBHOOK_URL") ||
            ""
    ).trim();

    const metaEntries = Object.entries(meta)
      .filter(([, v]) => v !== null && v !== undefined && String(v).trim() !== "")
      .slice(0, 10);

    const sendDiscord = async (): Promise<boolean> => {
      if (!discordWebhookUrl) return false;

      const fields = [
        { name: "Category", value: categoryLabel, inline: true },
        { name: "Severity", value: severityKey.toUpperCase(), inline: true },
        ...metaEntries.map(([k, v]) => ({
          name: formatKey(k),
          value: String(v).slice(0, 500),
          inline: String(v).length < 40,
        })),
        { name: "Alert ID", value: `\`${notif.id}\``, inline: false },
      ];

      const res = await fetch(discordWebhookUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          username: "LiftTrove Alerts",
          embeds: [
            {
              title: String(notif.title || categoryLabel).slice(0, 250),
              description: String(notif.summary || "").slice(0, 2000),
              color: palette.int,
              fields: fields.slice(0, 24),
              timestamp: notif.created_at || new Date().toISOString(),
            },
          ],
        }),
      });

      if (!res.ok) {
        console.error("Discord alerts webhook failed:", res.status, await res.text());
        return false;
      }
      return true;
    };

    const resendApiKey = (Deno.env.get("RESEND_API_KEY") || "")
      .trim()
      .replace(/^["']|["']$/g, "");
    const alertsToEmail = (
      Deno.env.get("OPS_TO_EMAIL") ||
      Deno.env.get("REPORT_TO_EMAIL") ||
      Deno.env.get("CONTACT_TO_EMAIL") ||
      ""
    )
      .trim()
      .replace(/^["']|["']$/g, "");
    const alertsFromEmail = (
      Deno.env.get("CONTACT_FROM_EMAIL") || "LiftTrove Alerts <onboarding@resend.dev>"
    ).trim();

    let emailErrorMsg: string | null = null;

    const sendEmail = async (): Promise<boolean> => {
      if (channelScope !== "both") return false;
      if (!resendApiKey || !alertsToEmail) {
        emailErrorMsg = !resendApiKey ? "Missing RESEND_API_KEY" : "Missing OPS_TO_EMAIL/CONTACT_TO_EMAIL";
        return false;
      }

      const logoUrl = supabaseUrl
        ? `${supabaseUrl.replace(/\/+$/, "")}/storage/v1/object/public/brand/lifttrove-logo.png`
        : "";
      const projectRefMatch = supabaseUrl.match(/https:\/\/([a-z0-9-]+)\.supabase\.co/i);
      const dashboardUrl = projectRefMatch
        ? `https://supabase.com/dashboard/project/${projectRefMatch[1]}/editor`
        : "https://supabase.com/dashboard";

      const metaRowsHtml = metaEntries
        .map(
          ([k, v]) => `
            <tr>
              <td style="padding:4px 0;color:#8a8aa3;width:130px;vertical-align:top;">${escapeHtml(formatKey(k))}</td>
              <td style="padding:4px 0;color:#f0f0f5;font-weight:600;word-break:break-word;">${escapeHtml(String(v))}</td>
            </tr>`
        )
        .join("");

      const htmlBody = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <meta name="color-scheme" content="dark" />
  <title>${escapeHtml(notif.title)}</title>
</head>
<body style="margin:0;padding:0;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#f0f0f5;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="padding:20px 8px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width:620px;background-color:#1e1e2e;border:1px solid #35374f;border-radius:16px;overflow:hidden;box-shadow:0 16px 40px rgba(0,0,0,0.45);">
          <tr>
            <td style="height:4px;background:linear-gradient(90deg,${palette.hex} 0%,#e5b13a 55%,#00e5ff 100%);font-size:0;line-height:0;">&nbsp;</td>
          </tr>
          <tr>
            <td style="background-color:#161622;padding:20px 24px;border-bottom:1px solid #2b2d42;">
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
                <tr>
                  <td valign="middle">
                    <table role="presentation" cellspacing="0" cellpadding="0" border="0">
                      <tr>
                        ${logoUrl ? `<td valign="middle" style="padding-right:12px;">
                          <img src="${escapeHtml(logoUrl)}" alt="LiftTrove" width="40" height="40" style="display:block;width:40px;height:40px;border-radius:50%;border:1.5px solid #e5b13a;object-fit:cover;background-color:#1e1e2e;" />
                        </td>` : ""}
                        <td valign="middle">
                          <div style="font-size:18px;font-weight:800;letter-spacing:1.4px;line-height:1.1;">
                            <span style="color:#e5b13a;">LIFT</span><span style="color:#f0f0f5;">TROVE</span>
                          </div>
                          <div style="font-size:11px;font-weight:700;letter-spacing:1.2px;text-transform:uppercase;color:${palette.hex};margin-top:3px;">
                            ${escapeHtml(categoryLabel)}
                          </div>
                        </td>
                      </tr>
                    </table>
                  </td>
                  <td align="right" valign="middle">
                    <span style="display:inline-block;padding:6px 12px;border-radius:999px;background-color:#2b2d42;border:1px solid ${palette.hex};color:${palette.hex};font-size:11px;font-weight:700;letter-spacing:0.6px;text-transform:uppercase;white-space:nowrap;">
                      ${escapeHtml(severityKey)}
                    </span>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
          <tr>
            <td style="padding:24px 24px 12px;">
              <h1 style="margin:0 0 10px;font-size:21px;line-height:1.3;font-weight:800;color:#ffffff;">
                ${escapeHtml(notif.title)}
              </h1>
              <div style="background-color:#151520;border:1px solid #2e3046;border-left:4px solid ${palette.hex};border-radius:10px;padding:14px 16px;color:#f0f0f5;font-size:14px;line-height:1.6;">
                ${escapeHtml(notif.summary || "")}
              </div>
            </td>
          </tr>
          ${metaRowsHtml ? `<tr>
            <td style="padding:8px 24px 20px;">
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:#161622;border:1px solid #2e3046;border-radius:12px;">
                <tr>
                  <td style="padding:14px 16px;">
                    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="font-size:13px;line-height:1.5;">
                      ${metaRowsHtml}
                    </table>
                  </td>
                </tr>
              </table>
            </td>
          </tr>` : ""}
          <tr>
            <td style="padding:0 24px 26px;" align="left">
              <table role="presentation" cellspacing="0" cellpadding="0" border="0">
                <tr>
                  <td style="border-radius:10px;background-color:#e5b13a;">
                    <a href="${escapeHtml(dashboardUrl)}" style="display:inline-block;padding:12px 22px;font-size:14px;font-weight:800;color:#14141d;text-decoration:none;border-radius:10px;">
                      Open Supabase Dashboard
                    </a>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
          <tr>
            <td style="background-color:#161622;padding:12px 24px;border-top:1px solid #2b2d42;font-size:11px;color:#8a8aa3;text-align:center;">
              Alert ID: <code style="color:#00e5ff;">${escapeHtml(notif.id)}</code>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

      const textBody = [
        notif.title,
        `Category: ${categoryLabel} (${severityKey})`,
        "",
        notif.summary,
        "",
        ...metaEntries.map(([k, v]) => `${formatKey(k)}: ${v}`),
        `Alert ID: ${notif.id}`,
      ].join("\n");

      const res = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${resendApiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          from: alertsFromEmail,
          to: [alertsToEmail],
          subject: `[LiftTrove ${categoryLabel}] ${notif.title}`,
          html: htmlBody,
          text: textBody,
        }),
      });

      if (!res.ok) {
        const errText = await res.text();
        emailErrorMsg = `HTTP ${res.status}: ${errText.slice(0, 400)}`;
        console.error("Resend alerts email failed:", res.status, errText);
        return false;
      }
      return true;
    };

    const [discordRes, emailRes] = await Promise.allSettled([sendDiscord(), sendEmail()]);
    const discordOk = discordRes.status === "fulfilled" && discordRes.value === true;
    const emailOk = emailRes.status === "fulfilled" && emailRes.value === true;

    await supabase
      .from("app_notifications")
      .update({
        discord_notified: discordOk,
        email_notified: emailOk,
        email_error: channelScope === "both" && !emailOk ? emailErrorMsg : null,
      })
      .eq("id", notif.id);

    return new Response(
      JSON.stringify({ success: true, id: notif.id, delivered: { discord: discordOk, email: emailOk } }),
      { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error("alerts-notify error:", msg);
    return new Response(
      JSON.stringify({ error: msg }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
