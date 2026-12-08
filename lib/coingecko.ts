import { withTtlCache } from "./cache";

const CG_BASE = "https://pro-api.coingecko.com/api/v3";

function getApiKey(): string {
  const key = process.env.COINGECKO_API_KEY;
  if (!key) {
    throw new Error("COINGECKO_API_KEY is not configured in server environment.");
  }
  return key;
}

async function cgFetch<T>(path: string, ttlSeconds: number): Promise<{ data: T; fetchedAt: string; endpoint: string }> {
  const endpoint = `${CG_BASE}${path}`;
  const { data, fetchedAt } = await withTtlCache<T>(`cg:${path}`, ttlSeconds, async () => {
    const res = await fetch(endpoint, {
      headers: {
        "x-cg-pro-api-key": getApiKey(),
        Accept: "application/json",
      },
      cache: "no-store",
    });

    if (!res.ok) {
      const body = await res.text().catch(() => "");
      throw new Error(`CoinGecko API error ${res.status} on ${path}: ${body.slice(0, 200)}`);
    }

    return (await res.json()) as T;
  });

  return { data, fetchedAt, endpoint };
}

export interface CgSimplePriceResponse {
  data?: {
    attributes?: {
      token_prices?: Record<string, string | null>;
      h24_volume_usd?: Record<string, string | null>;
      h24_price_change_percentage?: Record<string, string | null>;
    };
  };
}

export async function getSolanaTokenPrice(address: string) {
  const path = `/onchain/simple/networks/solana/token_price/${encodeURIComponent(address)}?include_24hr_vol=true&include_24hr_price_change=true`;
  try {
    const res = await cgFetch<CgSimplePriceResponse>(path, 15);
    const attrs = res.data?.data?.attributes;
    const rawMap = attrs?.token_prices ?? {};
    const matchedKey =
      Object.keys(rawMap).find((k) => k.toLowerCase() === address.toLowerCase()) ?? address;
    const rawPrice = rawMap[matchedKey];
    const priceUsd = rawPrice !== null && rawPrice !== undefined ? Number(rawPrice) : null;

    const volMap = attrs?.h24_volume_usd ?? {};
    const rawVol = volMap[matchedKey];
    const volume24hUsd = rawVol !== null && rawVol !== undefined ? Number(rawVol) : null;

    const chgMap = attrs?.h24_price_change_percentage ?? {};
    const rawChg = chgMap[matchedKey];
    const priceChange24hPct = rawChg !== null && rawChg !== undefined ? Number(rawChg) : null;

    return {
      priceUsd: priceUsd !== null && Number.isFinite(priceUsd) ? priceUsd : null,
      volume24hUsd: volume24hUsd !== null && Number.isFinite(volume24hUsd) ? volume24hUsd : null,
      priceChange24hPct:
        priceChange24hPct !== null && Number.isFinite(priceChange24hPct)
          ? priceChange24hPct
          : null,
      fetchedAt: res.fetchedAt,
      endpoint: res.endpoint,
    };
  } catch {
    return {
      priceUsd: null,
      volume24hUsd: null,
      priceChange24hPct: null,
      fetchedAt: new Date().toISOString(),
      endpoint: `${CG_BASE}${path}`,
    };
  }
}

export interface CgPoolItem {
  id: string;
  attributes?: {
    name?: string;
    address?: string;
    reserve_in_usd?: string | number | null;
    volume_usd?: { h24?: string | number | null };
    base_token_price_usd?: string | number | null;
    price_change_percentage?: { h24?: string | number | null };
  };
  relationships?: {
    dex?: { data?: { id?: string } };
    base_token?: { data?: { id?: string } };
  };
}

export interface CgIncludedEntity {
  id: string;
  type: string;
  attributes?: {
    address?: string;
    name?: string;
    symbol?: string;
  };
}

export interface CgPoolsResponse {
  data?: CgPoolItem[];
  included?: CgIncludedEntity[];
}

export async function getSolanaTokenPools(address: string) {
  const path = `/onchain/networks/solana/tokens/${encodeURIComponent(address)}/pools?page=1`;
  try {
    const res = await cgFetch<CgPoolsResponse>(path, 30);
    const pools = res.data?.data ?? [];

    const parsed = pools
      .map((p) => {
        const chg = Number(p.attributes?.price_change_percentage?.h24 ?? NaN);
        return {
          address: p.attributes?.address ?? p.id.replace(/^solana_/, ""),
          name: p.attributes?.name ?? "Unknown Pool",
          dex: p.relationships?.dex?.data?.id ?? "solana-dex",
          reserveUsd: Number(p.attributes?.reserve_in_usd ?? 0) || 0,
          volume24hUsd: Number(p.attributes?.volume_usd?.h24 ?? 0) || 0,
          priceChange24hPct: Number.isFinite(chg) ? chg : null,
        };
      })
      .sort((a, b) => b.reserveUsd - a.reserveUsd);

    const totalTopPoolsLiquidityUsd = parsed.reduce((acc, p) => acc + p.reserveUsd, 0);
    const topPool = parsed[0] ?? null;

    return {
      pools: parsed,
      topPool,
      totalTopPoolsLiquidityUsd,
      fetchedAt: res.fetchedAt,
      endpoint: res.endpoint,
    };
  } catch {
    return {
      pools: [],
      topPool: null,
      totalTopPoolsLiquidityUsd: 0,
      fetchedAt: new Date().toISOString(),
      endpoint: `${CG_BASE}${path}`,
    };
  }
}

export interface CgTokenInfoResponse {
  data?: {
    attributes?: {
      address?: string;
      name?: string;
      symbol?: string;
      decimals?: number | null;
      coingecko_coin_id?: string | null;
      gt_score?: number | null;
    };
  };
}

export async function getSolanaTokenInfo(address: string) {
  const path = `/onchain/networks/solana/tokens/${encodeURIComponent(address)}/info`;
  try {
    const res = await cgFetch<CgTokenInfoResponse>(path, 60);
    const attrs = res.data?.data?.attributes;
    return {
      name: attrs?.name ?? null,
      symbol: attrs?.symbol ?? null,
      decimals: typeof attrs?.decimals === "number" ? attrs.decimals : null,
      coingeckoCoinId: attrs?.coingecko_coin_id ?? null,
      gtScore: typeof attrs?.gt_score === "number" ? attrs.gt_score : null,
      gtVerified: Boolean(attrs?.coingecko_coin_id),
      fetchedAt: res.fetchedAt,
      endpoint: res.endpoint,
    };
  } catch {
    return {
      name: null,
      symbol: null,
      decimals: null,
      coingeckoCoinId: null,
      gtScore: null,
      gtVerified: false,
      fetchedAt: new Date().toISOString(),
      endpoint: `${CG_BASE}${path}`,
    };
  }
}

interface CgHolderEntry {
  address?: string;
  percentage?: string | number | null;
  amount?: string | number | null;
  rank?: number;
}

interface CgTopHoldersResponse {
  data?:
    | {
        attributes?: {
          holders?: CgHolderEntry[];
          top_10_percentage?: string | number | null;
        };
      }
    | Array<{
        attributes?: CgHolderEntry;
      }>;
}

export async function getSolanaTopHolders(address: string) {
  const path = `/onchain/networks/solana/tokens/${encodeURIComponent(address)}/top_holders`;
  try {
    const res = await cgFetch<CgTopHoldersResponse>(path, 60);
    let top10Pct: number | null = null;
    let holderCount = 0;

    const rawData = res.data?.data;
    if (Array.isArray(rawData)) {
      const top10 = rawData.slice(0, 10);
      holderCount = rawData.length;
      const sum = top10.reduce((acc, item) => {
        const pct = Number(item.attributes?.percentage ?? 0);
        return acc + (Number.isFinite(pct) ? pct : 0);
      }, 0);
      if (top10.length > 0) {
        top10Pct = Number(sum.toFixed(2));
      }
    } else if (rawData?.attributes) {
      if (
        rawData.attributes.top_10_percentage !== null &&
        rawData.attributes.top_10_percentage !== undefined
      ) {
        const direct = Number(rawData.attributes.top_10_percentage);
        if (Number.isFinite(direct)) {
          top10Pct = Number(direct.toFixed(2));
        }
      }
      const holders = rawData.attributes.holders ?? [];
      holderCount = holders.length;
      if (top10Pct === null && holders.length > 0) {
        const sum = holders.slice(0, 10).reduce((acc, h) => {
          const pct = Number(h.percentage ?? 0);
          return acc + (Number.isFinite(pct) ? pct : 0);
        }, 0);
        top10Pct = Number(sum.toFixed(2));
      }
    }

    return {
      top10Pct,
      holderCount,
      fetchedAt: res.fetchedAt,
      endpoint: res.endpoint,
    };
  } catch {
    return {
      top10Pct: null,
      holderCount: 0,
      fetchedAt: new Date().toISOString(),
      endpoint: `${CG_BASE}${path}`,
    };
  }
}

function formatCompactUsd(val: number): string {
  if (val >= 1_000_000_000) return `$${(val / 1_000_000_000).toFixed(2)}B`;
  if (val >= 1_000_000) return `$${(val / 1_000_000).toFixed(2)}M`;
  if (val >= 1_000) return `$${(val / 1_000).toFixed(1)}k`;
  return `$${val.toFixed(2)}`;
}

export async function getCoinInsights(
  coingeckoCoinId: string | null,
  fallback?: {
    tokenSymbol?: string;
    priceChange24hPct?: number | null;
    volume24hUsd?: number | null;
    endpoint?: string | null;
    fetchedAt?: string | null;
  }
) {
  const priceChange24hPct = fallback?.priceChange24hPct ?? null;
  const volume24hUsd = fallback?.volume24hUsd ?? null;

  if (coingeckoCoinId) {
    const path = `/coins/${encodeURIComponent(coingeckoCoinId)}/insights`;
    try {
      const res = await cgFetch<Record<string, unknown>>(path, 60);
      const data = res.data;
      const summaryCandidate =
        (typeof data?.summary === "string" && data.summary) ||
        (typeof data?.description === "string" && data.description) ||
        (typeof (data?.data as Record<string, unknown> | undefined)?.summary === "string" &&
          ((data.data as Record<string, unknown>).summary as string)) ||
        null;

      if (summaryCandidate) {
        return {
          available: true,
          source: "coingecko_insights" as const,
          summary: summaryCandidate,
          priceChange24hPct,
          volume24hUsd,
          endpoint: res.endpoint,
          fetchedAt: res.fetchedAt,
        };
      }
    } catch {
      // Fall through to live 24h CoinGecko deltas if /insights is unavailable or unmapped
    }
  }

  if (priceChange24hPct !== null || (volume24hUsd !== null && volume24hUsd > 0)) {
    const parts: string[] = [];
    if (priceChange24hPct !== null) {
      const sign = priceChange24hPct >= 0 ? "+" : "";
      parts.push(`24h price change: ${sign}${priceChange24hPct.toFixed(2)}%`);
    }
    if (volume24hUsd !== null && volume24hUsd > 0) {
      parts.push(`24h onchain volume: ${formatCompactUsd(volume24hUsd)}`);
    }
    const label = fallback?.tokenSymbol ? `${fallback.tokenSymbol} ` : "";
    return {
      available: true,
      source: "coingecko_24h_deltas" as const,
      summary: `${label}live CoinGecko 24h market deltas — ${parts.join(" · ")} (/coins/{id}/insights not active on this mint/plan).`,
      priceChange24hPct,
      volume24hUsd,
      endpoint: fallback?.endpoint ?? null,
      fetchedAt: fallback?.fetchedAt ?? new Date().toISOString(),
    };
  }

  return {
    available: false,
    source: "unavailable" as const,
    summary: null,
    priceChange24hPct: null,
    volume24hUsd: null,
    endpoint: coingeckoCoinId ? `${CG_BASE}/coins/${encodeURIComponent(coingeckoCoinId)}/insights` : null,
    fetchedAt: null,
  };
}

export async function getSolanaScoutPools(limit = 12) {
  const safeLimit = Math.max(1, Math.min(20, Math.floor(limit)));
  const megafilterPath =
    "/onchain/networks/solana/pools/megafilter?include=base_token,dex&sort=h24_volume_usd_desc&page=1";
  const trendingPath =
    "/onchain/networks/solana/trending_pools?include=base_token,dex&page=1";

  let res: { data: CgPoolsResponse; fetchedAt: string; endpoint: string };
  try {
    res = await cgFetch<CgPoolsResponse>(megafilterPath, 30);
    if (!res.data?.data?.length) {
      res = await cgFetch<CgPoolsResponse>(trendingPath, 30);
    }
  } catch {
    res = await cgFetch<CgPoolsResponse>(trendingPath, 30);
  }

  const includedMap = new Map<string, CgIncludedEntity>();
  for (const inc of res.data?.included ?? []) {
    includedMap.set(inc.id, inc);
  }

  const pools = (res.data?.data ?? []).slice(0, safeLimit).map((p) => {
    const baseTokenId = p.relationships?.base_token?.data?.id ?? "";
    const baseEntity = includedMap.get(baseTokenId);
    const dexId = p.relationships?.dex?.data?.id ?? "";
    const dexEntity = includedMap.get(dexId);

    const baseAddress =
      baseEntity?.attributes?.address ?? baseTokenId.replace(/^solana_/, "");
    const poolName = p.attributes?.name ?? "Unknown Pool";
    const symbolFromName = poolName.split("/")[0]?.trim() || "TOKEN";

    const priceNum = Number(p.attributes?.base_token_price_usd ?? NaN);
    const changeNum = Number(p.attributes?.price_change_percentage?.h24 ?? NaN);

    return {
      poolAddress: p.attributes?.address ?? p.id.replace(/^solana_/, ""),
      poolName,
      dexName: dexEntity?.attributes?.name ?? dexId ?? "Solana DEX",
      baseTokenAddress: baseAddress,
      baseTokenSymbol: baseEntity?.attributes?.symbol ?? symbolFromName,
      baseTokenName: baseEntity?.attributes?.name ?? symbolFromName,
      priceUsd: Number.isFinite(priceNum) ? priceNum : null,
      liquidityUsd: Number(p.attributes?.reserve_in_usd ?? 0) || 0,
      volume24hUsd: Number(p.attributes?.volume_usd?.h24 ?? 0) || 0,
      priceChange24hPct: Number.isFinite(changeNum) ? changeNum : null,
    };
  });

  return {
    pools,
    fetchedAt: res.fetchedAt,
    endpoint: res.endpoint,
  };
}
