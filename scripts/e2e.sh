#!/usr/bin/env bash
# Lance un serveur fixture jetable puis le parcours e2e demandé (web ou mcp).
set -euo pipefail
cd "$(dirname "$0")/.."
KIND=${1:-web}; PORT=${PORT:-8795}; SHOTS=${SHOTS:-}
DATA=$(mktemp -d)/db.json
npx vite build --logLevel warn
if [ "$KIND" = mcp ]; then
  npx esbuild scripts/mcp-host/host.ts --bundle --format=esm --platform=browser --outfile=dist/test-host.js --log-level=warning
  export TEST_GRADER=0
fi
APP_MODE=fixture DATA_FILE="$DATA" PORT=$PORT node --import tsx src/server/index.ts > "$DATA.log" 2>&1 &
SERVER=$!
trap 'kill $SERVER 2>/dev/null' EXIT
for _ in $(seq 1 40); do curl -sf "http://localhost:$PORT/healthz" >/dev/null && break; sleep 0.25; done
node "scripts/e2e-$KIND.mjs" "http://localhost:$PORT" $SHOTS
