/**
 * Implementation of the CryptoPriceService
 * This is a placeholder implementation for Milestone 3
 * Full implementation will be added in Milestone 4
 */
export class CryptoPriceServiceImpl {
  
  /**
   * Add a new ticker to monitor
   */
  async addTicker(request: any): Promise<any> {
    console.log(`[PRICE_SERVICE] Adding ticker: ${request.symbol} for client: ${request.clientId}`);
    
    // TODO: Implement actual ticker addition logic in Milestone 4
    const response = {
      success: true,
      errorMessage: "",
    };
    
    console.log(`[PRICE_SERVICE] Successfully added ticker: ${request.symbol}`);
    return response;
  }
  
  /**
   * Remove a ticker from monitoring
   */
  async removeTicker(request: any): Promise<any> {
    console.log(`[PRICE_SERVICE] Removing ticker: ${request.symbol} for client: ${request.clientId}`);
    
    // TODO: Implement actual ticker removal logic in Milestone 4
    const response = {
      success: true,
      errorMessage: "",
    };
    
    console.log(`[PRICE_SERVICE] Successfully removed ticker: ${request.symbol}`);
    return response;
  }
  
  /**
   * Stream real-time price updates
   */
  async* streamPrices(request: any): AsyncIterable<any> {
    console.log(`[PRICE_SERVICE] Starting price stream for client: ${request.clientId}`);
    console.log(`[PRICE_SERVICE] Initial symbols: ${request.initialSymbols?.join(", ") || "none"}`);
    
    // TODO: Implement actual price streaming logic in Milestone 4
    // For now, send a placeholder update every 5 seconds
    let counter = 0;
    while (true) {
      const update = {
        symbol: "BTCUSD",
        priceValue: "50000.00",
        timestamp: new Date().toISOString(),
      };
      
      console.log(`[PRICE_SERVICE] Sending price update #${++counter} for BTCUSD`);
      yield update;
      
      // Wait 5 seconds before next update
      await new Promise(resolve => setTimeout(resolve, 5000));
    }
  }
}