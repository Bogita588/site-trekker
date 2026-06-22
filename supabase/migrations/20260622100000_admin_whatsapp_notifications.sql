CREATE TABLE IF NOT EXISTS public.admin_whatsapp_recipients (
  user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  whatsapp_number TEXT NOT NULL,
  is_enabled BOOLEAN NOT NULL DEFAULT true,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT admin_whatsapp_recipients_number_check
    CHECK (whatsapp_number ~ '^[1-9][0-9]{7,14}$')
);

ALTER TABLE public.admin_whatsapp_recipients ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.admin_whatsapp_recipients FROM anon, authenticated;
GRANT ALL ON public.admin_whatsapp_recipients TO service_role;

COMMENT ON TABLE public.admin_whatsapp_recipients IS
  'Server-only WhatsApp notification recipients for users who currently have the admin role.';

NOTIFY pgrst, 'reload schema';
