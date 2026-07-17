ALTER TABLE public.settings
ADD COLUMN IF NOT EXISTS site_visit_applications_open BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN IF NOT EXISTS site_visit_application_opens_on DATE,
ADD COLUMN IF NOT EXISTS site_visit_application_closes_on DATE,
ADD COLUMN IF NOT EXISTS site_visit_application_target_month DATE;

UPDATE public.settings
SET site_visit_application_target_month = date_trunc('month', current_date + interval '1 month')::date
WHERE site_visit_application_target_month IS NULL;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'settings_site_visit_application_window_order'
      AND conrelid = 'public.settings'::regclass
  ) THEN
    ALTER TABLE public.settings
      ADD CONSTRAINT settings_site_visit_application_window_order
      CHECK (
        site_visit_application_opens_on IS NULL
        OR site_visit_application_closes_on IS NULL
        OR site_visit_application_opens_on <= site_visit_application_closes_on
      );
  END IF;
END $$;

ALTER TABLE public.site_visit_projects
ADD COLUMN IF NOT EXISTS region TEXT,
ADD COLUMN IF NOT EXISTS stage TEXT;

ALTER TABLE public.site_visit_requests
ADD COLUMN IF NOT EXISTS planning_status TEXT NOT NULL DEFAULT 'unplanned',
ADD COLUMN IF NOT EXISTS planned_visit_date DATE,
ADD COLUMN IF NOT EXISTS planning_group_key TEXT,
ADD COLUMN IF NOT EXISTS planning_notes TEXT,
ADD COLUMN IF NOT EXISTS optimized_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
ADD COLUMN IF NOT EXISTS optimized_at TIMESTAMPTZ;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'site_visit_requests_planning_status_check'
      AND conrelid = 'public.site_visit_requests'::regclass
  ) THEN
    ALTER TABLE public.site_visit_requests
      ADD CONSTRAINT site_visit_requests_planning_status_check
      CHECK (planning_status IN ('unplanned', 'combine', 'scheduled', 'deferred', 'conflict', 'completed'));
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS site_visit_projects_region_county_visit_date_idx
ON public.site_visit_projects (lower(region), lower(county), visit_date);

CREATE INDEX IF NOT EXISTS site_visit_requests_planning_idx
ON public.site_visit_requests (planning_status, planned_visit_date, start_date, end_date);

CREATE OR REPLACE FUNCTION public.site_visit_applications_are_open()
RETURNS BOOLEAN
LANGUAGE SQL
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE((
    SELECT
      site_visit_applications_open
      AND (site_visit_application_opens_on IS NULL OR current_date >= site_visit_application_opens_on)
      AND (site_visit_application_closes_on IS NULL OR current_date <= site_visit_application_closes_on)
    FROM public.settings
    ORDER BY updated_at DESC
    LIMIT 1
  ), true)
$$;

CREATE OR REPLACE FUNCTION public.enforce_site_visit_application_window()
RETURNS TRIGGER
LANGUAGE PLPGSQL
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  settings_row RECORD;
  target_start DATE;
  target_end DATE;
BEGIN
  IF auth.uid() IS NULL OR public.is_admin(auth.uid()) THEN
    RETURN NEW;
  END IF;

  IF NEW.status <> 'pending' THEN
    RETURN NEW;
  END IF;

  SELECT
    site_visit_applications_open,
    site_visit_application_opens_on,
    site_visit_application_closes_on,
    site_visit_application_target_month
  INTO settings_row
  FROM public.settings
  ORDER BY updated_at DESC
  LIMIT 1;

  IF FOUND THEN
    IF NOT (
      settings_row.site_visit_applications_open
      AND (
        settings_row.site_visit_application_opens_on IS NULL
        OR current_date >= settings_row.site_visit_application_opens_on
      )
      AND (
        settings_row.site_visit_application_closes_on IS NULL
        OR current_date <= settings_row.site_visit_application_closes_on
      )
    ) THEN
      RAISE EXCEPTION 'Site visit applications are closed';
    END IF;

    IF settings_row.site_visit_application_target_month IS NOT NULL THEN
      target_start := date_trunc('month', settings_row.site_visit_application_target_month)::date;
      target_end := (target_start + interval '1 month')::date;

      IF NEW.start_date < target_start OR NEW.end_date >= target_end THEN
        RAISE EXCEPTION 'Site visit applications must be for %', to_char(target_start, 'FMMonth YYYY');
      END IF;
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS enforce_site_visit_application_window_trigger
  ON public.site_visit_requests;

CREATE TRIGGER enforce_site_visit_application_window_trigger
BEFORE INSERT OR UPDATE OF status, start_date, end_date
ON public.site_visit_requests
FOR EACH ROW
EXECUTE FUNCTION public.enforce_site_visit_application_window();

GRANT EXECUTE ON FUNCTION public.site_visit_applications_are_open() TO authenticated;
REVOKE EXECUTE ON FUNCTION public.enforce_site_visit_application_window() FROM PUBLIC, anon, authenticated;

NOTIFY pgrst, 'reload schema';
