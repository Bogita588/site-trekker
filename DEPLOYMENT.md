# Vercel Deployment

This TanStack Start app is configured for Vercel with Nitro.

For the self-hosted Supabase setup, see [SELF_HOSTED_SUPABASE.md](./SELF_HOSTED_SUPABASE.md).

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
- `VITE_APP_BASE_URL`

`SUPABASE_SERVICE_ROLE_KEY` is required for the admin Users page. The app uses it only in server functions for listing, inviting, editing, and deleting users. Never expose it with a `VITE_` prefix.

Set both `APP_BASE_URL` and `VITE_APP_BASE_URL` to `https://site-trekker.vercel.app`.

`APP_BASE_URL` is used by server-side admin invites. `VITE_APP_BASE_URL` is used by the browser registration flow. If either value is missing, the app falls back to `https://site-trekker.vercel.app` for invite and signup verification redirects.

If you add or change environment variables after a deployment, redeploy the app. Make sure the variable is added to the same environment that serves the URL you are testing: Production for the live production URL, Preview for preview deployments.

## Supabase Auth URLs and SMTP

For self-hosted Supabase, Auth settings are configured in the Supabase Docker `.env`, not in a hosted Supabase dashboard. Use:

- `SITE_URL=https://site-trekker.vercel.app`
- `ADDITIONAL_REDIRECT_URLS=https://site-trekker.vercel.app/dashboard,https://site-trekker.vercel.app/login,https://site-trekker.vercel.app/register`
- `SMTP_ADMIN_EMAIL=pleng@pleng.net`
- `SMTP_SENDER_NAME=Pleng Limited`

See `infra/self-hosted-supabase/site-trekker.supabase.env.example`.

For hosted Supabase projects, configure the equivalent values in Supabase Dashboard -> Authentication:

- Set Site URL to your Vercel app URL.
- Add your Vercel callback paths to Redirect URLs, including `https://site-trekker.vercel.app/dashboard`.
- Remove old Lovable URLs from the allow list if this app should no longer route users there.

For hosted Supabase SMTP Settings, enable custom SMTP and use `pleng@pleng.net` as the sender address. The app controls the invite and verification redirect targets, but Supabase controls the sender address and email template branding.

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
