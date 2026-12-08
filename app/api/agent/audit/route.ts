import { NextRequest, NextResponse } from "next/server";
import { PublicKey } from "@solana/web3.js";
import { getCoinInsights } from "@/lib/coingecko";
import { getJupiterOrder } from "@/lib/jupiter";
import { evaluateSwapPolicy } from "@/lib/policy-engine";
import { USDC_DECIMALS, USDC_MINT } from "@/lib/tokens";
import { AuditResponse, PolicyConfig } from "@/lib/types";

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      outputMint?: string;
      inputAmountUsd?: number;
      policy?: Partial<PolicyConfig>;
      taker?: string;
    };

    const outputMint = body.outputMint?.trim();
    const inputAmountUsd = Number(body.inputAmountUsd ?? 100);

    if (!outputMint) {
      return NextResponse.json({ error: "outputMint is required" }, { status: 400 });
    }
    if (!Number.isFinite(inputAmountUsd) || inputAmountUsd <= 0) {
      return NextResponse.json({ error: "inputAmountUsd must be a positive number" }, { status: 400 });
    }

    try {
      new PublicKey(outputMint);
    } catch {
      return NextResponse.json({ error: "Invalid Solana mint address" }, { status: 400 });
    }

    const evaluation = await evaluateSwapPolicy({
      outputMint,
      inputAmountUsd,
      policy: body.policy,
    });

    const insights = await getCoinInsights(evaluation.coingeckoCoinId, {
      tokenSymbol: evaluation.tokenSymbol,
      priceChange24hPct: evaluation.priceChange24hPct,
      volume24hUsd: evaluation.volume24hUsd,
      endpoint: evaluation.citations.cgPriceEndpoint,
      fetchedAt: evaluation.evaluatedAt,
    });

    let swapOrder: AuditResponse["swapOrder"] = {
      ready: false,
      transaction: null,
      requestId: null,
      inAmount: null,
      outAmount: null,
      priceImpactPct: null,
      taker: body.taker ?? null,
      reason: null,
    };

    if (evaluation.verdict === "BLOCKED") {
      swapOrder.reason = `Execution gated: ${evaluation.blockedReasons.join("; ")}`;
    } else if (!body.taker) {
      swapOrder.reason = "Policy CLEARED. Connect a Solana wallet to assemble signable transaction.";
    } else {
      try {
        new PublicKey(body.taker);
        const usdcBaseUnits = String(Math.max(1, Math.round(inputAmountUsd * 10 ** USDC_DECIMALS)));
        const orderRes = await getJupiterOrder({
          inputMint: USDC_MINT,
          outputMint,
          amount: usdcBaseUnits,
          taker: body.taker,
        });

        if (orderRes.data.transaction && orderRes.data.requestId) {
          swapOrder = {
            ready: true,
            transaction: orderRes.data.transaction,
            requestId: orderRes.data.requestId,
            inAmount: orderRes.data.inAmount ?? usdcBaseUnits,
            outAmount: orderRes.data.outAmount ?? null,
            priceImpactPct: orderRes.data.priceImpactPct ?? null,
            taker: body.taker,
            reason: "Policy CLEARED. Signable Jupiter Swap V2 transaction assembled.",
          };
        } else {
          swapOrder.reason =
            orderRes.data.errorMessage || "Jupiter Swap V2 did not return a signable transaction.";
        }
      } catch (err) {
        swapOrder.reason =
          err instanceof Error ? err.message : "Failed to assemble Jupiter Swap V2 transaction.";
      }
    }

    const response: AuditResponse = {
      evaluation,
      insights,
      swapOrder,
    };

    return NextResponse.json(response);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Audit failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
