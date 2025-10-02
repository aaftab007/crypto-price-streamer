/**
 * Client for the CryptoPriceService
 * This is a placeholder implementation for Milestone 3
 * Full implementation will be added in Milestone 4
 */
export class CryptoPriceClient {
  
  constructor() {
    console.log("[CLIENT] Creating ConnectRPC client...");
    console.log("[CLIENT] ConnectRPC client created successfully");
  }
  
  /**
   * Add a ticker to monitor
   */
  async addTicker(ticker: string) {
    console.log(`[CLIENT] Adding ticker: ${ticker}`);
    
    // TODO: Implement actual client logic in Milestone 4
    const response = {
      success: true,
    };
    
    console.log(`[CLIENT] Successfully added ticker: ${ticker}`, response);
    return response;
  }
  
  /**
   * Remove a ticker from monitoring
   */
  async removeTicker(ticker: string) {
    console.log(`[CLIENT] Removing ticker: ${ticker}`);
    
    // TODO: Implement actual client logic in Milestone 4
    const response = {
      success: true,
    };
    
    console.log(`[CLIENT] Successfully removed ticker: ${ticker}`, response);
    return response;
  }
  
  /**
   * Stream price updates
   */
  async* subscribe() {
    console.log(`[CLIENT] Starting price subscription stream`);
    
    // TODO: Implement actual streaming logic in Milestone 4
    // For now, send placeholder updates
    let counter = 0;
    while (true) {
      const update = {
        ticker: "BTCUSD",
        price: 50000.00,
        tsMs: Date.now(),
      };
      
      console.log(`[CLIENT] Received price update for ${update.ticker}: ${update.price}`);
      yield update;
      
      // Wait 5 seconds before next update
      await new Promise(resolve => setTimeout(resolve, 5000));
    }
  }
}