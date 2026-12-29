#!/usr/bin/env bash
# Remove this project's containers, network and volumes. Images and
# generated credentials are kept.
set -euo pipefail
source "$(dirname "${BASH_SOURCE[0]}")/common.sh"
require_docker
stack --profile mocks --profile tools --profile verdicts down --volumes --remove-orphans
