import { NextRequest, NextResponse } from "next/server";
import { getSolanaScoutPools } from "@/lib/coingecko";
import {
  DEFAULT_POLICY_CONFIG,
  PolicyConfig,
  ScoutPoolItem,
  ScoutResponse,
} from "@/lib/types";

function formatUsd(val: number): string {
  if (val >= 1_000_000) return `$${(val / 1_000_000).toFixed(2)}M`;
  if (val >= 1_000) return `$${(val / 1_000).toFixed(1)}k`;
  return `$${val.toFixed(0)}`;
}

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const minLiquidityUsd = Number(
      searchParams.get("minLiquidityUsd") ?? DEFAULT_POLICY_CONFIG.minLiquidityUsd
    );
    const maxDeviationPct = Number(
      searchParams.get("maxDeviationPct") ?? DEFAULT_POLICY_CONFIG.maxDeviationPct
    );
    const maxTop10HolderPct = Number(
      searchParams.get("maxTop10HolderPct") ?? DEFAULT_POLICY_CONFIG.maxTop10HolderPct
    );

    const policy: PolicyConfig = {
      minLiquidityUsd: Number.isFinite(minLiquidityUsd)
        ? minLiquidityUsd
        : DEFAULT_POLICY_CONFIG.minLiquidityUsd,
      maxDeviationPct: Number.isFinite(maxDeviationPct)
        ? maxDeviationPct
        : DEFAULT_POLICY_CONFIG.maxDeviationPct,
      maxTop10HolderPct: Number.isFinite(maxTop10HolderPct)
        ? maxTop10HolderPct
        : DEFAULT_POLICY_CONFIG.maxTop10HolderPct,
      requireNoFreezeAuthority: true,
    };

    const scoutData = await getSolanaScoutPools();

    const evaluatedPools: ScoutPoolItem[] = scoutData.pools.map((pool, idx) => {
      const blockedReasons: string[] = [];

      const liquidityPassed = pool.liquidityUsd >= policy.minLiquidityUsd;
      if (!liquidityPassed) {
        blockedReasons.push(
          `Liquidity ${formatUsd(pool.liquidityUsd)} < ${formatUsd(policy.minLiquidityUsd)} floor`
        );
      }

      if (pool.priceUsd === null || pool.priceUsd <= 0) {
        blockedReasons.push("Missing verified USD pool price");
      }

      const verdict = blockedReasons.length === 0 ? "CLEARED" : "BLOCKED";

      return {
        ...pool,
        verdict,
        blockedReasons,
        receipts: [
          {
            id: `scout-liq-${idx}`,
            metric: `${pool.poolName} Liquidity`,
            value: formatUsd(pool.liquidityUsd),
            threshold: `>= ${formatUsd(policy.minLiquidityUsd)}`,
            passed: liquidityPassed,
            endpoint: scoutData.endpoint,
            fetchedAt: scoutData.fetchedAt,
            attribution: "Data by Coingecko API",
          },
          {
            id: `scout-vol-${idx}`,
            metric: `${pool.poolName} 24h Volume`,
            value: formatUsd(pool.volume24hUsd),
            endpoint: scoutData.endpoint,
            fetchedAt: scoutData.fetchedAt,
            attribution: "Data by Coingecko API",
          },
        ],
      };
    });

    const clearedCount = evaluatedPools.filter((p) => p.verdict === "CLEARED").length;
    const blockedCount = evaluatedPools.length - clearedCount;

    const brief = `Screened ${evaluatedPools.length} live Solana pools via CoinGecko Onchain API against ${formatUsd(policy.minLiquidityUsd)} liquidity floor: ${clearedCount} CLEARED, ${blockedCount} BLOCKED.`;

    const response: ScoutResponse = {
      pools: evaluatedPools,
      clearedCount,
      blockedCount,
      policy,
      brief,
      fetchedAt: scoutData.fetchedAt,
    };

    return NextResponse.json(response);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Scout screening failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
