# Crypto Price Streamer

## Purpose
This project streams real-time cryptocurrency prices from TradingView with a Node.js backend and a Next.js frontend.

## Overview
Streams real-time cryptocurrency prices from `https://tradingview.com` using a Node.js backend and a Next.js frontend. See `demo.gif` for a quick walkthrough.

## Tech Stack
Technologies used:
*   TypeScript
*   Next.js
*   Node.js
    *   `tsx` for TypeScript execution
*   `pnpm` for package management (do not use `npm`)
*   ConnectRPC for communication between the frontend and backend
*   Playwright to stream price data from TradingView via the Node.js server

Dependency management
*   Install with `pnpm install --recursive` at the repo root.

## Features
*   Live price streaming from TradingView via Playwright (headed)
*   Add/remove tickers; alphabetically sorted list
*   Snapshot-on-subscribe and simple health endpoint

## Architecture
- Backend: Fastify + ConnectRPC services (`price.v1`, `watchlist.v1`) with generated protobuf stubs.
- Playwright: single headed Chromium reused across tickers; one page per ticker with warm idle, auto-recovery, and LRU of idle pages.
- Frontend: Next.js (Pages Router) subscribes to `PriceService.Subscribe` and renders live prices.
- Health: `/health` exposes registry and bus metrics.

Key backend files:
- `backend/src/playwright/manager.ts` – shared Chromium lifecycle
- `backend/src/playwright/ticker-registry.ts` – per‑ticker pages, warm idle, recovery
- `backend/src/playwright/ticker-observer.ts` – DOM init script & fallback
- `backend/src/bus/price-bus.ts` – price event bus
- `backend/src/connect.ts` – ConnectRPC service wiring
- `backend/src/server.ts` – Fastify server and `/health`

## Notes
*   Efficient reuse of a single headed Chromium instance
*   Basic observability via `/health`

## Run locally

1.  Run `pnpm install --recursive`
2.  Run `./run.sh`
3.  Open `http://localhost:3000`
4.  Add/remove tickers and observe live updates

## API quickstart
- Add ticker:
  - POST `http://localhost:8080/price.v1.WatchlistService/AddTicker` body: `{ "ticker": "BTCUSD" }`
- List tickers:
  - POST `http://localhost:8080/price.v1.WatchlistService/List` body: `{}`
- Remove ticker:
  - POST `http://localhost:8080/price.v1.WatchlistService/RemoveTicker` body: `{ "ticker": "BTCUSD" }`

## E2E tests
From `e2e/`:
- `pnpm install`
- `pnpm exec playwright install --with-deps chromium`
- With app running: `pnpm run test:headed`

If you'd like to share feedback, please open an issue or pull request.
Thank you for checking out this project!