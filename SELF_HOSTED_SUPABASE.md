# Self-Hosted Supabase for Site Trekker

This repo can move from the Lovable-managed Supabase project to a self-hosted Supabase stack. The app already uses Supabase Auth, PostgREST table calls, and RPC functions, so the migration is mainly infrastructure and data movement rather than a full application rewrite.

Use the official Supabase Docker stack as the base. Do not hand-maintain a copied `docker-compose.yml` in this repo unless we intentionally pin and own that fork.

Official references:

- https://supabase.com/docs/guides/self-hosting/docker
- https://supabase.com/docs/guides/self-hosting/auth/config
- https://supabase.com/docs/guides/auth/auth-smtp

## Target Architecture

- Site Trekker app remains deployed at `https://site-visit.pleng.net`.
- Self-hosted Supabase runs on your own VPS/server.
- Recommended Supabase public URL: `https://supabase.pleng.net`.
- Supabase Auth sends invite and verification emails through SMTP as `pleng@pleng.net`.
- Site Trekker points its `SUPABASE_*` and `VITE_SUPABASE_*` variables at the self-hosted Supabase URL and keys.

## Server Requirements

Minimum useful production server:

- Ubuntu 22.04 or 24.04 LTS
- Docker Engine and Docker Compose plugin
- 4 GB RAM minimum, 8 GB recommended
- 2 CPU cores minimum, 4 recommended
- 40 GB SSD minimum, 80 GB recommended
- DNS record for the Supabase host, for example `supabase.pleng.net`
- HTTPS reverse proxy using the official Supabase Caddy or Nginx override

## Files Added Here

- `infra/self-hosted-supabase/fetch-official-docker.sh`
  Fetches the official Supabase Docker files into a local target folder.

- `infra/self-hosted-supabase/site-trekker.supabase.env.example`
  Values to copy into the self-hosted Supabase Docker `.env`.

- `infra/self-hosted-supabase/site-trekker.app.env.example`
  Values to copy into the Site Trekker app deployment after the self-hosted stack has generated keys.

- `infra/self-hosted-supabase/apply-migrations.sh`
  Applies this repo's SQL migrations to a fresh self-hosted Supabase database.

## Setup Steps

Run these on the server that will host Supabase.

1. Fetch the official Supabase Docker stack:

```bash
bash infra/self-hosted-supabase/fetch-official-docker.sh /opt/site-trekker-supabase
```

2. Enter the Supabase project folder:

```bash
cd /opt/site-trekker-supabase
```

3. Generate secure Supabase secrets and API keys:

```bash
sh utils/generate-keys.sh
sh utils/add-new-auth-keys.sh
```

4. Edit `/opt/site-trekker-supabase/.env`.

Copy the relevant values from:

```text
infra/self-hosted-supabase/site-trekker.supabase.env.example
```

Use real SMTP values from the provider for `pleng@pleng.net`.

Key Auth/email values:

```dotenv
SITE_URL=https://site-visit.pleng.net
ADDITIONAL_REDIRECT_URLS=https://site-visit.pleng.net/dashboard,https://site-visit.pleng.net/login,https://site-visit.pleng.net/register,https://site-visit.pleng.net/set-password
ENABLE_EMAIL_SIGNUP=true
ENABLE_EMAIL_AUTOCONFIRM=false
SMTP_ADMIN_EMAIL=pleng@pleng.net
SMTP_SENDER_NAME=Pleng Limited
```

5. Start Supabase with HTTPS proxy.

For Caddy:

```bash
docker compose -f docker-compose.yml -f docker-compose.caddy.yml up -d
```

For Nginx:

```bash
docker compose -f docker-compose.yml -f docker-compose.nginx.yml up -d
```

6. Confirm Supabase is reachable:

```bash
curl -I https://supabase.pleng.net/rest/v1/
```

7. Apply Site Trekker migrations to a fresh database.

From this app repo, set `DATABASE_URL` to the self-hosted Postgres/Supavisor session connection and run:

```bash
DATABASE_URL='postgres://postgres.<POOLER_TENANT_ID>:<POSTGRES_PASSWORD>@supabase.pleng.net:5432/postgres' \
  bash infra/self-hosted-supabase/apply-migrations.sh
```

Use the real `POOLER_TENANT_ID` and `POSTGRES_PASSWORD` from the self-hosted Supabase `.env`.

8. Update the Site Trekker app environment.

In Vercel or whichever host runs the Site Trekker frontend/server, use values from:

```text
infra/self-hosted-supabase/site-trekker.app.env.example
```

Set the Supabase URL to:

```dotenv
SUPABASE_URL=https://supabase.pleng.net
VITE_SUPABASE_URL=https://supabase.pleng.net
```

Copy the public publishable key and secret service key from the self-hosted Supabase `.env`.

## Data Migration

There are two separate migration tracks:

1. Database data:
   Export tables from the Lovable-managed project if Lovable allows database export, then import them into self-hosted Postgres.

2. Auth users:
   Exporting Supabase Auth users from Lovable may not be available. If we cannot export `auth.users`, the practical fallback is to recreate users by admin invite from the new self-hosted Supabase instance.

Do not cut production over until at least one admin can sign in on the self-hosted stack and the Users page can invite a test user successfully from `pleng@pleng.net`.

## Cutover Checklist

- DNS for `supabase.pleng.net` points to the Supabase server.
- HTTPS is working for `https://supabase.pleng.net`.
- Supabase Studio is protected with a strong dashboard password.
- SMTP sends from `pleng@pleng.net`.
- `SITE_URL` is `https://site-visit.pleng.net`.
- `ADDITIONAL_REDIRECT_URLS` includes `https://site-visit.pleng.net/dashboard` and `https://site-visit.pleng.net/set-password`.
- Site Trekker app env vars point to self-hosted Supabase.
- Migrations have been applied on the self-hosted database.
- At least one admin user exists.
- Admin invite sends email successfully.
- New user registration verification sends email successfully.

## Important Security Notes

- Never commit the generated self-hosted Supabase `.env`.
- Never expose the secret/service key with a `VITE_` prefix.
- Rotate the current Lovable/Supabase keys after cutover if they were ever committed or shared.
- Keep regular Postgres backups before and after cutover.
