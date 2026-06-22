import { createServerFn } from "@tanstack/react-start";
import process from "node:process";
import { z } from "zod";
import { normalizeAppBaseUrl, SITE_TREKKER_APP_BASE_URL } from "@/lib/app-url";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

type WhatsAppConfig = {
  accessToken: string;
  phoneNumberId: string;
  graphApiVersion: string;
  templateName: string;
  templateLanguage: string;
};

function getAppBaseUrl() {
  const configuredUrl =
    process.env.APP_BASE_URL ||
    process.env.SITE_URL ||
    process.env.VERCEL_PROJECT_PRODUCTION_URL ||
    process.env.VERCEL_URL;
  const fallbackUrl = import.meta.env.VITE_APP_BASE_URL || import.meta.env.VITE_SITE_URL;
  return normalizeAppBaseUrl(configuredUrl || fallbackUrl || SITE_TREKKER_APP_BASE_URL);
}

function getWhatsAppConfig(): WhatsAppConfig {
  const accessToken = process.env.WHATSAPP_ACCESS_TOKEN;
  const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID;
  const graphApiVersion = process.env.WHATSAPP_GRAPH_API_VERSION;
  const templateName = process.env.WHATSAPP_SITE_VISIT_TEMPLATE_NAME;
  const templateLanguage = process.env.WHATSAPP_TEMPLATE_LANGUAGE || "en_US";
  const missing = [
    ["WHATSAPP_ACCESS_TOKEN", accessToken],
    ["WHATSAPP_PHONE_NUMBER_ID", phoneNumberId],
    ["WHATSAPP_GRAPH_API_VERSION", graphApiVersion],
    ["WHATSAPP_SITE_VISIT_TEMPLATE_NAME", templateName],
  ]
    .filter(([, value]) => !value)
    .map(([name]) => name);

  if (missing.length > 0) {
    throw new Error(`WhatsApp notifications are not configured. Missing: ${missing.join(", ")}`);
  }
  if (!/^v\d+\.\d+$/.test(graphApiVersion!)) {
    throw new Error("WHATSAPP_GRAPH_API_VERSION must use the format vXX.X");
  }
  if (!/^[a-z0-9_]+$/.test(templateName!)) {
    throw new Error("WHATSAPP_SITE_VISIT_TEMPLATE_NAME must be a valid template name");
  }

  return {
    accessToken: accessToken!,
    phoneNumberId: phoneNumberId!,
    graphApiVersion: graphApiVersion!,
    templateName: templateName!,
    templateLanguage,
  };
}

async function sendTemplateMessage(
  config: WhatsAppConfig,
  recipient: string,
  parameters: string[],
) {
  try {
    const response = await fetch(
      `https://graph.facebook.com/${config.graphApiVersion}/${config.phoneNumberId}/messages`,
      {
        method: "POST",
        signal: AbortSignal.timeout(15_000),
        headers: {
          Authorization: `Bearer ${config.accessToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          messaging_product: "whatsapp",
          recipient_type: "individual",
          to: recipient,
          type: "template",
          template: {
            name: config.templateName,
            language: { code: config.templateLanguage },
            components: [
              {
                type: "body",
                parameters: parameters.map((text) => ({ type: "text", text })),
              },
            ],
          },
        }),
      },
    );

    if (!response.ok) {
      const responseText = await response.text();
      console.error(
        `[WhatsApp] Failed for number ending ${recipient.slice(-4)}: ${response.status} ${responseText}`,
      );
      return false;
    }

    return true;
  } catch (error) {
    console.error(`[WhatsApp] Request failed for number ending ${recipient.slice(-4)}`, error);
    return false;
  }
}

export const notifyAdminsOfPublishedRequest = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ request_id: z.string().uuid() }))
  .handler(async ({ data, context }) => {
    const { data: request, error: requestError } = await context.supabase
      .from("site_visit_requests")
      .select("id, requester_id, requester_name, start_date, end_date, status, published_at")
      .eq("id", data.request_id)
      .maybeSingle();

    if (requestError) throw new Error(requestError.message);
    if (!request) throw new Error("Request not found");
    if (request.requester_id !== context.userId) {
      throw new Error("Only the requester can send this notification");
    }
    if (request.status !== "pending" || !request.published_at) {
      throw new Error("Publish the request before notifying admins");
    }

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: adminRoles, error: rolesError } = await supabaseAdmin
      .from("user_roles")
      .select("user_id")
      .eq("role", "admin");
    if (rolesError) throw new Error(rolesError.message);

    const adminIds = [...new Set((adminRoles ?? []).map((role) => role.user_id))];
    if (adminIds.length === 0) return { sent: 0, failed: 0, recipients: 0 };

    const { data: recipients, error: recipientsError } = await supabaseAdmin
      .from("admin_whatsapp_recipients")
      .select("whatsapp_number")
      .in("user_id", adminIds)
      .eq("is_enabled", true);
    if (recipientsError) throw new Error(recipientsError.message);
    if (!recipients?.length) return { sent: 0, failed: 0, recipients: 0 };

    const config = getWhatsAppConfig();
    const reviewUrl = `${getAppBaseUrl()}/requests/${request.id}`;
    const templateParameters = [
      request.requester_name,
      request.start_date,
      request.end_date,
      reviewUrl,
    ];
    const recipientNumbers = [...new Set(recipients.map((recipient) => recipient.whatsapp_number))];
    const results = await Promise.all(
      recipientNumbers.map((recipient) =>
        sendTemplateMessage(config, recipient, templateParameters),
      ),
    );
    const sent = results.filter(Boolean).length;

    return {
      sent,
      failed: results.length - sent,
      recipients: results.length,
    };
  });
