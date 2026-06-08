CREATE TABLE IF NOT EXISTS public.admin_registration_settings (
  id BOOLEAN PRIMARY KEY DEFAULT TRUE CHECK (id),
  admin_registration_code TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.admin_registration_settings ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.admin_registration_settings FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.admin_registration_settings TO service_role;

WITH approver_only AS (
  SELECT user_id
  FROM public.user_roles r
  WHERE r.role = 'approver'
    AND NOT EXISTS (
      SELECT 1
      FROM public.user_roles existing
      WHERE existing.user_id = r.user_id
        AND existing.role IN ('requester', 'admin')
    )
)
INSERT INTO public.user_roles (user_id, role)
SELECT user_id, 'requester'::public.app_role
FROM approver_only
ON CONFLICT DO NOTHING;

DELETE FROM public.user_roles WHERE role = 'approver';

DELETE FROM public.user_roles requester
WHERE requester.role = 'requester'
  AND EXISTS (
    SELECT 1
    FROM public.user_roles admin_role
    WHERE admin_role.user_id = requester.user_id
      AND admin_role.role = 'admin'
  );

INSERT INTO public.user_roles (user_id, role)
SELECT users.id, 'requester'::public.app_role
FROM auth.users users
WHERE NOT EXISTS (
  SELECT 1
  FROM public.user_roles roles
  WHERE roles.user_id = users.id
)
ON CONFLICT DO NOTHING;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'user_roles_supported_account_type'
      AND conrelid = 'public.user_roles'::regclass
  ) THEN
    ALTER TABLE public.user_roles
      ADD CONSTRAINT user_roles_supported_account_type
      CHECK (role IN ('requester'::public.app_role, 'admin'::public.app_role));
  END IF;
END;
$$;

CREATE UNIQUE INDEX IF NOT EXISTS user_roles_one_account_type_per_user
ON public.user_roles (user_id);

CREATE OR REPLACE FUNCTION public.is_admin(_user_id UUID)
RETURNS BOOLEAN
LANGUAGE SQL
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.user_roles
    WHERE user_id = _user_id
      AND role = 'admin'
  )
$$;

CREATE OR REPLACE FUNCTION public.is_approver_or_admin(_user_id UUID)
RETURNS BOOLEAN
LANGUAGE SQL
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.is_admin(_user_id)
$$;

CREATE OR REPLACE FUNCTION public.admin_registration_code_configured()
RETURNS BOOLEAN
LANGUAGE PLPGSQL
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN
    RAISE EXCEPTION 'Only admins can view admin registration code status';
  END IF;

  RETURN EXISTS (
    SELECT 1
    FROM public.admin_registration_settings
    WHERE id = TRUE
      AND NULLIF(BTRIM(admin_registration_code), '') IS NOT NULL
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.set_admin_registration_code(_code TEXT)
RETURNS VOID
LANGUAGE PLPGSQL
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  clean_code TEXT := NULLIF(BTRIM(_code), '');
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN
    RAISE EXCEPTION 'Only admins can update the admin registration code';
  END IF;

  IF clean_code IS NULL OR LENGTH(clean_code) < 8 THEN
    RAISE EXCEPTION 'Admin registration code must be at least 8 characters';
  END IF;

  INSERT INTO public.admin_registration_settings (id, admin_registration_code, updated_at)
  VALUES (TRUE, clean_code, now())
  ON CONFLICT (id) DO UPDATE
  SET admin_registration_code = EXCLUDED.admin_registration_code,
      updated_at = EXCLUDED.updated_at;
END;
$$;

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE PLPGSQL
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  requested_role TEXT := COALESCE(NULLIF(BTRIM(NEW.raw_user_meta_data->>'requested_role'), ''), 'requester');
  provided_admin_code TEXT := NULLIF(BTRIM(NEW.raw_user_meta_data->>'admin_registration_code'), '');
  configured_admin_code TEXT;
  user_count INTEGER;
  assigned_role public.app_role := 'requester'::public.app_role;
BEGIN
  IF requested_role NOT IN ('requester', 'admin') THEN
    RAISE EXCEPTION 'Unsupported account type';
  END IF;

  INSERT INTO public.profiles (id, full_name, email)
  VALUES (NEW.id, COALESCE(NULLIF(BTRIM(NEW.raw_user_meta_data->>'full_name'), ''), NEW.email), NEW.email)
  ON CONFLICT (id) DO UPDATE
  SET full_name = EXCLUDED.full_name,
      email = EXCLUDED.email;

  IF requested_role = 'admin' THEN
    SELECT COUNT(*) INTO user_count FROM auth.users;
    SELECT admin_registration_code
    INTO configured_admin_code
    FROM public.admin_registration_settings
    WHERE id = TRUE;

    IF user_count = 1 OR (
      configured_admin_code IS NOT NULL
      AND provided_admin_code = configured_admin_code
    ) THEN
      assigned_role := 'admin'::public.app_role;
    ELSE
      RAISE EXCEPTION 'Admin registration requires a valid admin registration code';
    END IF;
  END IF;

  INSERT INTO public.user_roles (user_id, role)
  VALUES (NEW.id, assigned_role)
  ON CONFLICT (user_id) DO UPDATE
  SET role = EXCLUDED.role;

  RETURN NEW;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.is_admin(uuid) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.admin_registration_code_configured() FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.set_admin_registration_code(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_admin(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_registration_code_configured() TO authenticated;
GRANT EXECUTE ON FUNCTION public.set_admin_registration_code(text) TO authenticated;

NOTIFY pgrst, 'reload schema';
