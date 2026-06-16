UPDATE public.site_visit_requests
SET vehicle_choice = 'hire',
    vehicle_id = NULL,
    vehicle_name = 'Car hire'
WHERE vehicle_choice = 'hire'
   OR lower(trim(vehicle_name)) IN ('hire vehicle', 'car hire');

DROP FUNCTION IF EXISTS public.vehicle_availability(date, date, uuid);

CREATE FUNCTION public.vehicle_availability(
  _start_date DATE,
  _end_date DATE,
  _exclude_request_id UUID DEFAULT NULL
)
RETURNS TABLE (
  vehicle_id UUID,
  vehicle_name TEXT,
  is_taken BOOLEAN,
  taken_start_date DATE,
  taken_end_date DATE,
  taken_status TEXT
)
LANGUAGE SQL
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    v.id AS vehicle_id,
    v.name AS vehicle_name,
    booking.id IS NOT NULL AS is_taken,
    booking.start_date AS taken_start_date,
    booking.end_date AS taken_end_date,
    booking.status AS taken_status
  FROM public.vehicles v
  LEFT JOIN LATERAL (
    SELECT r.id, r.start_date, r.end_date, r.status
    FROM public.site_visit_requests r
    WHERE r.vehicle_choice = 'company'
      AND r.vehicle_id = v.id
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
  active_vehicle_count INTEGER;
  taken_vehicle_count INTEGER;
BEGIN
  NEW.vehicle_choice := COALESCE(NEW.vehicle_choice, 'company');
  NEW.hire_vehicle_cost := COALESCE(NEW.hire_vehicle_cost, 0);

  IF NEW.vehicle_choice = 'hire' THEN
    NEW.vehicle_id := NULL;
    NEW.vehicle_name := 'Car hire';

    IF NEW.hire_vehicle_cost <= 0 THEN
      RAISE EXCEPTION 'Car hire price is required';
    END IF;

    SELECT count(*)
    INTO active_vehicle_count
    FROM public.vehicles v
    WHERE v.is_active = true;

    IF active_vehicle_count > 0 THEN
      SELECT count(*)
      INTO taken_vehicle_count
      FROM public.vehicles v
      WHERE v.is_active = true
        AND EXISTS (
          SELECT 1
          FROM public.site_visit_requests r
          WHERE r.vehicle_choice = 'company'
            AND r.vehicle_id = v.id
            AND r.status IN ('pending', 'approved')
            AND r.start_date <= NEW.end_date
            AND r.end_date >= NEW.start_date
            AND (NEW.id IS NULL OR r.id <> NEW.id)
        );

      IF taken_vehicle_count < active_vehicle_count THEN
        RAISE EXCEPTION 'Car hire can only be used when all company vehicles are taken';
      END IF;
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

GRANT EXECUTE ON FUNCTION public.vehicle_availability(date, date, uuid) TO authenticated;

NOTIFY pgrst, 'reload schema';
