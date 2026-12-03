import { NextRequest, NextResponse } from "next/server";
import { screenSolanaPools } from "@/lib/policy-engine";
import { DEFAULT_POLICY_CONFIG } from "@/lib/types";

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

    const response = await screenSolanaPools({
      policy: {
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
      },
    });

    return NextResponse.json(response, {
      headers: {
        "Cache-Control": "public, s-maxage=30, stale-while-revalidate=60",
      },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Scout screening failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
