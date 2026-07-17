# Local Docker Development

Use the local Supabase Docker stack for development. Do not point `npm run dev` at the production Supabase project.

## Prerequisites

- Docker Desktop is running.
- Docker Desktop WSL integration is enabled for the distro that runs this repo.
- Dependencies are installed with `npm install`. The Supabase CLI is included as a dev dependency.

This repo already has Supabase local ports configured in `supabase/config.toml`:

- Project id: `lstyhsbecomeotekaawg`
- API: `http://127.0.0.1:55421`
- Database: `127.0.0.1:55432`
- Studio: `http://127.0.0.1:55423`
- Inbucket email: `http://127.0.0.1:55424`

## Start The App

```bash
npm run dev
```

That command:

1. Starts Supabase locally with Docker.
2. Writes `.env.development.local` from `supabase status -o env`, or from the running Docker stack if stale local CLI metadata points at the wrong container.
3. Starts the app at `http://localhost:8080`.

Vite loads `.env.development.local` after `.env.local`, so local Docker values override any old hosted Supabase values during development.

## Useful Commands

```bash
npm run db:start
npm run db:status
npm run db:env
npm run db:push
npm run db:reset
npm run db:stop
```

Use `npm run db:push` to apply pending repo migrations to the existing Docker database without dropping data. Use `npm run db:reset` only when you want a clean local database.

## Safety Guard

In development, the Supabase browser client refuses non-local Supabase URLs by default. To intentionally test against a hosted Supabase project, set:

```dotenv
VITE_ALLOW_REMOTE_SUPABASE_IN_DEV=true
```

Do not commit that setting.

## Troubleshooting

If `npm run dev` or `npm run db:start` says it cannot connect to `unix:///var/run/docker.sock`, open Docker Desktop settings and enable WSL integration for the distro running this repo. Then restart the terminal and run `npm run dev` again.
