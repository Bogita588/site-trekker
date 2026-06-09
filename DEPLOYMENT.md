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
- `SUPABASE_SERVICE_ROLE_KEY`
- `APP_BASE_URL`

`SUPABASE_SERVICE_ROLE_KEY` is required for the admin Users page. The app uses it only in server functions for listing, inviting, editing, and deleting users. Never expose it with a `VITE_` prefix.

`APP_BASE_URL` is required for admin invites. Set it to the public Vercel app URL, for example `https://your-app.vercel.app`. Supabase invite emails use this value as their redirect target.

If you add or change environment variables after a deployment, redeploy the app. Make sure the variable is added to the same environment that serves the URL you are testing: Production for the live production URL, Preview for preview deployments.

## Supabase Auth URLs

In Supabase Dashboard -> Authentication -> URL Configuration:

- Set Site URL to your Vercel app URL.
- Add your Vercel callback paths to Redirect URLs, including `https://your-app.vercel.app/dashboard`.
- Remove old Lovable URLs from the allow list if this app should no longer route users there.

If invite emails still show Lovable branding, update Supabase Authentication email templates or SMTP settings in the Supabase dashboard. The app controls the redirect target, but Supabase controls the sender/template branding.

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
