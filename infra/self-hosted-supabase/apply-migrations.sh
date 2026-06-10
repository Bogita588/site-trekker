#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
MIGRATIONS_DIR="$ROOT_DIR/supabase/migrations"

if [ -z "${DATABASE_URL:-}" ]; then
  cat >&2 <<'EOF'
DATABASE_URL is required.

Example:
  DATABASE_URL='postgres://postgres.<POOLER_TENANT_ID>:<POSTGRES_PASSWORD>@supabase.pleng.net:5432/postgres' \
    bash infra/self-hosted-supabase/apply-migrations.sh

This script is intended for a fresh self-hosted Supabase database.
EOF
  exit 1
fi

if ! command -v psql >/dev/null 2>&1; then
  echo "psql is required to apply migrations." >&2
  exit 1
fi

for migration in "$MIGRATIONS_DIR"/*.sql; do
  echo "Applying $(basename "$migration")"
  psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f "$migration"
done

echo "Site Trekker migrations applied."
