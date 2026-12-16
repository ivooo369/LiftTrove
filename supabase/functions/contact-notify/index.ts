// @ts-nocheck
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const CATEGORY_LABELS: Record<string, string> = {
  question: "General Question",
  bug: "Bug or Technical Issue",
  account: "Account & Sign-In",
  billing: "Billing & Pro",
  feature: "Feature Suggestion",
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

async function sha256Hex(value: string): Promise<string> {
  const bytes = new TextEncoder().encode(value);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function getClientIp(req: Request): string {
  const forwarded = req.headers.get("x-forwarded-for") || "";
  const first = forwarded.split(",")[0]?.trim();
  if (first) return first;
  return (
    req.headers.get("cf-connecting-ip")?.trim() ||
    req.headers.get("x-real-ip")?.trim() ||
    ""
  );
}

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { status: 200, headers: corsHeaders });
  }

  if (req.method !== "POST") {
    return new Response(
      JSON.stringify({ error: "METHOD_NOT_ALLOWED", message: "Method not allowed." }),
      { status: 405, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }

  try {
    const body = await req.json().catch(() => null);
    if (!body || typeof body !== "object") {
      return new Response(
        JSON.stringify({ error: "INVALID_INPUT", message: "Invalid request payload." }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Silent honeypot trap for automated spam bots
    const honeypot = typeof body.website === "string" ? body.website.trim() : "";
    if (honeypot.length > 0) {
      return new Response(
        JSON.stringify({ success: true, id: "accepted" }),
        { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const name = typeof body.name === "string" ? body.name.trim() : "";
    const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
    const category = typeof body.category === "string" ? body.category.trim().toLowerCase() : "question";
    const subject = typeof body.subject === "string" ? body.subject.trim() : "";
    const message = typeof body.message === "string" ? body.message.trim() : "";
    const pageContext = typeof body.pageContext === "string" ? body.pageContext.trim().slice(0, 200) : "";

    const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
    const supabase = createClient(supabaseUrl, serviceRoleKey);

    // Resolve authenticated user if a valid session token was sent (never trust client-sent userId)
    let verifiedUserId: string | null = null;
    let verifiedUsername = "";
    const authHeader = req.headers.get("authorization") || "";
    if (authHeader.toLowerCase().startsWith("bearer ")) {
      const token = authHeader.slice(7).trim();
      const anonKey = Deno.env.get("SUPABASE_ANON_KEY") ?? "";
      if (token && token !== anonKey) {
        const { data: userData } = await supabase.auth.getUser(token);
        if (userData?.user?.id) {
          verifiedUserId = userData.user.id;
          const { data: prof } = await supabase
            .from("profiles")
            .select("username")
            .eq("id", verifiedUserId)
            .maybeSingle();
          if (prof?.username) {
            verifiedUsername = `@${prof.username}`;
          }
        }
      }
    }

    const rawIp = getClientIp(req);
    const ipSalt = Deno.env.get("CONTACT_IP_SALT") || supabaseUrl || "lifttrove";
    const ipHash = rawIp ? await sha256Hex(`${ipSalt}::${rawIp}`) : null;

    const { data: rpcData, error: rpcError } = await supabase.rpc("submit_contact_message", {
      p_user_id: verifiedUserId,
      p_sender_name: name,
      p_sender_email: email,
      p_category: category,
      p_subject: subject,
      p_message: message,
      p_page_context: pageContext || null,
      p_ip_hash: ipHash,
    });

    if (rpcError) {
      console.error("submit_contact_message RPC failed:", rpcError);
      return new Response(
        JSON.stringify({ error: "SERVER_ERROR", message: "Could not submit message right now." }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    if (!rpcData?.allowed) {
      const code = rpcData?.error || "RATE_LIMITED";
      const status = code === "INVALID_INPUT" || code === "SPAM_BLOCKED" ? 400 : 429;
      return new Response(
        JSON.stringify({
          error: code,
          message: rpcData?.message || "Too many requests. Please try again later.",
          retryAfterSeconds: rpcData?.retry_after_seconds ?? null,
        }),
        { status, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const ticketId: string = rpcData.id;
    const createdAt: string = rpcData.created_at || new Date().toISOString();
    const categoryLabel = CATEGORY_LABELS[category] ?? CATEGORY_LABELS["other"];
    const senderBadge = verifiedUserId
      ? `${name} <${email}>${verifiedUsername ? ` (${verifiedUsername})` : ""}`
      : `${name} <${email}> (Guest)`;

    const discordWebhookUrl = (
      Deno.env.get("DISCORD_CONTACT_WEBHOOK_URL") ||
      Deno.env.get("DISCORD_REPORT_WEBHOOK_URL") ||
      ""
    ).trim();
    const resendApiKey = (Deno.env.get("RESEND_API_KEY") || "")
      .trim()
      .replace(/^["']|["']$/g, "");
    const contactToEmail = (Deno.env.get("CONTACT_TO_EMAIL") || "")
      .trim()
      .replace(/^["']|["']$/g, "");
    const contactFromEmail = (
      Deno.env.get("CONTACT_FROM_EMAIL") || "LiftTrove Support <onboarding@resend.dev>"
    ).trim();

    let emailErrorMsg: string | null = null;

    const sendEmail = async (): Promise<boolean> => {
      if (!resendApiKey || !contactToEmail) {
        emailErrorMsg = !resendApiKey
          ? "Missing RESEND_API_KEY secret"
          : "Missing CONTACT_TO_EMAIL secret";
        return false;
      }

      const logoUrl = supabaseUrl
        ? `${supabaseUrl.replace(/\/+$/, "")}/storage/v1/object/public/brand/lifttrove-logo.png`
        : "";
      const accountLabel = verifiedUserId
        ? `${verifiedUsername || "Signed in"} (${verifiedUserId})`
        : "Signed-out visitor";
      const replyHref = `mailto:${encodeURIComponent(email)}?subject=${encodeURIComponent(`Re: ${subject}`)}`;
      const formattedMessageHtml = escapeHtml(message).replace(/\r?\n/g, "<br />");

      const htmlBody = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <meta name="color-scheme" content="dark" />
  <title>LiftTrove Support Message</title>
</head>
<body style="margin:0;padding:0;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#f0f0f5;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="padding:20px 8px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width:620px;background-color:#1e1e2e;border:1px solid #35374f;border-radius:16px;overflow:hidden;box-shadow:0 16px 40px rgba(0,0,0,0.45);">
          <!-- Top Accent Bar -->
          <tr>
            <td style="height:4px;background:linear-gradient(90deg,#e5b13a 0%,#ffde59 55%,#00e5ff 100%);font-size:0;line-height:0;">&nbsp;</td>
          </tr>

          <!-- Branded Header -->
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
                          <div style="font-size:11px;font-weight:700;letter-spacing:1.2px;text-transform:uppercase;color:#00e5ff;margin-top:3px;">
                            Support Desk
                          </div>
                        </td>
                      </tr>
                    </table>
                  </td>
                  <td align="right" valign="middle">
                    <span style="display:inline-block;padding:6px 12px;border-radius:999px;background-color:#2b2d42;border:1px solid #e5b13a;color:#ffd56b;font-size:11px;font-weight:700;letter-spacing:0.6px;text-transform:uppercase;white-space:nowrap;">
                      ${escapeHtml(categoryLabel)}
                    </span>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Subject Hero -->
          <tr>
            <td style="padding:24px 24px 14px;">
              <div style="font-size:11px;font-weight:700;letter-spacing:1px;text-transform:uppercase;color:#8a8aa3;margin-bottom:6px;">
                New Contact Form Submission
              </div>
              <h1 style="margin:0;font-size:21px;line-height:1.3;font-weight:800;color:#ffffff;">
                ${escapeHtml(subject)}
              </h1>
            </td>
          </tr>

          <!-- Sender Details Table -->
          <tr>
            <td style="padding:0 24px 18px;">
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:#161622;border:1px solid #2e3046;border-radius:12px;">
                <tr>
                  <td style="padding:14px 16px;">
                    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="font-size:13px;line-height:1.5;">
                      <tr>
                        <td style="padding:4px 0;color:#8a8aa3;width:96px;vertical-align:top;">Sender</td>
                        <td style="padding:4px 0;color:#f0f0f5;font-weight:600;">
                          ${escapeHtml(name)}
                          &nbsp;&lt;<a href="mailto:${escapeHtml(email)}" style="color:#e5b13a;text-decoration:none;">${escapeHtml(email)}</a>&gt;
                        </td>
                      </tr>
                      <tr>
                        <td style="padding:4px 0;color:#8a8aa3;vertical-align:top;">Account</td>
                        <td style="padding:4px 0;color:#d6d6e5;">${escapeHtml(accountLabel)}</td>
                      </tr>
                      <tr>
                        <td style="padding:4px 0;color:#8a8aa3;vertical-align:top;">Ticket ID</td>
                        <td style="padding:4px 0;">
                          <code style="background-color:#26283b;color:#00e5ff;padding:2px 7px;border-radius:5px;font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:12px;">${escapeHtml(ticketId)}</code>
                        </td>
                      </tr>
                      ${pageContext ? `<tr>
                        <td style="padding:4px 0;color:#8a8aa3;vertical-align:top;">Context</td>
                        <td style="padding:4px 0;color:#a4a4b8;">${escapeHtml(pageContext)}</td>
                      </tr>` : ""}
                    </table>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Message Card -->
          <tr>
            <td style="padding:0 24px 22px;">
              <div style="font-size:11px;font-weight:700;letter-spacing:0.9px;text-transform:uppercase;color:#8a8aa3;margin-bottom:8px;">
                Message
              </div>
              <div style="background-color:#151520;border:1px solid #2e3046;border-left:4px solid #e5b13a;border-radius:10px;padding:16px 18px;color:#f0f0f5;font-size:14px;line-height:1.65;word-break:break-word;">
                ${formattedMessageHtml}
              </div>
            </td>
          </tr>

          <!-- Reply CTA -->
          <tr>
            <td style="padding:0 24px 26px;" align="left">
              <table role="presentation" cellspacing="0" cellpadding="0" border="0">
                <tr>
                  <td style="border-radius:10px;background-color:#e5b13a;">
                    <a href="${escapeHtml(replyHref)}" style="display:inline-block;padding:12px 22px;font-size:14px;font-weight:800;color:#14141d;text-decoration:none;border-radius:10px;">
                      Reply to ${escapeHtml(name)}
                    </a>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td style="background-color:#161622;padding:14px 24px;border-top:1px solid #2b2d42;font-size:12px;line-height:1.5;color:#8a8aa3;text-align:center;">
              You can also hit <strong style="color:#f0f0f5;">Reply</strong> in Gmail to email <span style="color:#e5b13a;">${escapeHtml(email)}</span> directly.
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

      const textBody = [
        "New LiftTrove Contact Message",
        `Category: ${categoryLabel}`,
        `From: ${name} <${email}>`,
        `Account: ${verifiedUserId ? `${verifiedUsername || "Signed in"} (${verifiedUserId})` : "Signed-out visitor"}`,
        `Subject: ${subject}`,
        `Ticket ID: ${ticketId}`,
        ...(pageContext ? [`Context: ${pageContext}`] : []),
        "",
        message,
      ].join("\n");

      const res = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${resendApiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          from: contactFromEmail,
          to: [contactToEmail],
          reply_to: email,
          subject: `[LiftTrove ${categoryLabel}] ${subject}`,
          html: htmlBody,
          text: textBody,
        }),
      });
      if (!res.ok) {
        const errText = await res.text();
        emailErrorMsg = `HTTP ${res.status}: ${errText.slice(0, 400)}`;
        console.error("Resend contact email failed:", res.status, errText);
        return false;
      }
      return true;
    };

    const sendDiscord = async (emailWarning: string | null): Promise<boolean> => {
      if (!discordWebhookUrl) return false;
      const discordBody = {
        username: "LiftTrove Support",
        embeds: [
          {
            title: `Contact: ${subject.slice(0, 200)}`,
            color: 0x00e5ff,
            fields: [
              { name: "Category", value: categoryLabel, inline: true },
              { name: "Sender", value: senderBadge.slice(0, 256), inline: true },
              { name: "Reply Email", value: email, inline: true },
              { name: "Message", value: message.slice(0, 1024), inline: false },
              ...(message.length > 1024
                ? [{ name: "Message (cont.)", value: message.slice(1024, 2048), inline: false }]
                : []),
              ...(pageContext ? [{ name: "Context", value: pageContext, inline: false }] : []),
              {
                name: "Account",
                value: verifiedUserId ? `User ID: \`${verifiedUserId}\`` : "Signed-out visitor",
                inline: true,
              },
              { name: "Ticket ID", value: `\`${ticketId}\``, inline: true },
              ...(emailWarning
                ? [{ name: "Email Delivery Error", value: emailWarning.slice(0, 500), inline: false }]
                : []),
            ],
            timestamp: createdAt,
          },
        ],
      };

      const res = await fetch(discordWebhookUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(discordBody),
      });
      if (!res.ok) {
        console.error("Discord contact webhook failed:", res.status, await res.text());
        return false;
      }
      return true;
    };

    const emailOk = await sendEmail().catch((err) => {
      emailErrorMsg = err instanceof Error ? err.message : String(err);
      return false;
    });
    const discordOk = await sendDiscord(emailOk ? null : emailErrorMsg).catch(() => false);

    await supabase
      .from("contact_messages")
      .update({
        discord_notified: discordOk,
        email_notified: emailOk,
        email_error: emailOk ? null : emailErrorMsg,
      })
      .eq("id", ticketId);

    return new Response(
      JSON.stringify({
        success: true,
        id: ticketId,
        delivered: { discord: discordOk, email: emailOk },
      }),
      { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error("contact-notify error:", msg);
    return new Response(
      JSON.stringify({ error: "SERVER_ERROR", message: "Could not send message. Please try again shortly." }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
