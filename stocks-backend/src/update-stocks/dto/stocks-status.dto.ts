export interface StockFailure {
  sku?: string;
  chrtId?: number;
  amount?: number;
  reason: string;
}

export interface StocksStatus {
  state: 'idle' | 'running' | 'success' | 'partial' | 'error';
  startedAt: Date | null;
  lastRun: Date | null;
  updatedCount: number;
  failedCount: number;
  notFoundSkus: string[];
  failedItems: StockFailure[];
  error: string | null;
}
