import { useEffect, useMemo, useRef, useState } from "react";
import { createConnectTransport } from "@connectrpc/connect-web";
import { createPromiseClient } from "@connectrpc/connect";
import { PriceService, WatchlistService } from "../gen/price/v1/price_connect.js";
import { AddTickerRequest, Empty } from "../gen/price/v1/price_pb.js";

export default function HomePage() {
  const apiBase = process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:8080";
  const transport = useMemo(() => createConnectTransport({ baseUrl: apiBase }), [apiBase]);
  const priceClient = useMemo(() => createPromiseClient(PriceService, transport), [transport]);
  const watchClient = useMemo(() => createPromiseClient(WatchlistService, transport), [transport]);

  const [tickers, setTickers] = useState<string[]>([]);
  const [prices, setPrices] = useState<Record<string, number>>({});
  const [lastUpdated, setLastUpdated] = useState<Record<string, number>>({});
  const [input, setInput] = useState("");

  useEffect(() => {
    let canceled = false;
    (async () => {
      console.log("[UI] Subscribing to price stream...");
      try {
        for await (const msg of priceClient.subscribe(new Empty())) {
          if (canceled) break;
          setPrices((prev) => ({ ...prev, [msg.ticker]: msg.price }));
          // Track last updated timestamp per ticker
          try {
            const ts = Number((msg as any).tsMs ?? Date.now());
            setLastUpdated((prev) => ({ ...prev, [msg.ticker]: ts }));
          } catch {
            setLastUpdated((prev) => ({ ...prev, [msg.ticker]: Date.now() }));
          }
          console.log("[UI] tick", msg.ticker, msg.price);
        }
      } catch (e) {
        console.error("[UI] stream error", e);
      }
    })();
    return () => { canceled = true; };
  }, [priceClient]);

  const refresh = async () => {
    const res = await watchClient.list(new Empty());
    setTickers([...res.tickers].sort((a, b) => a.localeCompare(b)));
  };

  useEffect(() => { refresh(); }, []);

  const add = async () => {
    const t = input.trim().toUpperCase();
    if (!t) return;
    await watchClient.addTicker(new AddTickerRequest({ ticker: t }));
    setInput("");
    await refresh();
  };
  const remove = async (t: string) => {
    await watchClient.removeTicker({ ticker: t });
    await refresh();
  };

  return (
    <div style={{ padding: 16, fontFamily: "sans-serif" }}>
      <h1>Crypto Price Streamer</h1>
      <div style={{ display: "flex", gap: 8 }}>
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Add ticker e.g. BTCUSD"
        />
        <button onClick={add}>Add</button>
        <button onClick={refresh}>Refresh</button>
      </div>
      <ul>
        {tickers.map((t) => {
          const ts = lastUpdated[t];
          const stamp = ts
            ? new Intl.DateTimeFormat(undefined, {
                hour: "2-digit",
                minute: "2-digit",
                second: "2-digit",
                hour12: false,
              }).format(new Date(ts))
            : undefined;
          return (
            <li key={t}>
              <strong>{t}</strong>: {prices[t]?.toFixed?.(2) ?? "-"}
              {stamp ? <span style={{ marginLeft: 8, color: "#666" }}>updated {stamp}</span> : null}
              <button style={{ marginLeft: 8 }} onClick={() => remove(t)}>Remove</button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

 