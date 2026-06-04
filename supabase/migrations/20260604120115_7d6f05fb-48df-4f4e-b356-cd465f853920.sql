ALTER TABLE public.site_visit_requests ADD COLUMN IF NOT EXISTS travel_date DATE;
UPDATE public.site_visit_requests SET travel_date = start_date WHERE travel_date IS NULL;
ALTER TABLE public.site_visit_requests ALTER COLUMN travel_date SET NOT NULL;