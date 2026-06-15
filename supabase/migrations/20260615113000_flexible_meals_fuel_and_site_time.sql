ALTER TABLE public.settings
  ADD COLUMN IF NOT EXISTS petrol_rate NUMERIC,
  ADD COLUMN IF NOT EXISTS diesel_rate NUMERIC;

UPDATE public.settings
SET petrol_rate = COALESCE(petrol_rate, fuel_rate, 233),
    diesel_rate = COALESCE(diesel_rate, fuel_rate, 233);

ALTER TABLE public.settings
  ALTER COLUMN petrol_rate SET DEFAULT 233,
  ALTER COLUMN petrol_rate SET NOT NULL,
  ALTER COLUMN diesel_rate SET DEFAULT 233,
  ALTER COLUMN diesel_rate SET NOT NULL;

ALTER TABLE public.site_visit_requests
  ADD COLUMN IF NOT EXISTS fuel_type TEXT,
  ADD COLUMN IF NOT EXISTS breakfast_servings NUMERIC,
  ADD COLUMN IF NOT EXISTS lunch_servings NUMERIC;

UPDATE public.site_visit_requests
SET fuel_type = CASE
      WHEN LOWER(COALESCE(fuel_type, '')) = 'petrol' THEN 'petrol'
      ELSE 'diesel'
    END,
    breakfast_servings = COALESCE(breakfast_servings, 0),
    lunch_servings = COALESCE(lunch_servings, 0);

UPDATE public.site_visit_requests
SET breakfast_servings = CASE
      WHEN breakfast_rate > 0 THEN breakfast_cost / breakfast_rate
      ELSE 0
    END
WHERE breakfast_servings = 0
  AND breakfast_cost > 0;

UPDATE public.site_visit_requests
SET lunch_servings = CASE
      WHEN lunch_rate > 0 THEN lunch_cost / lunch_rate
      ELSE 0
    END
WHERE lunch_servings = 0
  AND lunch_cost > 0;

ALTER TABLE public.site_visit_requests
  ALTER COLUMN fuel_type SET DEFAULT 'diesel',
  ALTER COLUMN fuel_type SET NOT NULL,
  ALTER COLUMN breakfast_servings SET DEFAULT 0,
  ALTER COLUMN breakfast_servings SET NOT NULL,
  ALTER COLUMN lunch_servings SET DEFAULT 0,
  ALTER COLUMN lunch_servings SET NOT NULL;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'site_visit_requests_fuel_type_check'
      AND conrelid = 'public.site_visit_requests'::regclass
  ) THEN
    ALTER TABLE public.site_visit_requests
      ADD CONSTRAINT site_visit_requests_fuel_type_check
      CHECK (fuel_type IN ('diesel', 'petrol'));
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'site_visit_requests_breakfast_servings_check'
      AND conrelid = 'public.site_visit_requests'::regclass
  ) THEN
    ALTER TABLE public.site_visit_requests
      ADD CONSTRAINT site_visit_requests_breakfast_servings_check
      CHECK (breakfast_servings >= 0);
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'site_visit_requests_lunch_servings_check'
      AND conrelid = 'public.site_visit_requests'::regclass
  ) THEN
    ALTER TABLE public.site_visit_requests
      ADD CONSTRAINT site_visit_requests_lunch_servings_check
      CHECK (lunch_servings >= 0);
  END IF;
END $$;

ALTER TABLE public.site_visit_projects
  ADD COLUMN IF NOT EXISTS estimated_time_hours NUMERIC;

UPDATE public.site_visit_projects
SET estimated_time_hours = COALESCE(estimated_time_hours, 0);

ALTER TABLE public.site_visit_projects
  ALTER COLUMN estimated_time_hours SET DEFAULT 0,
  ALTER COLUMN estimated_time_hours SET NOT NULL;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'site_visit_projects_estimated_time_hours_check'
      AND conrelid = 'public.site_visit_projects'::regclass
  ) THEN
    ALTER TABLE public.site_visit_projects
      ADD CONSTRAINT site_visit_projects_estimated_time_hours_check
      CHECK (estimated_time_hours >= 0);
  END IF;
END $$;

NOTIFY pgrst, 'reload schema';
