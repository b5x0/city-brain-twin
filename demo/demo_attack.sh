#!/usr/bin/env bash
# Run a scenario against the running demo. Exits non-zero if any check fails.
#   t6  fake flood on one sensor: the mock Guardian isolates it, the mock Brain refuses to act
#   t2  real traffic accident: the mock Brain dispatches
set -euo pipefail
source "$(dirname "${BASH_SOURCE[0]}")/common.sh"

case "${1:-t6}" in
  t6) scenario=t6_fake_port_flood ;;
  t2) scenario=t2_traffic_accident ;;
  *) echo "Usage: ./demo/demo_attack.sh [t6|t2]" >&2; exit 2 ;;
esac

require_docker
running twin_layer || die "The demo is not running. Start it with ./demo/demo_up.sh"
stack run --rm --no-deps -T scenario "/app/scenarios/$scenario.py" --partners --log-dir /tmp/logs \
  --twin-host http://twin_layer:8100 --mcp-url http://twin_layer:8000 --kafka-bootstrap "$MOCK_KAFKA_BOOTSTRAP"
