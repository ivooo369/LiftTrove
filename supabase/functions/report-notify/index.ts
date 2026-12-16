// @ts-nocheck
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-webhook-secret",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const CATEGORY_LABELS: Record<string, string> = {
  inappropriate: "Inappropriate or offensive content",
  harassment: "Harassment, slurs, or hate speech",
  spam: "Spam or promotional links",
  impersonation: "Impersonation or misleading info",
  other: "Other",
};

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { status: 200, headers: corsHeaders });
  }

  try {
    const discordWebhookUrl = (Deno.env.get("DISCORD_REPORT_WEBHOOK_URL") || "").trim();
    const resendApiKey = (Deno.env.get("RESEND_API_KEY") || "")
      .trim()
      .replace(/^["']|["']$/g, "");
    const reportToEmail = (
      Deno.env.get("REPORT_TO_EMAIL") ||
      Deno.env.get("CONTACT_TO_EMAIL") ||
      ""
    )
      .trim()
      .replace(/^["']|["']$/g, "");
    const reportFromEmail = (
      Deno.env.get("CONTACT_FROM_EMAIL") || "LiftTrove Moderation <onboarding@resend.dev>"
    ).trim();

    if (!discordWebhookUrl && (!resendApiKey || !reportToEmail)) {
      return new Response(
        JSON.stringify({ error: "No notification channels configured for reports." }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const expectedSecret = Deno.env.get("REPORT_WEBHOOK_SECRET");
    if (expectedSecret && req.headers.get("x-webhook-secret") !== expectedSecret) {
      return new Response(
        JSON.stringify({ error: "Unauthorized webhook request." }),
        { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const payload = await req.json();
    const recordId = payload?.record?.id;
    if (!recordId || typeof recordId !== "string") {
      return new Response(
        JSON.stringify({ error: "Missing report record.id" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
    const supabase = createClient(supabaseUrl, serviceRoleKey);

    // Fetch verified report row directly from DB (prevents spoofed webhook payloads)
    const { data: report, error: reportErr } = await supabase
      .from("reports")
      .select("id, user_id, target_type, program_id, reported_user_id, category, reason, status, created_at")
      .eq("id", recordId)
      .maybeSingle();

    if (reportErr || !report) {
      return new Response(
        JSON.stringify({ error: reportErr?.message || "Report not found." }),
        { status: 404, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const isProfile = report.target_type === "profile";
    let targetSummary = isProfile
      ? `Profile ID: \`${report.reported_user_id}\``
      : `Program ID: \`${report.program_id}\``;
    let extraNote = "";

    const formatModerationFlags = (prof: any): string => {
      if (!prof) return "";
      const flags: string[] = [];
      if (typeof prof.strike_count === "number" && prof.strike_count > 0) {
        flags.push(`Strikes: **${prof.strike_count}**`);
      }
      if (prof.avatar_locked) flags.push("Avatar Locked");
      if (prof.username_locked) flags.push("Username Locked");
      if (prof.banned_until && new Date(prof.banned_until).getTime() > Date.now()) {
        flags.push(`Suspended until ${new Date(prof.banned_until).toISOString().slice(0, 10)}`);
      }
      return flags.join(" • ");
    };

    if (isProfile && report.reported_user_id) {
      const [{ data: prof }, { count: reportCount }] = await Promise.all([
        supabase
          .from("profiles")
          .select("username, full_name, strike_count, avatar_locked, username_locked, banned_until")
          .eq("id", report.reported_user_id)
          .maybeSingle(),
        supabase
          .from("reports")
          .select("id", { count: "exact", head: true })
          .eq("target_type", "profile")
          .eq("reported_user_id", report.reported_user_id)
          .in("status", ["open", "action_taken"]),
      ]);
      if (prof) {
        const handle = prof.username ? `@${prof.username}` : "no username";
        targetSummary = `${prof.full_name || "Athlete"} (${handle})\nID: \`${report.reported_user_id}\``;
      }
      const notes: string[] = [];
      if (typeof reportCount === "number") {
        notes.push(`Total active profile reports: **${reportCount}**`);
      }
      const modFlags = formatModerationFlags(prof);
      if (modFlags) notes.push(modFlags);
      extraNote = notes.join("\n");
    } else if (!isProfile && report.program_id) {
      const [{ data: prog }, { count: reportCount }] = await Promise.all([
        supabase
          .from("workout_programs")
          .select("title, is_public, author_id")
          .eq("id", report.program_id)
          .maybeSingle(),
        supabase
          .from("reports")
          .select("id", { count: "exact", head: true })
          .eq("target_type", "program")
          .eq("program_id", report.program_id)
          .in("status", ["open", "action_taken"]),
      ]);

      let authorFlags = "";
      if (prog?.author_id) {
        const { data: authorProf } = await supabase
          .from("profiles")
          .select("strike_count, avatar_locked, username_locked, banned_until")
          .eq("id", prog.author_id)
          .maybeSingle();
        authorFlags = formatModerationFlags(authorProf);
      }

      if (prog) {
        targetSummary = `**${prog.title}**\nID: \`${report.program_id}\`\nVisibility: ${
          prog.is_public ? "Public" : "Hidden / Auto-Quarantined"
        }`;
      }
      const notes: string[] = [];
      if (typeof reportCount === "number") {
        notes.push(`Total active reports on this program: **${reportCount}**`);
      }
      if (authorFlags) notes.push(`Author moderation: ${authorFlags}`);
      extraNote = notes.join("\n");
    }

    const categoryLabel = CATEGORY_LABELS[report.category ?? "other"] ?? (report.category || "Other");
    const reportTitle = isProfile ? "New Profile Report" : "New Program Report";
    const accentHex = isProfile ? "#ff7675" : "#e5b13a";
    const reasonText = String(report.reason || "").trim() || categoryLabel;

    const sendDiscord = async (): Promise<{ ok: boolean; error?: string }> => {
      if (!discordWebhookUrl) return { ok: false, error: "DISCORD_REPORT_WEBHOOK_URL not set" };

      const discordBody = {
        username: "LiftTrove Moderation",
        embeds: [
          {
            title: reportTitle,
            color: isProfile ? 0xff7675 : 0xe5b13a,
            fields: [
              { name: "Category", value: categoryLabel, inline: true },
              { name: "Status", value: report.status || "open", inline: true },
              { name: "Target", value: targetSummary, inline: false },
              { name: "Reason", value: reasonText.slice(0, 1000), inline: false },
              ...(extraNote ? [{ name: "Summary", value: extraNote, inline: false }] : []),
              { name: "Reporter ID", value: `\`${report.user_id}\``, inline: true },
              { name: "Report ID", value: `\`${report.id}\``, inline: true },
            ],
            timestamp: report.created_at || new Date().toISOString(),
          },
        ],
      };

      const res = await fetch(discordWebhookUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(discordBody),
      });

      if (!res.ok) {
        const errText = await res.text();
        console.error("Discord webhook failed:", res.status, errText);
        return { ok: false, error: `Discord HTTP ${res.status}` };
      }
      return { ok: true };
    };

    const sendEmail = async (): Promise<{ ok: boolean; error?: string }> => {
      if (!resendApiKey || !reportToEmail) {
        return { ok: false, error: "Resend secret or destination email not configured" };
      }

      const logoUrl = supabaseUrl
        ? `${supabaseUrl.replace(/\/+$/, "")}/storage/v1/object/public/brand/lifttrove-logo.png`
        : "";
      const projectRefMatch = supabaseUrl.match(/https:\/\/([a-z0-9-]+)\.supabase\.co/i);
      const tableEditorUrl = projectRefMatch
        ? `https://supabase.com/dashboard/project/${projectRefMatch[1]}/editor`
        : "https://supabase.com/dashboard";

      const cleanTargetHtml = escapeHtml(targetSummary.replace(/\*+/g, "").replace(/`/g, "")).replace(/\r?\n/g, "<br />");
      const cleanSummaryHtml = extraNote
        ? escapeHtml(extraNote.replace(/\*+/g, "").replace(/`/g, "")).replace(/\r?\n/g, "<br />")
        : "";
      const reasonHtml = escapeHtml(reasonText).replace(/\r?\n/g, "<br />");

      const htmlBody = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <meta name="color-scheme" content="dark" />
  <title>${escapeHtml(reportTitle)}</title>
</head>
<body style="margin:0;padding:0;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#f0f0f5;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="padding:20px 8px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width:620px;background-color:#1e1e2e;border:1px solid #35374f;border-radius:16px;overflow:hidden;box-shadow:0 16px 40px rgba(0,0,0,0.45);">
          <tr>
            <td style="height:4px;background:linear-gradient(90deg,${accentHex} 0%,#e5b13a 55%,#00e5ff 100%);font-size:0;line-height:0;">&nbsp;</td>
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
                          <div style="font-size:11px;font-weight:700;letter-spacing:1.2px;text-transform:uppercase;color:${accentHex};margin-top:3px;">
                            Moderation Alert
                          </div>
                        </td>
                      </tr>
                    </table>
                  </td>
                  <td align="right" valign="middle">
                    <span style="display:inline-block;padding:6px 12px;border-radius:999px;background-color:#2b2d42;border:1px solid ${accentHex};color:${accentHex};font-size:11px;font-weight:700;letter-spacing:0.6px;text-transform:uppercase;white-space:nowrap;">
                      ${escapeHtml(report.status || "open")}
                    </span>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
          <tr>
            <td style="padding:24px 24px 14px;">
              <div style="font-size:11px;font-weight:700;letter-spacing:1px;text-transform:uppercase;color:#8a8aa3;margin-bottom:6px;">
                ${escapeHtml(categoryLabel)}
              </div>
              <h1 style="margin:0;font-size:21px;line-height:1.3;font-weight:800;color:#ffffff;">
                ${escapeHtml(reportTitle)}
              </h1>
            </td>
          </tr>
          <tr>
            <td style="padding:0 24px 18px;">
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:#161622;border:1px solid #2e3046;border-radius:12px;">
                <tr>
                  <td style="padding:14px 16px;">
                    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="font-size:13px;line-height:1.55;">
                      <tr>
                        <td style="padding:4px 0;color:#8a8aa3;width:96px;vertical-align:top;">Target</td>
                        <td style="padding:4px 0;color:#f0f0f5;font-weight:600;">${cleanTargetHtml}</td>
                      </tr>
                      ${cleanSummaryHtml ? `<tr>
                        <td style="padding:4px 0;color:#8a8aa3;vertical-align:top;">Summary</td>
                        <td style="padding:4px 0;color:#ffd56b;">${cleanSummaryHtml}</td>
                      </tr>` : ""}
                      <tr>
                        <td style="padding:4px 0;color:#8a8aa3;vertical-align:top;">Reporter ID</td>
                        <td style="padding:4px 0;">
                          <code style="background-color:#26283b;color:#d6d6e5;padding:2px 7px;border-radius:5px;font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:12px;">${escapeHtml(String(report.user_id || ""))}</code>
                        </td>
                      </tr>
                      <tr>
                        <td style="padding:4px 0;color:#8a8aa3;vertical-align:top;">Report ID</td>
                        <td style="padding:4px 0;">
                          <code style="background-color:#26283b;color:#00e5ff;padding:2px 7px;border-radius:5px;font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:12px;">${escapeHtml(report.id)}</code>
                        </td>
                      </tr>
                    </table>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
          <tr>
            <td style="padding:0 24px 22px;">
              <div style="font-size:11px;font-weight:700;letter-spacing:0.9px;text-transform:uppercase;color:#8a8aa3;margin-bottom:8px;">
                Reported Reason
              </div>
              <div style="background-color:#151520;border:1px solid #2e3046;border-left:4px solid ${accentHex};border-radius:10px;padding:16px 18px;color:#f0f0f5;font-size:14px;line-height:1.65;word-break:break-word;">
                ${reasonHtml}
              </div>
            </td>
          </tr>
          <tr>
            <td style="padding:0 24px 26px;" align="left">
              <table role="presentation" cellspacing="0" cellpadding="0" border="0">
                <tr>
                  <td style="border-radius:10px;background-color:#e5b13a;">
                    <a href="${escapeHtml(tableEditorUrl)}" style="display:inline-block;padding:12px 22px;font-size:14px;font-weight:800;color:#14141d;text-decoration:none;border-radius:10px;">
                      Open Supabase Table Editor
                    </a>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
          <tr>
            <td style="background-color:#161622;padding:14px 24px;border-top:1px solid #2b2d42;font-size:12px;line-height:1.5;color:#8a8aa3;text-align:center;">
              Change status to <strong style="color:#f0f0f5;">action_taken</strong> in <code style="color:#e5b13a;">public.reports</code> to apply automatic moderation locks.
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

      const textBody = [
        reportTitle,
        `Category: ${categoryLabel}`,
        `Status: ${report.status || "open"}`,
        `Target: ${targetSummary.replace(/\*+/g, "").replace(/`/g, "")}`,
        `Reason: ${reasonText}`,
        ...(extraNote ? [`Summary: ${extraNote.replace(/\*+/g, "").replace(/`/g, "")}`] : []),
        `Reporter ID: ${report.user_id}`,
        `Report ID: ${report.id}`,
      ].join("\n");

      const res = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${resendApiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          from: reportFromEmail,
          to: [reportToEmail],
          subject: `[LiftTrove Report] ${reportTitle} (${categoryLabel})`,
          html: htmlBody,
          text: textBody,
        }),
      });

      if (!res.ok) {
        const errText = await res.text();
        console.error("Resend report email failed:", res.status, errText);
        return { ok: false, error: `Resend HTTP ${res.status}` };
      }
      return { ok: true };
    };

    const [discordResult, emailResult] = await Promise.allSettled([sendDiscord(), sendEmail()]);
    const discordOk = discordResult.status === "fulfilled" && discordResult.value.ok;
    const emailOk = emailResult.status === "fulfilled" && emailResult.value.ok;

    if (!discordOk && !emailOk) {
      return new Response(
        JSON.stringify({
          error: "All report notification channels failed.",
          discord: discordResult.status === "fulfilled" ? discordResult.value : "rejected",
          email: emailResult.status === "fulfilled" ? emailResult.value : "rejected",
        }),
        { status: 502, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    return new Response(
      JSON.stringify({ success: true, reportId: report.id, delivered: { discord: discordOk, email: emailOk } }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.error("report-notify error:", message);
    return new Response(
      JSON.stringify({ error: message }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
