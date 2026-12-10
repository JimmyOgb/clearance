import { AgentDecision, AgentInsight, EvidenceCitations, ScoutResponse } from "./types";

function formatUsdCompact(val: number | null | undefined): string {
  if (val === null || val === undefined || !Number.isFinite(val)) return "Unavailable";
  if (val >= 1_000_000_000) return `$${(val / 1_000_000_000).toFixed(2)}B`;
  if (val >= 1_000_000) return `$${(val / 1_000_000).toFixed(2)}M`;
  if (val >= 1_000) return `$${(val / 1_000).toFixed(1)}k`;
  if (val >= 1) return `$${val.toFixed(4)}`;
  return `$${val.toPrecision(4)}`;
}

export interface CitedMemoInput {
  decision: AgentDecision;
  verdict: string;
  tokenSymbol: string;
  tokenName: string;
  tokenAddress: string;
  inputAmountUsd: number;
  cgPriceUsd: number | null;
  liquidityUsd: number | null;
  priceImpactBps: number | null;
  deviationPct: number | null;
  freezeAuthority: string | null;
  mintAuthority: string | null;
  topPoolName: string | null;
  blockedReasons: string[];
  insights: AgentInsight;
  citations: EvidenceCitations;
  evaluatedAt: string;
}

export function buildCitedMemoText(input: CitedMemoInput): string {
  const lines: string[] = [
    `# Clearance Agent Due-Diligence Memo — ${input.tokenSymbol} (${input.tokenName})`,
    `- **Decision:** ${input.decision} (${input.verdict}) | **Notional:** $${input.inputAmountUsd} USDC`,
    `- **Evaluated At:** ${input.evaluatedAt}`,
    `- **Mint:** \`${input.tokenAddress}\``,
    "",
    "## Live Metrics",
    `- **CoinGecko Reference Price:** ${formatUsdCompact(input.cgPriceUsd)}`,
    `- **Pool Liquidity:** ${formatUsdCompact(input.liquidityUsd)}${input.topPoolName ? ` (Top pool: ${input.topPoolName})` : ""}`,
    `- **Price Impact / Spread:** ${input.priceImpactBps !== null ? `${input.priceImpactBps} bps (${input.deviationPct?.toFixed(3)}%)` : "Unavailable"}`,
    `- **SPL Authorities:** Freeze=${input.freezeAuthority ? input.freezeAuthority : "Revoked (null)"} | Mint=${input.mintAuthority ? input.mintAuthority : "Revoked (null)"}`,
  ];

  if (input.blockedReasons.length > 0) {
    lines.push("", "## Risk Triggers", ...input.blockedReasons.map((r) => `- ${r}`));
  }

  if (input.insights.available && input.insights.summary) {
    lines.push("", "## Why Did It Move? (CoinGecko Context)", `- ${input.insights.summary}`);
  }

  lines.push(
    "",
    "## Traceable Citations",
    ...(input.citations.poolUrl ? [`- **CoinGecko Onchain Pool:** ${input.citations.poolUrl}`] : []),
    ...(input.citations.coingeckoUrl ? [`- **CoinGecko Token:** ${input.citations.coingeckoUrl}`] : []),
    `- **Solscan Mint:** ${input.citations.solscanUrl}`,
    `- **CoinGecko Price Endpoint:** ${input.citations.cgPriceEndpoint}`,
    `- **Solana RPC:** ${input.citations.rpcEndpoint}`,
    "",
    "_Data by CoinGecko API_"
  );

  return lines.join("\n");
}

export function buildScoutBriefMarkdown(scout: ScoutResponse): string {
  const passCount = scout.pools.filter((p) => p.scoutTier === "PASS").length;
  const watchCount = scout.pools.filter((p) => p.scoutTier === "WATCH").length;
  const rejectCount = scout.pools.filter((p) => p.scoutTier === "REJECT").length;

  const header = [
    `**Clearance Solana Pool Scout Brief**`,
    `Screened: ${scout.pools.length} pools | PASS: ${passCount} | WATCH: ${watchCount} | REJECT: ${rejectCount} | Floor: ${formatUsdCompact(scout.policy.minLiquidityUsd)}`,
    `Timestamp: ${scout.fetchedAt}`,
    "",
  ];

  const rows = scout.pools.map((p) => {
    const chg =
      p.priceChange24hPct !== null
        ? ` | 24h: ${p.priceChange24hPct >= 0 ? "+" : ""}${p.priceChange24hPct.toFixed(2)}%`
        : "";
    const reasons =
      p.blockedReasons.length > 0 ? ` | Reasons: ${p.blockedReasons.join("; ")}` : "";
    return `- **[${p.scoutTier}] ${p.poolName}** (${p.dexName}) — Liq: ${formatUsdCompact(p.liquidityUsd)} | Mint Auth: ${p.mintAuthorityStatus}${chg}${reasons}`;
  });

  return [...header, ...rows, "", "_Data by CoinGecko API_"].join("\n");
}
