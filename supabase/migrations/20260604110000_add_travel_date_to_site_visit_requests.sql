ALTER TABLE public.site_visit_requests
ADD COLUMN travel_date DATE;

UPDATE public.site_visit_requests
SET travel_date = start_date
WHERE travel_date IS NULL;

ALTER TABLE public.site_visit_requests
ALTER COLUMN travel_date SET NOT NULL;

NOTIFY pgrst, 'reload schema';
