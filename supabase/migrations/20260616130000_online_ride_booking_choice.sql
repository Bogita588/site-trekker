ALTER TABLE public.site_visit_requests
DROP CONSTRAINT IF EXISTS site_visit_requests_vehicle_choice_check;

ALTER TABLE public.site_visit_requests
ADD CONSTRAINT site_visit_requests_vehicle_choice_check
CHECK (vehicle_choice IN ('company', 'hire', 'online'));

UPDATE public.site_visit_requests
SET vehicle_choice = 'online',
    vehicle_id = NULL,
    vehicle_name = 'Online ride booking',
    hire_vehicle_cost = 0,
    fuel_litres = 0,
    fuel_cost = 0
WHERE lower(trim(vehicle_name)) IN (
  'online ride booking',
  'online car booking',
  'uber',
  'bolt',
  'uber/bolt'
);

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

  IF NEW.vehicle_choice = 'online' THEN
    NEW.vehicle_id := NULL;
    NEW.vehicle_name := 'Online ride booking';
    NEW.hire_vehicle_cost := 0;
    NEW.fuel_litres := 0;
    NEW.fuel_cost := 0;
    RETURN NEW;
  END IF;

  IF NEW.vehicle_choice = 'hire' THEN
    NEW.vehicle_id := NULL;
    NEW.vehicle_name := 'Car hire';

    IF NEW.hire_vehicle_cost <= 0 THEN
      RAISE EXCEPTION 'Car hire price is required';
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
      AND (NEW.id IS NULL OR r.id <> NEW.id)
  ) THEN
    RAISE EXCEPTION 'Vehicle is already taken for selected dates';
  END IF;

  RETURN NEW;
END;
$$;

NOTIFY pgrst, 'reload schema';
