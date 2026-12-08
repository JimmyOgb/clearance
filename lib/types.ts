export type Verdict = "CLEARED" | "BLOCKED";
export type AgentDecision = "ALLOW" | "WARN" | "BLOCK";
export type ScoutTier = "PASS" | "WATCH" | "REJECT";

export type ReceiptAttribution =
  | "Data by Coingecko API"
  | "Jupiter Swap V2 API"
  | "Solana Mainnet RPC";

export interface DataReceipt {
  id: string;
  metric: string;
  value: string;
  threshold?: string;
  passed?: boolean;
  endpoint: string;
  sourceUrl?: string;
  fetchedAt: string;
  attribution: ReceiptAttribution;
}

export interface PolicyConfig {
  maxDeviationPct: number;
  minLiquidityUsd: number;
  maxTop10HolderPct: number;
  requireNoFreezeAuthority: boolean;
}

export const DEFAULT_POLICY_CONFIG: PolicyConfig = {
  maxDeviationPct: 1.5,
  minLiquidityUsd: 100_000,
  maxTop10HolderPct: 50,
  requireNoFreezeAuthority: true,
};

export interface PolicyRuleEvaluation {
  rule: string;
  status: "PASS" | "FAIL" | "WARN";
  actual: string;
  limit: string;
  detail: string;
}

export interface EvidenceCitations {
  poolUrl: string | null;
  coingeckoUrl: string | null;
  solscanUrl: string;
  cgPriceEndpoint: string;
  cgPoolEndpoint: string;
  cgInfoEndpoint: string;
  rpcEndpoint: string;
}

export interface PolicyEvaluation {
  verdict: Verdict;
  decision: AgentDecision;
  tokenAddress: string;
  tokenSymbol: string;
  tokenName: string;
  tokenDecimals: number;
  coingeckoCoinId: string | null;
  inputMint: string;
  inputAmountUsd: number;
  cgPriceUsd: number | null;
  jupiterEffectivePriceUsd: number | null;
  jupiterOutAmountFormatted: string | null;
  deviationPct: number | null;
  priceImpactBps: number | null;
  priceChange24hPct: number | null;
  volume24hUsd: number | null;
  liquidityUsd: number | null;
  topPoolName: string | null;
  topPoolAddress: string | null;
  top10HolderPct: number | null;
  freezeAuthority: string | null;
  mintAuthority: string | null;
  rules: PolicyRuleEvaluation[];
  receipts: DataReceipt[];
  citations: EvidenceCitations;
  blockedReasons: string[];
  evaluatedAt: string;
}

export interface AgentInsight {
  available: boolean;
  source: "coingecko_insights" | "coingecko_24h_deltas" | "unavailable";
  summary: string | null;
  priceChange24hPct: number | null;
  volume24hUsd: number | null;
  endpoint: string | null;
  fetchedAt: string | null;
}

export interface AuditResponse {
  evaluation: PolicyEvaluation;
  insights: AgentInsight;
  swapOrder: {
    ready: boolean;
    transaction: string | null;
    requestId: string | null;
    inAmount: string | null;
    outAmount: string | null;
    priceImpactPct: string | null;
    taker: string | null;
    reason: string | null;
  };
}

export interface ScoutPoolItem {
  poolAddress: string;
  poolName: string;
  dexName: string;
  baseTokenAddress: string;
  baseTokenSymbol: string;
  baseTokenName: string;
  priceUsd: number | null;
  liquidityUsd: number;
  volume24hUsd: number;
  priceChange24hPct: number | null;
  verdict: Verdict;
  scoutTier: ScoutTier;
  mintAuthorityStatus: string;
  freezeAuthorityStatus: string;
  blockedReasons: string[];
  receipts: DataReceipt[];
}

export interface ScoutResponse {
  pools: ScoutPoolItem[];
  clearedCount: number;
  blockedCount: number;
  policy: PolicyConfig;
  brief: string;
  fetchedAt: string;
}
