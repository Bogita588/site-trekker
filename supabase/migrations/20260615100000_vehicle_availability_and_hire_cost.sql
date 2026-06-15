CREATE TABLE IF NOT EXISTS public.vehicles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT true,
  display_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT vehicles_name_not_blank CHECK (length(trim(name)) > 0),
  CONSTRAINT vehicles_name_unique UNIQUE (name)
);

ALTER TABLE public.site_visit_requests
  ADD COLUMN IF NOT EXISTS vehicle_id UUID REFERENCES public.vehicles(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS vehicle_choice TEXT NOT NULL DEFAULT 'company',
  ADD COLUMN IF NOT EXISTS hire_vehicle_cost NUMERIC NOT NULL DEFAULT 0;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'site_visit_requests_vehicle_choice_check'
      AND conrelid = 'public.site_visit_requests'::regclass
  ) THEN
    ALTER TABLE public.site_visit_requests
      ADD CONSTRAINT site_visit_requests_vehicle_choice_check
      CHECK (vehicle_choice IN ('company', 'hire'));
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'site_visit_requests_hire_vehicle_cost_check'
      AND conrelid = 'public.site_visit_requests'::regclass
  ) THEN
    ALTER TABLE public.site_visit_requests
      ADD CONSTRAINT site_visit_requests_hire_vehicle_cost_check
      CHECK (hire_vehicle_cost >= 0);
  END IF;
END $$;

INSERT INTO public.vehicles (name, display_order)
SELECT DISTINCT trim(vehicle_name), 0
FROM public.site_visit_requests
WHERE trim(COALESCE(vehicle_name, '')) <> ''
  AND lower(trim(vehicle_name)) <> 'hire vehicle'
ON CONFLICT (name) DO NOTHING;

UPDATE public.site_visit_requests r
SET vehicle_id = v.id,
    vehicle_choice = 'company',
    hire_vehicle_cost = 0
FROM public.vehicles v
WHERE r.vehicle_id IS NULL
  AND lower(trim(r.vehicle_name)) = lower(trim(v.name))
  AND lower(trim(r.vehicle_name)) <> 'hire vehicle';

UPDATE public.site_visit_requests
SET vehicle_choice = 'hire',
    vehicle_id = NULL,
    vehicle_name = 'Hire vehicle'
WHERE lower(trim(vehicle_name)) = 'hire vehicle';

CREATE OR REPLACE FUNCTION public.vehicle_availability(
  _start_date DATE,
  _end_date DATE,
  _exclude_request_id UUID DEFAULT NULL
)
RETURNS TABLE (
  vehicle_id UUID,
  vehicle_name TEXT,
  is_taken BOOLEAN
)
LANGUAGE SQL
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    v.id AS vehicle_id,
    v.name AS vehicle_name,
    EXISTS (
      SELECT 1
      FROM public.site_visit_requests r
      WHERE r.vehicle_choice = 'company'
        AND r.vehicle_id = v.id
        AND r.status IN ('pending', 'approved')
        AND r.start_date <= _end_date
        AND r.end_date >= _start_date
        AND (_exclude_request_id IS NULL OR r.id <> _exclude_request_id)
    ) AS is_taken
  FROM public.vehicles v
  WHERE v.is_active = true
  ORDER BY v.display_order, v.name;
$$;

CREATE OR REPLACE FUNCTION public.sync_and_validate_site_visit_vehicle()
RETURNS TRIGGER
LANGUAGE PLPGSQL
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  selected_vehicle_id UUID;
  selected_vehicle_name TEXT;
BEGIN
  NEW.vehicle_choice := COALESCE(NEW.vehicle_choice, 'company');
  NEW.hire_vehicle_cost := COALESCE(NEW.hire_vehicle_cost, 0);

  IF NEW.vehicle_choice = 'hire' THEN
    NEW.vehicle_id := NULL;
    IF trim(COALESCE(NEW.vehicle_name, '')) = '' THEN
      NEW.vehicle_name := 'Hire vehicle';
    END IF;
    IF NEW.hire_vehicle_cost < 0 THEN
      RAISE EXCEPTION 'Hire vehicle cost cannot be negative';
    END IF;
    RETURN NEW;
  END IF;

  IF NEW.vehicle_id IS NULL AND trim(COALESCE(NEW.vehicle_name, '')) <> '' THEN
    SELECT v.id, v.name
    INTO selected_vehicle_id, selected_vehicle_name
    FROM public.vehicles v
    WHERE v.is_active = true
      AND lower(v.name) = lower(trim(NEW.vehicle_name))
    LIMIT 1;
    NEW.vehicle_id := selected_vehicle_id;
  ELSE
    SELECT v.name
    INTO selected_vehicle_name
    FROM public.vehicles v
    WHERE v.id = NEW.vehicle_id
      AND v.is_active = true;
  END IF;

  IF NEW.vehicle_id IS NULL OR selected_vehicle_name IS NULL THEN
    RAISE EXCEPTION 'Select an available company vehicle';
  END IF;

  NEW.vehicle_name := selected_vehicle_name;
  NEW.hire_vehicle_cost := 0;

  IF NEW.status IN ('pending', 'approved') AND EXISTS (
    SELECT 1
    FROM public.site_visit_requests r
    WHERE r.vehicle_choice = 'company'
      AND r.vehicle_id = NEW.vehicle_id
      AND r.status IN ('pending', 'approved')
      AND r.start_date <= NEW.end_date
      AND r.end_date >= NEW.start_date
      AND r.id <> NEW.id
  ) THEN
    RAISE EXCEPTION 'Vehicle is already taken for selected dates';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS sync_and_validate_site_visit_vehicle_trigger
  ON public.site_visit_requests;

CREATE TRIGGER sync_and_validate_site_visit_vehicle_trigger
BEFORE INSERT OR UPDATE OF vehicle_id, vehicle_name, vehicle_choice, hire_vehicle_cost, start_date, end_date, status
ON public.site_visit_requests
FOR EACH ROW
EXECUTE FUNCTION public.sync_and_validate_site_visit_vehicle();

ALTER TABLE public.vehicles ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.vehicles TO authenticated;
GRANT ALL ON public.vehicles TO service_role;
GRANT EXECUTE ON FUNCTION public.vehicle_availability(date, date, uuid) TO authenticated;

DROP POLICY IF EXISTS "Vehicles viewable by authenticated" ON public.vehicles;
CREATE POLICY "Vehicles viewable by authenticated"
ON public.vehicles
FOR SELECT
TO authenticated
USING (true);

DROP POLICY IF EXISTS "Admins manage vehicles" ON public.vehicles;
CREATE POLICY "Admins manage vehicles"
ON public.vehicles
FOR ALL
TO authenticated
USING (public.is_admin(auth.uid()))
WITH CHECK (public.is_admin(auth.uid()));

NOTIFY pgrst, 'reload schema';
