#!/usr/bin/env bash
# Start the demo: secured Kafka, the Twin, its console, and the mock Guardian and Brain.
set -euo pipefail
source "$(dirname "${BASH_SOURCE[0]}")/common.sh"

usage="Usage: ./demo/demo_up.sh [--no-build]"
build=1
for arg in "$@"; do
  case "$arg" in
    --no-build) build=0 ;;
    -h|--help) echo "$usage"; exit 0 ;;
    *) echo "$usage" >&2; exit 2 ;;
  esac
done

require_docker

# --- Credentials: created on the first run, never overwritten, git-ignored, mode 600 ---
umask 077
touch "$ENV_FILE"
chmod 600 "$ENV_FILE"
random_token() { od -An -N24 -tx1 /dev/urandom | tr -d ' \n'; }
value_of() { sed -n "s/^$1=//p" "$ENV_FILE" | head -1; }
add() { grep -q "^$1=" "$ENV_FILE" || printf '%s=%s\n' "$1" "$2" >>"$ENV_FILE"; }
for name in RED_TEAM_TOKEN MCP_BRAIN_TOKEN MCP_GUARDIAN_TOKEN MCP_SCENARIO_TOKEN; do
  add "$name" "$(random_token)"
done
add MCP_AUTH_TOKENS "brain:$(value_of MCP_BRAIN_TOKEN),guardian:$(value_of MCP_GUARDIAN_TOKEN),scenario:$(value_of MCP_SCENARIO_TOKEN)"

kafka_files=(infra/kafka/secrets/{admin,twin,guardian,brain}.password infra/kafka/certs/{ca.crt,broker.pem})
for file in "${kafka_files[@]}"; do
  [[ -s "$file" ]] && continue
  echo "Generating Kafka passwords and certificates."
  if command -v openssl >/dev/null; then
    HOST_IP=127.0.0.1 bash infra/kafka/scripts/gen-secrets.sh
  else
    docker run --rm --user "$DEMO_UID:$DEMO_GID" -e HOST_IP=127.0.0.1 \
      -v "$PWD/infra/kafka:/kafka" python:3.12.16-slim-bookworm bash /kafka/scripts/gen-secrets.sh
  fi
  break
done
umask 022

# --- Build and start ---
if ((build)); then
  stack build twin_layer
fi

fresh=1
running twin_layer && fresh=0

trap 'echo "Startup failed. Logs: ./demo/demo_logs.sh   Clean up: ./demo/demo_down.sh" >&2' ERR
echo "Starting the stack (the first Kafka start can take a minute)."
stack --profile mocks up -d --no-build --wait --wait-timeout 240

if ((fresh)); then
  echo "Waiting for live data, and checking that normal traffic raises no alarm."
  stack run --rm --no-deps -T scenario /app/demo/ready.py
fi

url() { # service container-port path
  local address
  address=$(stack port "$1" "$2")
  echo "http://$address$3"
}
cat <<URLS

Ready at ${SIM_SPEED}x simulation speed.
  Console        $(url dashboard 8501 /)
  Guided tour    $(url dashboard 8501 '/?tour=1')
  MCP commands   $(url twin_layer 8000 /mcp)

Next: ./demo/demo_attack.sh t6   (fake flood)    ./demo/demo_attack.sh t2   (real accident)
Stop: ./demo/demo_down.sh
URLS
