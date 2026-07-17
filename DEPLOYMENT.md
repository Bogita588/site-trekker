# Vercel Deployment

This TanStack Start app is configured for Vercel with Nitro.

For the self-hosted Supabase setup, see [SELF_HOSTED_SUPABASE.md](./SELF_HOSTED_SUPABASE.md).

## Vercel Settings

- Install command: `npm install`
- Build command: `npm run build`
- Development command: `npm run dev`
- Node version: `22.x`

Local development is Docker-backed and should use local Supabase, not the production database. See [LOCAL_DEV.md](./LOCAL_DEV.md).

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
- `WHATSAPP_ACCESS_TOKEN`
- `WHATSAPP_PHONE_NUMBER_ID`
- `WHATSAPP_GRAPH_API_VERSION`
- `WHATSAPP_SITE_VISIT_TEMPLATE_NAME`
- `WHATSAPP_TEMPLATE_LANGUAGE`

`SUPABASE_SERVICE_ROLE_KEY` is required for the admin Users page. The app uses it only in server functions for listing, inviting, editing, and deleting users. Never expose it with a `VITE_` prefix.

Set both `APP_BASE_URL` and `VITE_APP_BASE_URL` to `https://site-visit.pleng.net`.

`APP_BASE_URL` is used by server-side admin invites. `VITE_APP_BASE_URL` is used by the browser registration flow. If either value is missing, the app falls back to `https://site-visit.pleng.net` for invite and signup verification redirects.

If you add or change environment variables after a deployment, redeploy the app. Make sure the variable is added to the same environment that serves the URL you are testing: Production for the live production URL, Preview for preview deployments.

## WhatsApp Publication Notifications

The `Publish to admins` action sends an approved WhatsApp Business Cloud API template to every admin with a WhatsApp number configured on the Users page.

Create and approve a template named `site_visit_request_published` with language `en_US` and these four body parameters in order:

```text
New site visit request from {{1}}.
Travel dates: {{2}} to {{3}}.
Review: {{4}}
```

Set `WHATSAPP_GRAPH_API_VERSION` to a currently supported Meta Graph API version in `vXX.X` format. The access token must have the `whatsapp_business_messaging` permission. All WhatsApp variables are server-only and must never use a `VITE_` prefix.

## Supabase Auth URLs and SMTP

For self-hosted Supabase, Auth settings are configured in the Supabase Docker `.env`, not in a hosted Supabase dashboard. Use:

- `SITE_URL=https://site-visit.pleng.net`
- `ADDITIONAL_REDIRECT_URLS=https://site-visit.pleng.net/dashboard,https://site-visit.pleng.net/login,https://site-visit.pleng.net/register,https://site-visit.pleng.net/set-password`
- `SMTP_ADMIN_EMAIL=pleng@pleng.net`
- `SMTP_SENDER_NAME=Pleng Limited`

See `infra/self-hosted-supabase/site-trekker.supabase.env.example`.

For hosted Supabase projects, configure the equivalent values in Supabase Dashboard -> Authentication:

- Set Site URL to your production app URL: `https://site-visit.pleng.net`.
- Add your production callback paths to Redirect URLs, including `https://site-visit.pleng.net/dashboard` and `https://site-visit.pleng.net/set-password`.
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
