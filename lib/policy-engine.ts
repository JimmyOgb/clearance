import { PublicKey } from "@solana/web3.js";
import {
  getSolanaScoutPools,
  getSolanaTokenInfo,
  getSolanaTokenPools,
  getSolanaTokenPrice,
  getSolanaTopHolders,
} from "./coingecko";
import { getJupiterOrder } from "./jupiter";
import { getBatchMintSecurityInfo, getMintSecurityInfo } from "./solana-rpc";
import { findKnownToken, USDC_DECIMALS, USDC_MINT } from "./tokens";
import {
  DataReceipt,
  DEFAULT_POLICY_CONFIG,
  PolicyConfig,
  PolicyEvaluation,
  PolicyRuleEvaluation,
  ScoutPoolItem,
  ScoutResponse,
} from "./types";

function formatUsd(val: number): string {
  if (val >= 1_000_000) return `$${(val / 1_000_000).toFixed(2)}M`;
  if (val >= 1_000) return `$${(val / 1_000).toFixed(1)}k`;
  if (val >= 1) return `$${val.toFixed(4)}`;
  return `$${val.toPrecision(4)}`;
}

export async function evaluateSwapPolicy(params: {
  outputMint: string;
  inputAmountUsd: number;
  policy?: Partial<PolicyConfig>;
}): Promise<PolicyEvaluation> {
  const { outputMint, inputAmountUsd } = params;
  const policy: PolicyConfig = {
    maxDeviationPct: params.policy?.maxDeviationPct ?? DEFAULT_POLICY_CONFIG.maxDeviationPct,
    minLiquidityUsd: params.policy?.minLiquidityUsd ?? DEFAULT_POLICY_CONFIG.minLiquidityUsd,
    maxTop10HolderPct: params.policy?.maxTop10HolderPct ?? DEFAULT_POLICY_CONFIG.maxTop10HolderPct,
    requireNoFreezeAuthority:
      params.policy?.requireNoFreezeAuthority ?? DEFAULT_POLICY_CONFIG.requireNoFreezeAuthority,
  };

  // Validate Solana mint address deterministically
  new PublicKey(outputMint);

  const known = findKnownToken(outputMint);
  const usdcBaseUnits = Math.max(1, Math.round(inputAmountUsd * 10 ** USDC_DECIMALS));

  const [priceRes, poolsRes, infoRes, holdersRes, rpcRes, jupQuoteRes] = await Promise.all([
    getSolanaTokenPrice(outputMint),
    getSolanaTokenPools(outputMint),
    getSolanaTokenInfo(outputMint),
    getSolanaTopHolders(outputMint),
    getMintSecurityInfo(outputMint),
    getJupiterOrder({
      inputMint: USDC_MINT,
      outputMint,
      amount: String(usdcBaseUnits),
    }).catch((err) => ({
      data: {
        errorMessage: err instanceof Error ? err.message : "Jupiter quote failed",
      },
      fetchedAt: new Date().toISOString(),
      endpoint: "https://api.jup.ag/swap/v2/order",
    })),
  ]);

  // Prioritize actual on-chain SPL mint decimals from Solana RPC
  const tokenDecimals = rpcRes.data.decimals ?? infoRes.decimals ?? known?.decimals ?? 6;
  const tokenSymbol = infoRes.symbol ?? known?.symbol ?? outputMint.slice(0, 6);
  const tokenName = infoRes.name ?? known?.name ?? "Solana SPL Token";

  const cgPriceUsd = priceRes.priceUsd;
  const jupOutRaw = "outAmount" in jupQuoteRes.data ? jupQuoteRes.data.outAmount : undefined;
  const outAmountTokens =
    jupOutRaw && Number(jupOutRaw) > 0 ? Number(jupOutRaw) / 10 ** tokenDecimals : null;
  const jupiterEffectivePriceUsd =
    outAmountTokens !== null && outAmountTokens > 0 ? inputAmountUsd / outAmountTokens : null;

  const deviationPct =
    cgPriceUsd !== null && cgPriceUsd > 0 && jupiterEffectivePriceUsd !== null
      ? Number(
          ((Math.abs(jupiterEffectivePriceUsd - cgPriceUsd) / cgPriceUsd) * 100).toFixed(4)
        )
      : null;

  const liquidityUsd = poolsRes.totalTopPoolsLiquidityUsd;
  const top10HolderPct = holdersRes.top10Pct;
  const freezeAuthority = rpcRes.data.freezeAuthority;
  const mintAuthority = rpcRes.data.mintAuthority;
  const priceImpactBps = deviationPct !== null ? Math.round(deviationPct * 100) : null;
  const priceChange24hPct =
    priceRes.priceChange24hPct ?? poolsRes.topPool?.priceChange24hPct ?? null;
  const volume24hUsd =
    priceRes.volume24hUsd ??
    (poolsRes.topPool && poolsRes.topPool.volume24hUsd > 0 ? poolsRes.topPool.volume24hUsd : null);

  const poolUrl = poolsRes.topPool?.address
    ? `https://www.geckoterminal.com/solana/pools/${poolsRes.topPool.address}`
    : null;
  const coingeckoUrl = infoRes.coingeckoCoinId
    ? `https://www.coingecko.com/en/coins/${infoRes.coingeckoCoinId}`
    : `https://www.geckoterminal.com/solana/tokens/${outputMint}`;
  const solscanUrl = `https://solscan.io/token/${outputMint}`;

  const rules: PolicyRuleEvaluation[] = [];
  const receipts: DataReceipt[] = [];
  const blockedReasons: string[] = [];

  // 1. Quote Deviation Rule
  const deviationPassed = deviationPct !== null && deviationPct <= policy.maxDeviationPct;
  if (!deviationPassed) {
    blockedReasons.push(
      deviationPct === null
        ? "Quote deviation could not be verified (missing CoinGecko price or Jupiter quote)"
        : `Quote deviation ${deviationPct.toFixed(2)}% exceeds max ${policy.maxDeviationPct}%`
    );
  }
  rules.push({
    rule: "Quote Deviation (Jupiter V2 vs CoinGecko)",
    status: deviationPassed ? "PASS" : "FAIL",
    actual: deviationPct !== null ? `${deviationPct.toFixed(3)}%` : "Unavailable",
    limit: `<= ${policy.maxDeviationPct}%`,
    detail:
      cgPriceUsd !== null && jupiterEffectivePriceUsd !== null
        ? `CG ${formatUsd(cgPriceUsd)} vs Jup ${formatUsd(jupiterEffectivePriceUsd)}`
        : "Missing live price or quote",
  });

  receipts.push({
    id: "rcpt-cg-price",
    metric: `${tokenSymbol} Reference Price`,
    value: cgPriceUsd !== null ? formatUsd(cgPriceUsd) : "Unavailable",
    endpoint: priceRes.endpoint,
    sourceUrl: coingeckoUrl,
    fetchedAt: priceRes.fetchedAt,
    attribution: "Data by CoinGecko API",
  });

  receipts.push({
    id: "rcpt-jup-quote",
    metric: `Jupiter V2 Effective Price ($${inputAmountUsd} USDC)`,
    value:
      jupiterEffectivePriceUsd !== null
        ? `${formatUsd(jupiterEffectivePriceUsd)} (${deviationPct !== null ? `${deviationPct.toFixed(3)}% dev` : "N/A"})`
        : "Unavailable",
    threshold: `<= ${policy.maxDeviationPct}%`,
    passed: deviationPassed,
    endpoint: jupQuoteRes.endpoint,
    sourceUrl: `https://jup.ag/swap/USDC-${outputMint}`,
    fetchedAt: jupQuoteRes.fetchedAt,
    attribution: "Jupiter Swap V2 API",
  });

  // 2. Liquidity Floor Rule
  const liquidityPassed = liquidityUsd >= policy.minLiquidityUsd;
  if (!liquidityPassed) {
    blockedReasons.push(
      `Pool liquidity ${formatUsd(liquidityUsd)} is below floor ${formatUsd(policy.minLiquidityUsd)}`
    );
  }
  rules.push({
    rule: "Pool Liquidity Floor",
    status: liquidityPassed ? "PASS" : "FAIL",
    actual: formatUsd(liquidityUsd),
    limit: `>= ${formatUsd(policy.minLiquidityUsd)}`,
    detail: poolsRes.topPool
      ? `Top pool: ${poolsRes.topPool.name} (${formatUsd(poolsRes.topPool.reserveUsd)})`
      : "No active pools returned",
  });

  receipts.push({
    id: "rcpt-cg-pools",
    metric: "Solana Pool Liquidity (Top Pools)",
    value: formatUsd(liquidityUsd),
    threshold: `>= ${formatUsd(policy.minLiquidityUsd)}`,
    passed: liquidityPassed,
    endpoint: poolsRes.endpoint,
    sourceUrl: poolUrl ?? coingeckoUrl,
    fetchedAt: poolsRes.fetchedAt,
    attribution: "Data by CoinGecko API",
  });

  // 3. Top-10 Holder Concentration Rule
  const isVerifiedBlueChip =
    infoRes.gtVerified && liquidityUsd >= 500_000 && poolsRes.pools.length > 0;
  const withinHolderCap =
    top10HolderPct === null ? true : top10HolderPct <= policy.maxTop10HolderPct;
  const holderRulePassed = withinHolderCap || isVerifiedBlueChip;

  if (top10HolderPct !== null && !holderRulePassed) {
    blockedReasons.push(
      `Top-10 holder concentration ${top10HolderPct.toFixed(2)}% exceeds max ${policy.maxTop10HolderPct}%`
    );
  }
  rules.push({
    rule: "Top-10 Holder Concentration",
    status:
      top10HolderPct === null
        ? "WARN"
        : !withinHolderCap && isVerifiedBlueChip
        ? "WARN"
        : holderRulePassed
        ? "PASS"
        : "FAIL",
    actual: top10HolderPct !== null ? `${top10HolderPct.toFixed(2)}%` : "Not indexed",
    limit: `<= ${policy.maxTop10HolderPct}%`,
    detail:
      top10HolderPct === null
        ? "CoinGecko top_holders not available for this mint (non-blocking)"
        : !withinHolderCap && isVerifiedBlueChip
        ? `Verified CoinGecko blue-chip (${formatUsd(liquidityUsd)} liq) — includes DAO/CEX wallets (non-blocking)`
        : `Measured across ${holdersRes.holderCount} top holders`,
  });

  receipts.push({
    id: "rcpt-cg-holders",
    metric: "Top-10 Holder Concentration",
    value: top10HolderPct !== null ? `${top10HolderPct.toFixed(2)}%` : "Not indexed",
    threshold: isVerifiedBlueChip
      ? `<= ${policy.maxTop10HolderPct}% (blue-chip exempt)`
      : `<= ${policy.maxTop10HolderPct}%`,
    passed: holderRulePassed,
    endpoint: holdersRes.endpoint,
    sourceUrl: solscanUrl,
    fetchedAt: holdersRes.fetchedAt,
    attribution: "Data by CoinGecko API",
  });

  // 4. Solana RPC Freeze Authority Rule
  const freezePassed = !policy.requireNoFreezeAuthority || freezeAuthority === null;
  if (!freezePassed) {
    blockedReasons.push(`Active SPL Freeze Authority detected (${freezeAuthority})`);
  }
  rules.push({
    rule: "SPL Mint Freeze Authority",
    status: freezePassed ? "PASS" : "FAIL",
    actual: freezeAuthority ? `${freezeAuthority.slice(0, 6)}...${freezeAuthority.slice(-4)}` : "Revoked (null)",
    limit: policy.requireNoFreezeAuthority ? "Must be null" : "Advisory",
    detail: mintAuthority
      ? `Mint Authority: ${mintAuthority.slice(0, 6)}...`
      : "Mint Authority: Revoked (null)",
  });

  receipts.push({
    id: "rcpt-rpc-mint",
    metric: "Solana Mint Security (Freeze / Mint Authority)",
    value: freezeAuthority ? `Freeze: ${freezeAuthority.slice(0, 8)}...` : "Freeze: Revoked (null)",
    threshold: policy.requireNoFreezeAuthority ? "Freeze = null" : "Advisory",
    passed: freezePassed,
    endpoint: rpcRes.endpoint,
    sourceUrl: solscanUrl,
    fetchedAt: rpcRes.fetchedAt,
    attribution: "Solana Mainnet RPC",
  });

  receipts.push({
    id: "rcpt-cg-info",
    metric: "Token Metadata & CoinGecko ID",
    value: `${tokenSymbol} (${infoRes.coingeckoCoinId ?? "unmapped"})`,
    endpoint: infoRes.endpoint,
    sourceUrl: coingeckoUrl,
    fetchedAt: infoRes.fetchedAt,
    attribution: "Data by CoinGecko API",
  });

  const verdict = blockedReasons.length === 0 ? "CLEARED" : "BLOCKED";
  const isNearDeviationLimit =
    verdict === "CLEARED" &&
    deviationPct !== null &&
    deviationPct >= policy.maxDeviationPct * 0.75;
  const decision = verdict === "BLOCKED" ? "BLOCK" : isNearDeviationLimit ? "WARN" : "ALLOW";

  return {
    verdict,
    decision,
    tokenAddress: outputMint,
    tokenSymbol,
    tokenName,
    tokenDecimals,
    coingeckoCoinId: infoRes.coingeckoCoinId,
    inputMint: USDC_MINT,
    inputAmountUsd,
    cgPriceUsd,
    jupiterEffectivePriceUsd,
    jupiterOutAmountFormatted:
      outAmountTokens !== null ? `${outAmountTokens.toLocaleString("en-US", { maximumFractionDigits: 4 })} ${tokenSymbol}` : null,
    deviationPct,
    priceImpactBps,
    priceChange24hPct,
    volume24hUsd,
    liquidityUsd,
    topPoolName: poolsRes.topPool?.name ?? null,
    topPoolAddress: poolsRes.topPool?.address ?? null,
    top10HolderPct,
    freezeAuthority,
    mintAuthority,
    rules,
    receipts,
    citations: {
      poolUrl,
      coingeckoUrl,
      solscanUrl,
      cgPriceEndpoint: priceRes.endpoint,
      cgPoolEndpoint: poolsRes.endpoint,
      cgInfoEndpoint: infoRes.endpoint,
      rpcEndpoint: rpcRes.endpoint,
    },
    blockedReasons,
    evaluatedAt: new Date().toISOString(),
  };
}

/**
 * Screen live Solana DEX pools via CoinGecko Onchain API against a policy liquidity floor.
 */
export async function screenSolanaPools(params?: {
  policy?: Partial<PolicyConfig>;
  limit?: number;
}): Promise<ScoutResponse> {
  const policy: PolicyConfig = {
    minLiquidityUsd: params?.policy?.minLiquidityUsd ?? DEFAULT_POLICY_CONFIG.minLiquidityUsd,
    maxDeviationPct: params?.policy?.maxDeviationPct ?? DEFAULT_POLICY_CONFIG.maxDeviationPct,
    maxTop10HolderPct: params?.policy?.maxTop10HolderPct ?? DEFAULT_POLICY_CONFIG.maxTop10HolderPct,
    requireNoFreezeAuthority: params?.policy?.requireNoFreezeAuthority ?? true,
  };

  const scoutData = await getSolanaScoutPools(params?.limit ?? 12);
  const rpcAuthorityMap = await getBatchMintSecurityInfo(
    scoutData.pools.map((p) => p.baseTokenAddress)
  );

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

    const authInfo = rpcAuthorityMap[pool.baseTokenAddress];
    const mintAuthorityStatus = authInfo
      ? authInfo.mintAuthority
        ? `Active (${authInfo.mintAuthority.slice(0, 6)}...)`
        : "Revoked (null)"
      : "Unverified";
    const freezeAuthorityStatus = authInfo
      ? authInfo.freezeAuthority
        ? `Active (${authInfo.freezeAuthority.slice(0, 6)}...)`
        : "Revoked (null)"
      : "Unverified";

    if (policy.requireNoFreezeAuthority && authInfo?.freezeAuthority) {
      blockedReasons.push(`Active SPL Freeze Authority (${authInfo.freezeAuthority.slice(0, 6)}...)`);
    }

    const verdict = blockedReasons.length === 0 ? "CLEARED" : "BLOCKED";
    const hasHighMove = pool.priceChange24hPct !== null && Math.abs(pool.priceChange24hPct) >= 25;
    const scoutTier =
      verdict === "BLOCKED"
        ? "REJECT"
        : authInfo?.mintAuthority || hasHighMove
        ? "WATCH"
        : "PASS";

    const poolSourceUrl = `https://www.geckoterminal.com/solana/pools/${pool.poolAddress}`;

    return {
      ...pool,
      verdict,
      scoutTier,
      mintAuthorityStatus,
      freezeAuthorityStatus,
      blockedReasons,
      receipts: [
        {
          id: `scout-liq-${idx}`,
          metric: `${pool.poolName} Liquidity`,
          value: formatUsd(pool.liquidityUsd),
          threshold: `>= ${formatUsd(policy.minLiquidityUsd)}`,
          passed: liquidityPassed,
          endpoint: scoutData.endpoint,
          sourceUrl: poolSourceUrl,
          fetchedAt: scoutData.fetchedAt,
          attribution: "Data by CoinGecko API",
        },
        {
          id: `scout-vol-${idx}`,
          metric: `${pool.poolName} 24h Volume`,
          value: formatUsd(pool.volume24hUsd),
          endpoint: scoutData.endpoint,
          sourceUrl: poolSourceUrl,
          fetchedAt: scoutData.fetchedAt,
          attribution: "Data by CoinGecko API",
        },
      ],
    };
  });

  const clearedCount = evaluatedPools.filter((p) => p.verdict === "CLEARED").length;
  const blockedCount = evaluatedPools.length - clearedCount;

  const brief = `Screened ${evaluatedPools.length} live Solana pools via CoinGecko Onchain API against ${formatUsd(policy.minLiquidityUsd)} liquidity floor: ${clearedCount} CLEARED, ${blockedCount} BLOCKED.`;

  return {
    pools: evaluatedPools,
    clearedCount,
    blockedCount,
    policy,
    brief,
    fetchedAt: scoutData.fetchedAt,
  };
}
