#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
export TVUJDOKLAD_PUBLIC_URL="${TVUJDOKLAD_PUBLIC_URL:-http://localhost:5178}"
export TVUJDOKLAD_COOKIE_SECURE=false
exec node server/main.ts
