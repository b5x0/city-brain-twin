# Shared by the demo scripts (sourced). All stack state lives in one Compose project.
cd "$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

PROJECT=${CITYTWIN_PROJECT:-citytwin}
ENV_FILE=.env.demo

# The generated env file is the only source of credentials: ignore values left in the shell.
unset RED_TEAM_TOKEN MCP_AUTH_TOKENS MCP_BRAIN_TOKEN MCP_GUARDIAN_TOKEN MCP_SCENARIO_TOKEN \
  TRIPLET_NETWORK TRIPLET_NETWORK_EXTERNAL
export SIM_SPEED=20
export MOCK_KAFKA_BOOTSTRAP=kafka:19094
DEMO_UID=$(id -u)
DEMO_GID=$(id -g)

die() { echo "Error: $*" >&2; exit 1; }

require_docker() {
  command -v docker >/dev/null || die "Docker is not installed."
  local v
  v=$(docker compose version --short 2>/dev/null) || die "Docker Compose v2 is required."
  v=${v#v}
  # !override in the secure overlay needs Compose 2.24.4 or newer.
  [[ "$(printf '%s\n2.24.4\n' "$v" | sort -t. -k1,1n -k2,2n -k3,3n | head -1)" == 2.24.4 ]] ||
    die "Docker Compose 2.24.4 or newer is required (found $v)."
  docker info >/dev/null 2>&1 || die "The Docker daemon is not running."
}

stack() {
  local env_file=$ENV_FILE
  [[ -f "$env_file" ]] || env_file=/dev/null
  docker compose -p "$PROJECT" --env-file "$env_file" -f docker-compose.yml \
    -f docker-compose.secure.yml "$@"
}

running() { [[ -n "$(stack ps -q --status running "$1" 2>/dev/null)" ]]; }
