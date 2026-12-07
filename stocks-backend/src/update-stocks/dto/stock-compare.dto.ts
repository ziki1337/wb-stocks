export interface StockCompareResult {
  found: Record<string, { amount: string; chrtId: bigint }>;
  notFound: string[];
  zeroAll: boolean;
}
