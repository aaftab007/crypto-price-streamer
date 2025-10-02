#!/usr/bin/env tsx

import { startServer } from "./server.js";

// Start the ConnectRPC server
const port = Number(process.env.PORT) || 8080;
console.log("[MAIN] Starting Crypto Price Streamer Backend...");

startServer(port).catch((error) => {
  console.error("[MAIN] Failed to start server:", error);
  process.exit(1);
});