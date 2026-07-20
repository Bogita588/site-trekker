CREATE TABLE IF NOT EXISTS public.site_visit_people (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  full_name TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'member',
  department TEXT,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT site_visit_people_supported_role CHECK (role IN ('member', 'driver')),
  CONSTRAINT site_visit_people_full_name_present CHECK (NULLIF(BTRIM(full_name), '') IS NOT NULL)
);

CREATE UNIQUE INDEX IF NOT EXISTS site_visit_people_unique_active_identity
ON public.site_visit_people (
  lower(BTRIM(full_name)),
  role,
  lower(BTRIM(COALESCE(department, '')))
)
WHERE is_active;

CREATE INDEX IF NOT EXISTS site_visit_people_active_role_name_idx
ON public.site_visit_people (is_active, role, full_name);

ALTER TABLE public.site_visit_people ENABLE ROW LEVEL SECURITY;

GRANT SELECT ON public.site_visit_people TO authenticated;
GRANT INSERT, UPDATE, DELETE ON public.site_visit_people TO authenticated;
GRANT ALL ON public.site_visit_people TO service_role;

DROP POLICY IF EXISTS "Authenticated view active site visit people" ON public.site_visit_people;
CREATE POLICY "Authenticated view active site visit people"
ON public.site_visit_people
FOR SELECT
TO authenticated
USING (is_active OR public.is_admin(auth.uid()));

DROP POLICY IF EXISTS "Admins manage site visit people" ON public.site_visit_people;
CREATE POLICY "Admins manage site visit people"
ON public.site_visit_people
FOR ALL
TO authenticated
USING (public.is_admin(auth.uid()))
WITH CHECK (public.is_admin(auth.uid()));

ALTER TABLE public.site_visit_team_members
  ADD COLUMN IF NOT EXISTS external_person_id UUID REFERENCES public.site_visit_people(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS site_visit_team_members_external_person_id_idx
ON public.site_visit_team_members (external_person_id);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'site_visit_team_members_one_linked_person'
      AND conrelid = 'public.site_visit_team_members'::regclass
  ) THEN
    ALTER TABLE public.site_visit_team_members
      ADD CONSTRAINT site_visit_team_members_one_linked_person
      CHECK (member_user_id IS NULL OR external_person_id IS NULL);
  END IF;
END $$;

CREATE OR REPLACE FUNCTION public.touch_site_visit_people_updated_at()
RETURNS TRIGGER
LANGUAGE PLPGSQL
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS touch_site_visit_people_updated_at_trigger
  ON public.site_visit_people;

CREATE TRIGGER touch_site_visit_people_updated_at_trigger
BEFORE UPDATE ON public.site_visit_people
FOR EACH ROW
EXECUTE FUNCTION public.touch_site_visit_people_updated_at();

DROP FUNCTION IF EXISTS public.member_availability(DATE, DATE, UUID);

CREATE OR REPLACE FUNCTION public.member_availability(
  _start_date DATE,
  _end_date DATE,
  _exclude_request_id UUID DEFAULT NULL
)
RETURNS TABLE (
  member_key TEXT,
  member_user_id UUID,
  external_person_id UUID,
  member_name TEXT,
  member_email TEXT,
  member_role TEXT,
  member_department TEXT,
  is_taken BOOLEAN,
  taken_start_date DATE,
  taken_end_date DATE,
  taken_status TEXT,
  taken_request_id UUID
)
LANGUAGE SQL
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  WITH selectable_members AS (
    SELECT
      'user:' || p.id::text AS member_key,
      p.id AS member_user_id,
      NULL::UUID AS external_person_id,
      COALESCE(NULLIF(BTRIM(p.full_name), ''), p.email, 'Unnamed user') AS member_name,
      p.email AS member_email,
      'registered'::TEXT AS member_role,
      NULL::TEXT AS member_department
    FROM public.profiles p

    UNION ALL

    SELECT
      'external:' || person.id::text AS member_key,
      NULL::UUID AS member_user_id,
      person.id AS external_person_id,
      person.full_name AS member_name,
      NULL::TEXT AS member_email,
      person.role AS member_role,
      person.department AS member_department
    FROM public.site_visit_people person
    WHERE person.is_active
  )
  SELECT
    selectable_members.member_key,
    selectable_members.member_user_id,
    selectable_members.external_person_id,
    selectable_members.member_name,
    selectable_members.member_email,
    selectable_members.member_role,
    selectable_members.member_department,
    booking.id IS NOT NULL AS is_taken,
    booking.start_date AS taken_start_date,
    booking.end_date AS taken_end_date,
    booking.status AS taken_status,
    booking.id AS taken_request_id
  FROM selectable_members
  LEFT JOIN LATERAL (
    SELECT r.id, r.start_date, r.end_date, r.status, r.created_at
    FROM public.site_visit_team_members tm
    JOIN public.site_visit_requests r ON r.id = tm.request_id
    WHERE (
      (
        selectable_members.member_user_id IS NOT NULL
        AND tm.member_user_id = selectable_members.member_user_id
      )
      OR (
        selectable_members.external_person_id IS NOT NULL
        AND tm.external_person_id = selectable_members.external_person_id
      )
    )
      AND r.status IN ('pending', 'approved')
      AND r.start_date <= _end_date
      AND r.end_date >= _start_date
      AND (_exclude_request_id IS NULL OR r.id <> _exclude_request_id)
    ORDER BY
      CASE WHEN r.status = 'approved' THEN 0 ELSE 1 END,
      r.start_date,
      r.end_date,
      r.created_at
    LIMIT 1
  ) booking ON true
  ORDER BY
    CASE selectable_members.member_role
      WHEN 'driver' THEN 0
      WHEN 'member' THEN 1
      ELSE 2
    END,
    selectable_members.member_name,
    selectable_members.member_email;
$$;

CREATE OR REPLACE FUNCTION public.sync_and_validate_site_visit_team_member()
RETURNS TRIGGER
LANGUAGE PLPGSQL
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  selected_member_name TEXT;
  selected_member_department TEXT;
  request_row RECORD;
  conflict_row RECORD;
BEGIN
  IF NEW.member_user_id IS NOT NULL AND NEW.external_person_id IS NOT NULL THEN
    RAISE EXCEPTION 'Select either a registered user or a manual site visit person, not both';
  END IF;

  IF NEW.member_user_id IS NULL AND NEW.external_person_id IS NULL THEN
    IF NULLIF(BTRIM(COALESCE(NEW.member_name, '')), '') IS NULL THEN
      RAISE EXCEPTION 'Select a team member';
    END IF;

    RETURN NEW;
  END IF;

  IF NEW.member_user_id IS NOT NULL THEN
    SELECT COALESCE(NULLIF(BTRIM(p.full_name), ''), p.email, 'Unnamed user')
    INTO selected_member_name
    FROM public.profiles p
    WHERE p.id = NEW.member_user_id;

    IF selected_member_name IS NULL THEN
      RAISE EXCEPTION 'Select a valid team member';
    END IF;

    NEW.external_person_id := NULL;
    NEW.member_name := selected_member_name;
  ELSE
    SELECT
      person.full_name,
      COALESCE(NULLIF(BTRIM(person.department), ''), initcap(person.role))
    INTO selected_member_name, selected_member_department
    FROM public.site_visit_people person
    WHERE person.id = NEW.external_person_id;

    IF selected_member_name IS NULL THEN
      RAISE EXCEPTION 'Select a valid site visit person';
    END IF;

    NEW.member_user_id := NULL;
    NEW.member_name := selected_member_name;
    NEW.department := COALESCE(NULLIF(BTRIM(NEW.department), ''), selected_member_department);
  END IF;

  SELECT r.id, r.start_date, r.end_date, r.status
  INTO request_row
  FROM public.site_visit_requests r
  WHERE r.id = NEW.request_id;

  IF NOT FOUND THEN
    RETURN NEW;
  END IF;

  IF request_row.status IN ('pending', 'approved') THEN
    SELECT r.status, r.start_date, r.end_date
    INTO conflict_row
    FROM public.site_visit_team_members tm
    JOIN public.site_visit_requests r ON r.id = tm.request_id
    WHERE tm.request_id <> NEW.request_id
      AND (NEW.id IS NULL OR tm.id <> NEW.id)
      AND (
        (NEW.member_user_id IS NOT NULL AND tm.member_user_id = NEW.member_user_id)
        OR (NEW.external_person_id IS NOT NULL AND tm.external_person_id = NEW.external_person_id)
      )
      AND r.status IN ('pending', 'approved')
      AND r.start_date <= request_row.end_date
      AND r.end_date >= request_row.start_date
    ORDER BY
      CASE WHEN r.status = 'approved' THEN 0 ELSE 1 END,
      r.start_date,
      r.end_date,
      r.created_at
    LIMIT 1;

    IF FOUND THEN
      RAISE EXCEPTION '% is already selected for a % site visit from % to %',
        selected_member_name,
        conflict_row.status,
        conflict_row.start_date,
        conflict_row.end_date;
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS sync_and_validate_site_visit_team_member_trigger
  ON public.site_visit_team_members;

CREATE TRIGGER sync_and_validate_site_visit_team_member_trigger
BEFORE INSERT OR UPDATE OF member_user_id, external_person_id, member_name, request_id
ON public.site_visit_team_members
FOR EACH ROW
EXECUTE FUNCTION public.sync_and_validate_site_visit_team_member();

CREATE OR REPLACE FUNCTION public.validate_site_visit_request_members()
RETURNS TRIGGER
LANGUAGE PLPGSQL
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  conflict_row RECORD;
BEGIN
  IF NEW.status NOT IN ('pending', 'approved') THEN
    RETURN NEW;
  END IF;

  SELECT
    COALESCE(
      NULLIF(BTRIM(p.full_name), ''),
      p.email,
      person.full_name,
      current_tm.member_name
    ) AS member_name,
    other.status,
    other.start_date,
    other.end_date
  INTO conflict_row
  FROM public.site_visit_team_members current_tm
  JOIN public.site_visit_team_members other_tm
    ON other_tm.request_id <> NEW.id
   AND (
      (current_tm.member_user_id IS NOT NULL AND other_tm.member_user_id = current_tm.member_user_id)
      OR (current_tm.external_person_id IS NOT NULL AND other_tm.external_person_id = current_tm.external_person_id)
   )
  JOIN public.site_visit_requests other ON other.id = other_tm.request_id
  LEFT JOIN public.profiles p ON p.id = current_tm.member_user_id
  LEFT JOIN public.site_visit_people person ON person.id = current_tm.external_person_id
  WHERE current_tm.request_id = NEW.id
    AND (current_tm.member_user_id IS NOT NULL OR current_tm.external_person_id IS NOT NULL)
    AND other.status IN ('pending', 'approved')
    AND other.start_date <= NEW.end_date
    AND other.end_date >= NEW.start_date
  ORDER BY
    CASE WHEN other.status = 'approved' THEN 0 ELSE 1 END,
    other.start_date,
    other.end_date,
    other.created_at
  LIMIT 1;

  IF FOUND THEN
    RAISE EXCEPTION '% is already selected for a % site visit from % to %',
      conflict_row.member_name,
      conflict_row.status,
      conflict_row.start_date,
      conflict_row.end_date;
  END IF;

  RETURN NEW;
END;
$$;

GRANT EXECUTE ON FUNCTION public.member_availability(date, date, uuid) TO authenticated;

REVOKE EXECUTE ON FUNCTION public.touch_site_visit_people_updated_at() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.sync_and_validate_site_visit_team_member() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.validate_site_visit_request_members() FROM PUBLIC, anon, authenticated;

NOTIFY pgrst, 'reload schema';
