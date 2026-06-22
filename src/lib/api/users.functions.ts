import { createServerFn } from "@tanstack/react-start";
import process from "node:process";
import { z } from "zod";
import { normalizeAppBaseUrl, SITE_TREKKER_APP_BASE_URL } from "@/lib/app-url";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const whatsappNumberSchema = z.preprocess(
  (value) => {
    if (typeof value !== "string") return value;
    const digits = value.replace(/\D/g, "");
    return digits || null;
  },
  z
    .string()
    .regex(/^[1-9][0-9]{7,14}$/, "Use an international WhatsApp number, for example 254712345678")
    .nullable(),
);

async function assertAdmin(supabase: any, userId: string) {
  const { data, error } = await supabase
    .from("user_roles")
    .select("role")
    .eq("user_id", userId)
    .eq("role", "admin")
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) throw new Error("Forbidden: admin only");
}

function getAppBaseUrl() {
  const configuredUrl =
    process.env.APP_BASE_URL ||
    process.env.SITE_URL ||
    process.env.VERCEL_PROJECT_PRODUCTION_URL ||
    process.env.VERCEL_URL;
  const fallbackUrl = import.meta.env.VITE_APP_BASE_URL || import.meta.env.VITE_SITE_URL;
  return normalizeAppBaseUrl(configuredUrl || fallbackUrl || SITE_TREKKER_APP_BASE_URL);
}

export const listUsers = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context.supabase, context.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    const { data: list, error } = await supabaseAdmin.auth.admin.listUsers({
      page: 1,
      perPage: 200,
    });
    if (error) throw new Error(error.message);

    const ids = list.users.map((u) => u.id);
    const [{ data: profiles }, { data: roles }, { data: whatsappRecipients }] = await Promise.all([
      supabaseAdmin.from("profiles").select("id, full_name, email").in("id", ids),
      supabaseAdmin.from("user_roles").select("user_id, role").in("user_id", ids),
      supabaseAdmin
        .from("admin_whatsapp_recipients")
        .select("user_id, whatsapp_number")
        .in("user_id", ids),
    ]);
    const pmap = new Map((profiles ?? []).map((p) => [p.id, p]));
    const rmap = new Map((roles ?? []).map((r) => [r.user_id, r.role]));
    const wmap = new Map(
      (whatsappRecipients ?? []).map((recipient) => [recipient.user_id, recipient.whatsapp_number]),
    );

    return list.users.map((u) => ({
      id: u.id,
      email: u.email ?? pmap.get(u.id)?.email ?? "",
      full_name: pmap.get(u.id)?.full_name ?? null,
      role: (rmap.get(u.id) as "admin" | "requester" | undefined) ?? "requester",
      whatsapp_number: wmap.get(u.id) ?? null,
      created_at: u.created_at,
      last_sign_in_at: u.last_sign_in_at ?? null,
      invited_at: u.invited_at ?? null,
      email_confirmed_at: u.email_confirmed_at ?? null,
    }));
  });

export const inviteUser = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z
      .object({
        email: z.string().email().max(255),
        full_name: z.string().min(1).max(255),
        role: z.enum(["admin", "requester"]),
        whatsapp_number: whatsappNumberSchema.optional(),
      })
      .superRefine((data, ctx) => {
        if (data.role === "admin" && !data.whatsapp_number) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ["whatsapp_number"],
            message: "WhatsApp number is required for admins",
          });
        }
      }),
  )
  .handler(async ({ data, context }) => {
    await assertAdmin(context.supabase, context.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    const { data: invited, error } = await supabaseAdmin.auth.admin.inviteUserByEmail(data.email, {
      redirectTo: `${getAppBaseUrl()}/set-password`,
      data: { full_name: data.full_name, requested_role: "requester" },
    });
    if (error) throw new Error(error.message);
    const newUserId = invited.user?.id;
    if (!newUserId) throw new Error("Failed to create user");

    // Ensure profile reflects provided name
    await supabaseAdmin
      .from("profiles")
      .upsert({ id: newUserId, full_name: data.full_name, email: data.email });

    // Override role if admin requested
    if (data.role === "admin") {
      const { error: rErr } = await supabaseAdmin
        .from("user_roles")
        .upsert({ user_id: newUserId, role: "admin" }, { onConflict: "user_id" });
      // Some schemas only allow one role per user — clean any 'requester' row
      if (!rErr) {
        await supabaseAdmin
          .from("user_roles")
          .delete()
          .eq("user_id", newUserId)
          .eq("role", "requester");
      }
    }
    const { error: roleError } = await supabaseAdmin
      .from("user_roles")
      .upsert({ user_id: newUserId, role: data.role }, { onConflict: "user_id" });
    if (roleError) throw new Error(roleError.message);

    if (data.role === "admin" && data.whatsapp_number) {
      const { error: whatsappError } = await supabaseAdmin
        .from("admin_whatsapp_recipients")
        .upsert({
          user_id: newUserId,
          whatsapp_number: data.whatsapp_number,
          is_enabled: true,
          updated_at: new Date().toISOString(),
        });
      if (whatsappError) throw new Error(whatsappError.message);
    }

    return { ok: true, userId: newUserId };
  });

export const updateUser = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({
      user_id: z.string().uuid(),
      full_name: z.string().min(1).max(255).optional(),
      role: z.enum(["admin", "requester"]).optional(),
      whatsapp_number: whatsappNumberSchema.optional(),
    }),
  )
  .handler(async ({ data, context }) => {
    await assertAdmin(context.supabase, context.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    if (data.full_name !== undefined) {
      const { error } = await supabaseAdmin
        .from("profiles")
        .update({ full_name: data.full_name })
        .eq("id", data.user_id);
      if (error) throw new Error(error.message);
    }
    if (data.role !== undefined) {
      if (data.user_id === context.userId && data.role !== "admin") {
        throw new Error("You cannot remove your own admin role");
      }
      await supabaseAdmin.from("user_roles").delete().eq("user_id", data.user_id);
      const { error } = await supabaseAdmin
        .from("user_roles")
        .insert({ user_id: data.user_id, role: data.role });
      if (error) throw new Error(error.message);
    }

    if (data.whatsapp_number !== undefined) {
      const { data: adminRole, error: adminRoleError } = await supabaseAdmin
        .from("user_roles")
        .select("user_id")
        .eq("user_id", data.user_id)
        .eq("role", "admin")
        .maybeSingle();
      if (adminRoleError) throw new Error(adminRoleError.message);

      if (adminRole && data.whatsapp_number) {
        const { error } = await supabaseAdmin.from("admin_whatsapp_recipients").upsert({
          user_id: data.user_id,
          whatsapp_number: data.whatsapp_number,
          is_enabled: true,
          updated_at: new Date().toISOString(),
        });
        if (error) throw new Error(error.message);
      } else {
        const { error } = await supabaseAdmin
          .from("admin_whatsapp_recipients")
          .delete()
          .eq("user_id", data.user_id);
        if (error) throw new Error(error.message);
      }
    } else if (data.role !== undefined && data.role !== "admin") {
      const { error } = await supabaseAdmin
        .from("admin_whatsapp_recipients")
        .delete()
        .eq("user_id", data.user_id);
      if (error) throw new Error(error.message);
    }
    return { ok: true };
  });

export const deleteUser = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ user_id: z.string().uuid() }))
  .handler(async ({ data, context }) => {
    await assertAdmin(context.supabase, context.userId);
    if (data.user_id === context.userId) {
      throw new Error("You cannot delete your own account");
    }
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    const { error: clearApprovalsError } = await supabaseAdmin
      .from("site_visit_requests")
      .update({ approved_by: null })
      .eq("approved_by", data.user_id);
    if (clearApprovalsError) throw new Error(clearApprovalsError.message);

    const { error } = await supabaseAdmin.auth.admin.deleteUser(data.user_id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });
