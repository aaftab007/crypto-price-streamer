#!/usr/bin/env bash
set -euo pipefail

echo "[RUN] Crypto Price Streamer - Orchestrating services"

echo "[RUN] Killing old servers on 8080/3000 if any"
if lsof -i :8080 -sTCP:LISTEN -t >/dev/null 2>&1; then
  kill -9 $(lsof -i :8080 -sTCP:LISTEN -t) || true
fi
if lsof -i :3000 -sTCP:LISTEN -t >/dev/null 2>&1; then
  kill -9 $(lsof -i :3000 -sTCP:LISTEN -t) || true
fi

echo "[RUN] Installing workspace deps"
pnpm install --recursive

echo "[RUN] Generating protobuf stubs"
pnpm -w run gen

echo "[RUN] Installing Playwright Chromium for backend (with deps)"
pnpm --filter @crypto-streamer/backend exec playwright install --with-deps chromium

export NEXT_PUBLIC_API_BASE_URL=${NEXT_PUBLIC_API_BASE_URL:-http://localhost:8080}
echo "[RUN] NEXT_PUBLIC_API_BASE_URL=${NEXT_PUBLIC_API_BASE_URL}"

echo "[RUN] Starting backend on 8080"
pnpm --filter @crypto-streamer/backend exec tsx src/index.ts &
BACKEND_PID=$!

echo "[RUN] Starting frontend (Next.js) on 3000"
pnpm --filter @crypto-streamer/frontend dev &
FRONTEND_PID=$!

echo "[RUN] Backend PID=$BACKEND_PID, Frontend PID=$FRONTEND_PID"
echo "[RUN] URLs:"
echo "  - API:    http://localhost:8080/health"
echo "  - Front:  http://localhost:3000"

wait $BACKEND_PID $FRONTEND_PID