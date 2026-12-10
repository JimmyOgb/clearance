import { NextRequest, NextResponse } from "next/server";
import { PublicKey } from "@solana/web3.js";
import { SOLANA_ACTIONS_HEADERS } from "@/lib/actions-cors";
import { getJupiterOrder } from "@/lib/jupiter";
import { evaluateSwapPolicy } from "@/lib/policy-engine";
import { KNOWN_SOLANA_TOKENS, USDC_DECIMALS, USDC_MINT } from "@/lib/tokens";

export async function OPTIONS() {
  return new NextResponse(null, { status: 200, headers: SOLANA_ACTIONS_HEADERS });
}

export async function GET(req: NextRequest) {
  const { origin } = new URL(req.url);
  const appUrl = process.env.NEXT_PUBLIC_APP_URL || origin;
  const defaultToken = KNOWN_SOLANA_TOKENS[0].mint;

  const payload = {
    type: "action",
    icon: `${appUrl}/favicon.ico`,
    title: "Clearance — Autonomous Solana Policy Agent",
    description:
      "Pre-trade deterministic audit against live CoinGecko Onchain API & Jupiter Swap V2. Executes swap ONLY if policy verdict is CLEARED. Data by CoinGecko API.",
    label: "Run Clearance & Swap",
    links: {
      actions: [
        {
          type: "transaction",
          label: "Audit & Swap 10 USDC → SOL",
          href: `/api/actions/clear?token=${defaultToken}&amount=10`,
        },
        {
          type: "transaction",
          label: "Custom Clearance Swap",
          href: `/api/actions/clear?token={token}&amount={amount}`,
          parameters: [
            {
              name: "token",
              label: "Output Token Mint Address",
              required: true,
              type: "text",
            },
            {
              name: "amount",
              label: "USDC Amount",
              required: true,
              type: "number",
            },
          ],
        },
      ],
    },
  };

  return NextResponse.json(payload, { status: 200, headers: SOLANA_ACTIONS_HEADERS });
}

export async function POST(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const outputMint = (searchParams.get("token") || KNOWN_SOLANA_TOKENS[0].mint).trim();
    const amountUsd = Number(searchParams.get("amount") || "10");

    const body = (await req.json()) as { account?: string };
    const account = body.account?.trim();

    if (!account) {
      return NextResponse.json(
        { message: "Missing taker account public key" },
        { status: 400, headers: SOLANA_ACTIONS_HEADERS }
      );
    }

    try {
      new PublicKey(account);
      new PublicKey(outputMint);
    } catch {
      return NextResponse.json(
        { message: "Invalid Solana public key or token mint" },
        { status: 400, headers: SOLANA_ACTIONS_HEADERS }
      );
    }

    if (!Number.isFinite(amountUsd) || amountUsd <= 0) {
      return NextResponse.json(
        { message: "Amount must be a positive USDC number" },
        { status: 400, headers: SOLANA_ACTIONS_HEADERS }
      );
    }

    const evaluation = await evaluateSwapPolicy({
      outputMint,
      inputAmountUsd: amountUsd,
    });

    if (evaluation.verdict === "BLOCKED") {
      return NextResponse.json(
        {
          message: `BLOCKED by Clearance Policy: ${evaluation.blockedReasons.join(" | ")} (Data by CoinGecko API)`,
        },
        { status: 400, headers: SOLANA_ACTIONS_HEADERS }
      );
    }

    const usdcBaseUnits = String(Math.max(1, Math.round(amountUsd * 10 ** USDC_DECIMALS)));
    const order = await getJupiterOrder({
      inputMint: USDC_MINT,
      outputMint,
      amount: usdcBaseUnits,
      taker: account,
    });

    if (!order.data.transaction) {
      return NextResponse.json(
        {
          message:
            order.data.errorMessage ||
            "Policy CLEARED, but Jupiter Swap V2 did not return a signable transaction.",
        },
        { status: 400, headers: SOLANA_ACTIONS_HEADERS }
      );
    }

    return NextResponse.json(
      {
        type: "transaction",
        transaction: order.data.transaction,
        message: `CLEARED (${evaluation.tokenSymbol}): Deviation ${evaluation.deviationPct?.toFixed(3) ?? "N/A"}%, Liquidity $${Math.round(evaluation.liquidityUsd ?? 0).toLocaleString()}. Data by CoinGecko API.`,
      },
      { status: 200, headers: SOLANA_ACTIONS_HEADERS }
    );
  } catch (err) {
    return NextResponse.json(
      { message: err instanceof Error ? err.message : "Clearance Blink error" },
      { status: 500, headers: SOLANA_ACTIONS_HEADERS }
    );
  }
}
