import process from "node:process";

// Server-only Mailgun client. Read env INSIDE functions so values bind per request.

export type MailgunMessage = {
  to: string;
  subject: string;
  text: string;
  html: string;
};

function getMailgunConfig() {
  const apiKey = process.env.MAILGUN_API_KEY;
  const domain = process.env.MAILGUN_DOMAIN;
  const from = process.env.MAILGUN_FROM;
  const apiUrl = (process.env.MAILGUN_API_URL || "https://api.mailgun.net").replace(/\/+$/, "");
  const missing = [
    ["MAILGUN_API_KEY", apiKey],
    ["MAILGUN_DOMAIN", domain],
    ["MAILGUN_FROM", from],
  ]
    .filter(([, value]) => !value)
    .map(([name]) => name);

  if (missing.length > 0) {
    throw new Error(`Mailgun is not configured. Missing: ${missing.join(", ")}`);
  }

  return { apiKey: apiKey!, domain: domain!, from: from!, apiUrl };
}

export async function sendMailgunEmail(message: MailgunMessage) {
  const config = getMailgunConfig();
  const body = new URLSearchParams({
    from: config.from,
    to: message.to,
    subject: message.subject,
    text: message.text,
    html: message.html,
  });

  const response = await fetch(`${config.apiUrl}/v3/${config.domain}/messages`, {
    method: "POST",
    signal: AbortSignal.timeout(15_000),
    headers: {
      Authorization: `Basic ${btoa(`api:${config.apiKey}`)}`,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body,
  });

  if (!response.ok) {
    const responseText = await response.text();
    console.error(`[Mailgun] Send failed: ${response.status} ${responseText}`);
    throw new Error("Could not send the email. Please try again later.");
  }
}
