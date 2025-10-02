import { fastify } from "fastify";
import { installConnect } from "./connect.js";
import { PlaywrightManager } from "./playwright/manager.js";
import { TickerRegistry } from "./playwright/ticker-registry.js";
import { PriceBus } from "./bus/price-bus.js";

export async function createServer() {
  console.log("[SERVER] Creating ConnectRPC server...");
  
  // Create Fastify server
  const server = fastify({
    logger: {
      level: "info",
      transport: {
        target: "pino-pretty",
      },
    },
  });
  
  // Health check endpoint
  server.get("/health", async () => {
    const reg = TickerRegistry.getInstance().summary();
    const bus = PriceBus.getInstance().stats();
    return {
      status: "ok",
      timestamp: new Date().toISOString(),
      services: ["price", "watchlist"],
      registry: reg,
      bus,
    };
  });
  await installConnect(server);
  
  console.log("[SERVER] Server created successfully");
  return server;
}

export async function startServer(port: number = 8080) {
  const server = await createServer();
  
  try {
    // Ensure headed Chromium is started before listening
    await PlaywrightManager.getInstance().start();

    // Graceful shutdown hooks
    const shutdown = async (signal: string) => {
      console.log(`[SERVER] Received ${signal}. Shutting down...`);
      try {
        await TickerRegistry.getInstance().closeAll();
        await PlaywrightManager.getInstance().stop();
        await server.close();
      } catch (err) {
        server.log.error(err);
      } finally {
        process.exit(0);
      }
    };
    ["SIGINT", "SIGTERM"].forEach((sig) => {
      process.on(sig as NodeJS.Signals, () => { void shutdown(sig); });
    });

    await server.listen({ port, host: "0.0.0.0" });
    console.log(`[SERVER] Server listening on http://localhost:${port}`);
    console.log(`[SERVER] Health check: http://localhost:${port}/health`);
  } catch (err) {
    server.log.error(err);
    process.exit(1);
  }
  
  return server;
}