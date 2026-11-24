import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

// Registration and password-reset emails are sent through Mailgun instead of
// Supabase's SMTP. Supabase only generates the verification link; the app
// delivers it. These functions are public (no auth middleware) because the
// caller is not signed in yet.

const EMAIL_COOLDOWN_MS = 60_000;
const recentRequests = new Map<string, number>();

function assertNotRateLimited(kind: string, email: string) {
  const key = `${kind}:${email.toLowerCase()}`;
  const now = Date.now();
  for (const [k, at] of recentRequests) {
    if (now - at > EMAIL_COOLDOWN_MS) recentRequests.delete(k);
  }
  if (recentRequests.has(key)) {
    throw new Error("Please wait a minute before requesting another email.");
  }
  recentRequests.set(key, now);
}

function escapeHtml(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function buildEmail({
  heading,
  intro,
  buttonLabel,
  link,
  footer,
}: {
  heading: string;
  intro: string;
  buttonLabel: string;
  link: string;
  footer: string;
}) {
  const safeLink = escapeHtml(link);
  const html = `<!doctype html>
<html>
  <body style="margin:0;padding:24px;background:#f4f5f7;font-family:Arial,Helvetica,sans-serif;color:#1f2937;">
    <div style="max-width:480px;margin:0 auto;background:#ffffff;border-radius:8px;padding:32px;">
      <h1 style="margin:0 0 16px;font-size:20px;">${escapeHtml(heading)}</h1>
      <p style="margin:0 0 24px;font-size:15px;line-height:1.5;">${escapeHtml(intro)}</p>
      <p style="margin:0 0 24px;">
        <a href="${safeLink}" style="display:inline-block;background:#0f766e;color:#ffffff;text-decoration:none;padding:12px 20px;border-radius:6px;font-weight:bold;">${escapeHtml(buttonLabel)}</a>
      </p>
      <p style="margin:0 0 8px;font-size:12px;color:#6b7280;">Or paste this link into your browser:</p>
      <p style="margin:0 0 24px;font-size:12px;word-break:break-all;color:#6b7280;">${safeLink}</p>
      <p style="margin:0;font-size:12px;color:#6b7280;">${escapeHtml(footer)}</p>
    </div>
  </body>
</html>`;
  const text = `${heading}\n\n${intro}\n\n${buttonLabel}: ${link}\n\n${footer}`;
  return { html, text };
}

export const registerAccount = createServerFn({ method: "POST" })
  .inputValidator(
    z.object({
      full_name: z.string().trim().min(1).max(255),
      email: z.string().trim().email().max(255),
      password: z.string().min(6).max(200),
      account_type: z.enum(["requester", "admin"]),
      admin_code: z.string().trim().max(200).optional(),
    }),
  )
  .handler(async ({ data }) => {
    assertNotRateLimited("register", data.email);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { sendMailgunEmail } = await import("@/lib/mailgun.server");
    const { getServerAppBaseUrl } = await import("@/lib/app-url.server");

    // Creates the (unconfirmed) user and returns a verification link without
    // asking Supabase to email it. The handle_new_user trigger still validates
    // the requested role / admin registration code from the metadata.
    const { data: generated, error } = await supabaseAdmin.auth.admin.generateLink({
      type: "signup",
      email: data.email,
      password: data.password,
      options: {
        redirectTo: `${getServerAppBaseUrl()}/dashboard`,
        data: {
          full_name: data.full_name,
          requested_role: data.account_type,
          ...(data.account_type === "admin" ? { admin_registration_code: data.admin_code ?? "" } : {}),
        },
      },
    });

    if (error) {
      if (error.code === "email_exists" || /already (been )?registered/i.test(error.message)) {
        throw new Error(
          "An account with this email already exists. Sign in, or use “Forgot password?” to reset it.",
        );
      }
      console.error("[AuthEmail] Registration failed", error);
      throw new Error(error.message);
    }

    const { html, text } = buildEmail({
      heading: "Confirm your Pleng Limited account",
      intro: `Hi ${data.full_name}, confirm your email address to finish creating your Site Visit System account.`,
      buttonLabel: "Confirm email",
      link: generated.properties.action_link,
      footer: "If you didn't create this account, you can ignore this email.",
    });
    await sendMailgunEmail({
      to: data.email,
      subject: "Confirm your Pleng Limited account",
      html,
      text,
    });

    return { ok: true };
  });

export const requestPasswordReset = createServerFn({ method: "POST" })
  .inputValidator(z.object({ email: z.string().trim().email().max(255) }))
  .handler(async ({ data }) => {
    assertNotRateLimited("reset", data.email);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { sendMailgunEmail } = await import("@/lib/mailgun.server");
    const { getServerAppBaseUrl } = await import("@/lib/app-url.server");

    const { data: generated, error } = await supabaseAdmin.auth.admin.generateLink({
      type: "recovery",
      email: data.email,
      options: { redirectTo: `${getServerAppBaseUrl()}/set-password` },
    });

    if (error) {
      // Don't reveal whether an account exists for this email.
      if (error.code === "user_not_found" || error.status === 404) return { ok: true };
      console.error("[AuthEmail] Password reset link failed", error);
      throw new Error("Could not send the password reset email. Please try again.");
    }

    const { html, text } = buildEmail({
      heading: "Reset your Pleng Limited password",
      intro: "We received a request to reset the password on your Site Visit System account.",
      buttonLabel: "Choose a new password",
      link: generated.properties.action_link,
      footer: "If you didn't request this, you can ignore this email — your password won't change.",
    });
    await sendMailgunEmail({
      to: data.email,
      subject: "Reset your Pleng Limited password",
      html,
      text,
    });

    return { ok: true };
  });
