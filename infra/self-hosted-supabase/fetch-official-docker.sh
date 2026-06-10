#!/usr/bin/env bash
set -euo pipefail

TARGET_DIR="${1:-./self-hosted-supabase}"
SUPABASE_REPO_DIR="$(mktemp -d)"
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
SUPABASE_ENV_TEMPLATE="$SCRIPT_DIR/site-trekker.supabase.env.example"

cleanup() {
  rm -rf "$SUPABASE_REPO_DIR"
}
trap cleanup EXIT

if [ -e "$TARGET_DIR" ] && [ "$(find "$TARGET_DIR" -mindepth 1 -maxdepth 1 2>/dev/null | wc -l)" -gt 0 ]; then
  echo "Target directory is not empty: $TARGET_DIR" >&2
  echo "Choose an empty directory so existing Supabase secrets are not overwritten." >&2
  exit 1
fi

git clone --depth 1 --filter=blob:none --sparse https://github.com/supabase/supabase "$SUPABASE_REPO_DIR"
git -C "$SUPABASE_REPO_DIR" sparse-checkout set docker

mkdir -p "$TARGET_DIR"
cp -R "$SUPABASE_REPO_DIR/docker/." "$TARGET_DIR"

if [ ! -f "$TARGET_DIR/.env" ]; then
  cp "$TARGET_DIR/.env.example" "$TARGET_DIR/.env"
fi

cat <<EOF
Official Supabase Docker files copied to:
  $TARGET_DIR

Next:
  cd "$TARGET_DIR"
  sh utils/generate-keys.sh
  sh utils/add-new-auth-keys.sh

Then edit "$TARGET_DIR/.env" using:
  $SUPABASE_ENV_TEMPLATE
EOF
