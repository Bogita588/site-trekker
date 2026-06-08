ALTER TABLE public.site_visit_requests
ADD COLUMN IF NOT EXISTS published_at TIMESTAMPTZ;

UPDATE public.site_visit_requests
SET published_at = COALESCE(published_at, created_at)
WHERE published_at IS NULL
  AND status IN ('pending', 'approved', 'rejected');

NOTIFY pgrst, 'reload schema';
