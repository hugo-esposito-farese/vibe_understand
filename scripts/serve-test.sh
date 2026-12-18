#!/usr/bin/env bash
# Lance un serveur fixture neuf sur un port donné (données jetables).
PORT=${1:-8790}; DATA=${2:-$(mktemp -d)/db.json}
pkill -f "PORT=$PORT" 2>/dev/null
APP_MODE=fixture DATA_FILE="$DATA" PORT=$PORT exec npx tsx src/server/index.ts
