import { EventEmitter } from "node:events";

export interface PriceEvent {
  ticker: string;
  price: number;
  tsMs: number;
}

/**
 * Broadcasts price updates to all subscribers.
 */
export class PriceBus extends EventEmitter {
  private static instance: PriceBus | null = null;
  private subscriberCount: number = 0;

  static getInstance(): PriceBus {
    if (!this.instance) this.instance = new PriceBus();
    return this.instance;
  }

  publish(event: PriceEvent): void {
    this.emit("price", event);
  }

  /**
   * Creates an async stream for a subscriber. Optional filter can select events.
   */
  async *stream(filter?: (ev: PriceEvent) => boolean): AsyncGenerator<PriceEvent> {
    const queue: PriceEvent[] = [];
    let resolve: (() => void) | null = null;
    const onEvent = (ev: PriceEvent) => {
      if (filter && !filter(ev)) return;
      queue.push(ev);
      if (resolve) {
        resolve();
        resolve = null;
      }
    };
    this.on("price", onEvent);
    this.subscriberCount += 1;
    try {
      while (true) {
        if (queue.length === 0) {
          await new Promise<void>((r) => { resolve = r; });
        }
        while (queue.length > 0) {
          yield queue.shift()!;
        }
      }
    } finally {
      this.off("price", onEvent);
      this.subscriberCount = Math.max(0, this.subscriberCount - 1);
    }
  }

  stats() {
    return {
      subscribers: this.subscriberCount,
    };
  }
}


