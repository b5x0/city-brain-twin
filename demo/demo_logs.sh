#!/usr/bin/env bash
# Print service logs with every generated credential masked (safe to paste or upload).
set -euo pipefail
source "$(dirname "${BASH_SOURCE[0]}")/common.sh"
require_docker

mask=$(mktemp)
trap 'rm -f "$mask"' EXIT
{
  if [[ -f "$ENV_FILE" ]]; then
    sed -n 's/^[A-Z_]*=//p' "$ENV_FILE" | tr ',' '\n' | sed 's/^[a-z]*://'
  fi
  cat infra/kafka/secrets/*.password 2>/dev/null || true
} | sed -n 's/^\([A-Za-z0-9_-]\{16,\}\)$/s\/\1\/[hidden]\/g/p' >"$mask"

stack --profile mocks ps -a
stack --profile mocks logs --no-color --tail "${1:-200}" | sed -f "$mask"
