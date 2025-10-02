import type { FastifyInstance } from "fastify";
import cors from "@fastify/cors";
import { fastifyConnectPlugin } from "@connectrpc/connect-fastify";
import { ConnectRouter, HandlerContext, ServiceImpl } from "@connectrpc/connect";
import { PriceService, WatchlistService } from "./gen/price/v1/price_connect.js";
import { Empty, ListTickersResponse, PriceUpdate } from "./gen/price/v1/price_pb.js";
import { TickerRegistry } from "./playwright/ticker-registry.js";
import { PriceBus } from "./bus/price-bus.js";

export function installConnect(server: FastifyInstance) {
  console.log("[CONNECT] Installing ConnectRPC routes...");

  return server.register(cors, {
    origin: ["http://localhost:3000"],
    methods: ["GET", "POST", "OPTIONS"],
  }).register(fastifyConnectPlugin, {
    routes: (router: ConnectRouter) => {
      // In-memory watchlist and simple ticker streamers
      const watchlist = new Set<string>();

      const watchlistImpl: ServiceImpl<typeof WatchlistService> = {
        async addTicker(req): Promise<Empty> {
          const t = req.ticker.trim().toUpperCase();
          if (t) {
            watchlist.add(t);
            console.log(`[WATCHLIST] Added ${t}`);
            // Fire-and-forget acquire to keep RPC fast; page loads in background
            void TickerRegistry.getInstance().acquire(t).catch((e) => {
              console.error(`[WATCHLIST] Acquire error for ${t}:`, e);
            });
          }
          return new Empty();
        },
        async removeTicker(req): Promise<Empty> {
          const t = req.ticker.trim().toUpperCase();
          if (t) {
            watchlist.delete(t);
            console.log(`[WATCHLIST] Removed ${t}`);
            // Fire-and-forget release
            void TickerRegistry.getInstance().release(t).catch((e) => {
              console.error(`[WATCHLIST] Release error for ${t}:`, e);
            });
          }
          return new Empty();
        },
        async list(_: Empty): Promise<ListTickersResponse> {
          const list = Array.from(watchlist).sort((a, b) => a.localeCompare(b));
          console.log(`[WATCHLIST] List -> [${list.join(", ")} ]`);
          return new ListTickersResponse({ tickers: list });
        },
      };
      router.service(WatchlistService, watchlistImpl);

      const priceImpl: ServiceImpl<typeof PriceService> = {
        async *subscribe(_: Empty, _ctx: HandlerContext) {
          console.log("[PRICE] New subscription started");
          // Send initial snapshot(s) if available so UI doesn't wait
          for (const t of watchlist) {
            const last = TickerRegistry.getInstance().getLast(t);
            if (last) {
              yield new PriceUpdate({ ticker: t, price: last.price, tsMs: BigInt(last.tsMs) });
            }
          }
          for await (const ev of PriceBus.getInstance().stream()) {
            yield new PriceUpdate({ ticker: ev.ticker, price: ev.price, tsMs: BigInt(ev.tsMs) });
          }
        },
      };
      router.service(PriceService, priceImpl);
    },
  });
}


