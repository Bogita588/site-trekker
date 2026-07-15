ALTER TABLE public.site_visit_team_members
  ADD COLUMN IF NOT EXISTS member_user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS site_visit_team_members_member_user_id_idx
ON public.site_visit_team_members (member_user_id);

UPDATE public.site_visit_team_members tm
SET member_user_id = p.id
FROM public.profiles p
WHERE tm.member_user_id IS NULL
  AND (
    lower(trim(tm.member_name)) = lower(trim(COALESCE(p.full_name, '')))
    OR lower(trim(tm.member_name)) = lower(trim(COALESCE(p.email, '')))
  );

CREATE TABLE IF NOT EXISTS public.notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  type TEXT NOT NULL,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  related_request_id UUID REFERENCES public.site_visit_requests(id) ON DELETE CASCADE,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  read_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS notifications_user_created_at_idx
ON public.notifications (user_id, created_at DESC);

CREATE UNIQUE INDEX IF NOT EXISTS notifications_unique_site_visit_assignment
ON public.notifications (user_id, type, related_request_id)
WHERE type = 'site_visit_assignment' AND related_request_id IS NOT NULL;

ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;

GRANT SELECT, UPDATE ON public.notifications TO authenticated;
GRANT ALL ON public.notifications TO service_role;

DROP POLICY IF EXISTS "Users view own notifications" ON public.notifications;
CREATE POLICY "Users view own notifications"
ON public.notifications
FOR SELECT
TO authenticated
USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users update own notifications" ON public.notifications;
CREATE POLICY "Users update own notifications"
ON public.notifications
FOR UPDATE
TO authenticated
USING (auth.uid() = user_id)
WITH CHECK (auth.uid() = user_id);

CREATE OR REPLACE FUNCTION public.member_availability(
  _start_date DATE,
  _end_date DATE,
  _exclude_request_id UUID DEFAULT NULL
)
RETURNS TABLE (
  member_user_id UUID,
  member_name TEXT,
  member_email TEXT,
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
  SELECT
    p.id AS member_user_id,
    COALESCE(NULLIF(BTRIM(p.full_name), ''), p.email, 'Unnamed user') AS member_name,
    p.email AS member_email,
    booking.id IS NOT NULL AS is_taken,
    booking.start_date AS taken_start_date,
    booking.end_date AS taken_end_date,
    booking.status AS taken_status,
    booking.id AS taken_request_id
  FROM public.profiles p
  LEFT JOIN LATERAL (
    SELECT r.id, r.start_date, r.end_date, r.status, r.created_at
    FROM public.site_visit_team_members tm
    JOIN public.site_visit_requests r ON r.id = tm.request_id
    WHERE tm.member_user_id = p.id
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
  ORDER BY member_name, member_email;
$$;

CREATE OR REPLACE FUNCTION public.sync_and_validate_site_visit_team_member()
RETURNS TRIGGER
LANGUAGE PLPGSQL
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  selected_member_name TEXT;
  request_row RECORD;
  conflict_row RECORD;
BEGIN
  IF NEW.member_user_id IS NULL THEN
    IF NULLIF(BTRIM(COALESCE(NEW.member_name, '')), '') IS NULL THEN
      RAISE EXCEPTION 'Select a team member';
    END IF;

    RETURN NEW;
  END IF;

  SELECT COALESCE(NULLIF(BTRIM(p.full_name), ''), p.email, 'Unnamed user')
  INTO selected_member_name
  FROM public.profiles p
  WHERE p.id = NEW.member_user_id;

  IF selected_member_name IS NULL THEN
    RAISE EXCEPTION 'Select a valid team member';
  END IF;

  NEW.member_name := selected_member_name;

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
    WHERE tm.member_user_id = NEW.member_user_id
      AND tm.request_id <> NEW.request_id
      AND (NEW.id IS NULL OR tm.id <> NEW.id)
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
BEFORE INSERT OR UPDATE OF member_user_id, member_name, request_id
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
    COALESCE(NULLIF(BTRIM(p.full_name), ''), p.email, current_tm.member_name) AS member_name,
    other.status,
    other.start_date,
    other.end_date
  INTO conflict_row
  FROM public.site_visit_team_members current_tm
  JOIN public.site_visit_team_members other_tm
    ON other_tm.member_user_id = current_tm.member_user_id
   AND other_tm.request_id <> NEW.id
  JOIN public.site_visit_requests other ON other.id = other_tm.request_id
  LEFT JOIN public.profiles p ON p.id = current_tm.member_user_id
  WHERE current_tm.request_id = NEW.id
    AND current_tm.member_user_id IS NOT NULL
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

DROP TRIGGER IF EXISTS validate_site_visit_request_members_trigger
  ON public.site_visit_requests;

CREATE TRIGGER validate_site_visit_request_members_trigger
BEFORE INSERT OR UPDATE OF status, start_date, end_date
ON public.site_visit_requests
FOR EACH ROW
EXECUTE FUNCTION public.validate_site_visit_request_members();

CREATE OR REPLACE FUNCTION public.upsert_site_visit_member_notification(
  _request_id UUID,
  _member_user_id UUID
)
RETURNS VOID
LANGUAGE PLPGSQL
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  request_row RECORD;
BEGIN
  IF _member_user_id IS NULL THEN
    RETURN;
  END IF;

  SELECT r.id, r.requester_name, r.start_date, r.end_date, r.status
  INTO request_row
  FROM public.site_visit_requests r
  WHERE r.id = _request_id;

  IF NOT FOUND OR request_row.status NOT IN ('pending', 'approved') THEN
    RETURN;
  END IF;

  INSERT INTO public.notifications (
    user_id,
    type,
    title,
    body,
    related_request_id,
    metadata,
    read_at,
    created_at
  )
  VALUES (
    _member_user_id,
    'site_visit_assignment',
    'Site visit assignment',
    format(
      'You have been selected for %s''s site visit from %s to %s.',
      request_row.requester_name,
      request_row.start_date,
      request_row.end_date
    ),
    _request_id,
    jsonb_build_object(
      'request_id', _request_id,
      'requester_name', request_row.requester_name,
      'start_date', request_row.start_date,
      'end_date', request_row.end_date,
      'status', request_row.status
    ),
    NULL,
    now()
  )
  ON CONFLICT (user_id, type, related_request_id)
    WHERE type = 'site_visit_assignment' AND related_request_id IS NOT NULL
  DO UPDATE SET
    title = EXCLUDED.title,
    body = EXCLUDED.body,
    metadata = EXCLUDED.metadata,
    read_at = NULL,
    created_at = now();
END;
$$;

CREATE OR REPLACE FUNCTION public.notify_site_visit_member_assignment()
RETURNS TRIGGER
LANGUAGE PLPGSQL
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.member_user_id IS NOT NULL THEN
    PERFORM public.upsert_site_visit_member_notification(NEW.request_id, NEW.member_user_id);
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS notify_site_visit_member_assignment_trigger
  ON public.site_visit_team_members;

CREATE TRIGGER notify_site_visit_member_assignment_trigger
AFTER INSERT OR UPDATE OF member_user_id, request_id
ON public.site_visit_team_members
FOR EACH ROW
EXECUTE FUNCTION public.notify_site_visit_member_assignment();

CREATE OR REPLACE FUNCTION public.notify_site_visit_members_for_request()
RETURNS TRIGGER
LANGUAGE PLPGSQL
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  selected_member_id UUID;
BEGIN
  IF NEW.status NOT IN ('pending', 'approved') THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'UPDATE' THEN
    IF OLD.status IS NOT DISTINCT FROM NEW.status
      AND OLD.start_date IS NOT DISTINCT FROM NEW.start_date
      AND OLD.end_date IS NOT DISTINCT FROM NEW.end_date
    THEN
      RETURN NEW;
    END IF;
  END IF;

  FOR selected_member_id IN
    SELECT DISTINCT tm.member_user_id
    FROM public.site_visit_team_members tm
    WHERE tm.request_id = NEW.id
      AND tm.member_user_id IS NOT NULL
  LOOP
    PERFORM public.upsert_site_visit_member_notification(NEW.id, selected_member_id);
  END LOOP;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS notify_site_visit_members_for_request_trigger
  ON public.site_visit_requests;

CREATE TRIGGER notify_site_visit_members_for_request_trigger
AFTER INSERT OR UPDATE OF status, start_date, end_date
ON public.site_visit_requests
FOR EACH ROW
EXECUTE FUNCTION public.notify_site_visit_members_for_request();

GRANT EXECUTE ON FUNCTION public.member_availability(date, date, uuid) TO authenticated;

REVOKE EXECUTE ON FUNCTION public.sync_and_validate_site_visit_team_member() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.validate_site_visit_request_members() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.upsert_site_visit_member_notification(uuid, uuid) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.notify_site_visit_member_assignment() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.notify_site_visit_members_for_request() FROM PUBLIC, anon, authenticated;

NOTIFY pgrst, 'reload schema';
