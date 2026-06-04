# Vercel Deployment

This TanStack Start app is configured for Vercel with Nitro.

## Vercel Settings

- Install command: `npm install`
- Build command: `npm run build`
- Development command: `npm run dev`
- Node version: `22.x`

## Environment Variables

Set these in Vercel Project Settings -> Environment Variables:

- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_PUBLISHABLE_KEY`
- `VITE_SUPABASE_PROJECT_ID`
- `SUPABASE_URL`
- `SUPABASE_PUBLISHABLE_KEY`

Only add `SUPABASE_SERVICE_ROLE_KEY` if you use server functions that import `src/integrations/supabase/client.server.ts`.

## Database Migration

Before deploying, run the Supabase migration that adds `travel_date`:

```sql
ALTER TABLE public.site_visit_requests
ADD COLUMN IF NOT EXISTS travel_date DATE;

UPDATE public.site_visit_requests
SET travel_date = start_date
WHERE travel_date IS NULL;

ALTER TABLE public.site_visit_requests
ALTER COLUMN travel_date SET NOT NULL;
```
