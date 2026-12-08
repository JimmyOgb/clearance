import { PublicKey } from "@solana/web3.js";
import { createMcpHandler } from "mcp-handler";
import { z } from "zod";
import { getCoinInsights } from "@/lib/coingecko";
import { evaluateSwapPolicy, screenSolanaPools } from "@/lib/policy-engine";

export const maxDuration = 60;

const CORS_HEADERS: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, DELETE, OPTIONS",
  "Access-Control-Allow-Headers":
    "Content-Type, Authorization, Mcp-Session-Id, Mcp-Protocol-Version, Accept",
  "Access-Control-Expose-Headers": "Mcp-Session-Id",
};

const mcpHandler = createMcpHandler(
  (server) => {
    server.registerTool(
      "audit_solana_swap",
      {
        title: "Audit Solana Swap",
        description:
          "Deterministically audit a Solana USDC-to-SPL token swap against live CoinGecko Onchain price, pool liquidity, top-10 holder concentration, Jupiter Swap V2 quote deviation, and Solana RPC freeze authority. Returns CLEARED or BLOCKED with timestamped Data Receipts and a signable Solana Blink URL when cleared.",
        inputSchema: z.object({
          outputMint: z
            .string()
            .describe(
              "Solana SPL token mint address (e.g., JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN)"
            ),
          amountUsdc: z
            .number()
            .positive()
            .default(100)
            .describe("Swap size in USDC"),
          maxDeviationPct: z
            .number()
            .positive()
            .optional()
            .describe("Max Jupiter vs CoinGecko quote deviation % (default 1.5)"),
          minLiquidityUsd: z
            .number()
            .nonnegative()
            .optional()
            .describe("Minimum Solana pool liquidity floor in USD (default 100000)"),
          maxTop10HolderPct: z
            .number()
            .min(1)
            .max(100)
            .optional()
            .describe(
              "Max top-10 holder concentration % for unverified/thin tokens (default 50)"
            ),
        }),
      },
      async ({
        outputMint,
        amountUsdc,
        maxDeviationPct,
        minLiquidityUsd,
        maxTop10HolderPct,
      }) => {
        const mint = outputMint.trim();
        try {
          new PublicKey(mint);
        } catch {
          return {
            isError: true,
            content: [
              {
                type: "text",
                text: JSON.stringify(
                  {
                    error: "Invalid Solana SPL token mint address",
                    outputMint: mint,
                  },
                  null,
                  2
                ),
              },
            ],
          };
        }

        const evaluation = await evaluateSwapPolicy({
          outputMint: mint,
          inputAmountUsd: amountUsdc,
          policy: {
            ...(maxDeviationPct !== undefined ? { maxDeviationPct } : {}),
            ...(minLiquidityUsd !== undefined ? { minLiquidityUsd } : {}),
            ...(maxTop10HolderPct !== undefined ? { maxTop10HolderPct } : {}),
          },
        });

        const insights = await getCoinInsights(evaluation.coingeckoCoinId, {
          tokenSymbol: evaluation.tokenSymbol,
          priceChange24hPct: evaluation.priceChange24hPct,
          volume24hUsd: evaluation.volume24hUsd,
          endpoint: evaluation.citations.cgPriceEndpoint,
          fetchedAt: evaluation.evaluatedAt,
        });

        const blinkUrl =
          evaluation.verdict === "CLEARED"
            ? `https://clearance-blue.vercel.app/api/actions/clear?token=${encodeURIComponent(
                mint
              )}&amount=${encodeURIComponent(String(amountUsdc))}`
            : null;

        const payload = {
          verdict: evaluation.verdict,
          decision: evaluation.decision,
          metrics: {
            tokenAddress: evaluation.tokenAddress,
            tokenSymbol: evaluation.tokenSymbol,
            tokenName: evaluation.tokenName,
            tokenDecimals: evaluation.tokenDecimals,
            coingeckoCoinId: evaluation.coingeckoCoinId,
            inputMint: evaluation.inputMint,
            inputAmountUsd: evaluation.inputAmountUsd,
            cgPriceUsd: evaluation.cgPriceUsd,
            jupiterEffectivePriceUsd: evaluation.jupiterEffectivePriceUsd,
            jupiterOutAmountFormatted: evaluation.jupiterOutAmountFormatted,
            deviationPct: evaluation.deviationPct,
            priceImpactBps: evaluation.priceImpactBps,
            priceChange24hPct: evaluation.priceChange24hPct,
            volume24hUsd: evaluation.volume24hUsd,
            liquidityUsd: evaluation.liquidityUsd,
            topPoolName: evaluation.topPoolName,
            topPoolAddress: evaluation.topPoolAddress,
            top10HolderPct: evaluation.top10HolderPct,
            freezeAuthority: evaluation.freezeAuthority,
            mintAuthority: evaluation.mintAuthority,
            rules: evaluation.rules,
            evaluatedAt: evaluation.evaluatedAt,
          },
          insights,
          citations: evaluation.citations,
          blockedReasons: evaluation.blockedReasons,
          receipts: evaluation.receipts,
          blinkUrl,
          attribution: "Data by Coingecko API",
        };

        return {
          content: [
            {
              type: "text",
              text: JSON.stringify(payload, null, 2),
            },
          ],
        };
      }
    );

    server.registerTool(
      "scout_solana_pools",
      {
        title: "Scout Solana Pools",
        description:
          "Autonomously screen live Solana DEX pools via CoinGecko Onchain API against a liquidity floor and return CLEARED/BLOCKED verdicts with timestamped Data Receipts.",
        inputSchema: z.object({
          minLiquidityUsd: z
            .number()
            .nonnegative()
            .optional()
            .describe("Minimum pool liquidity floor in USD (default 100000)"),
          limit: z
            .number()
            .int()
            .min(1)
            .max(20)
            .optional()
            .describe("Max number of pools to return (default 12)"),
        }),
      },
      async ({ minLiquidityUsd, limit }) => {
        const result = await screenSolanaPools({
          policy: {
            ...(minLiquidityUsd !== undefined ? { minLiquidityUsd } : {}),
          },
          limit: limit ?? 12,
        });

        const payload = {
          brief: result.brief,
          fetchedAt: result.fetchedAt,
          clearedCount: result.clearedCount,
          blockedCount: result.blockedCount,
          pools: result.pools,
          attribution: "Data by Coingecko API",
        };

        return {
          content: [
            {
              type: "text",
              text: JSON.stringify(payload, null, 2),
            },
          ],
        };
      }
    );
  },
  {
    serverInfo: {
      name: "clearance",
      version: "0.1.0",
    },
    telemetry: false,
  }
);

async function withCors(request: Request): Promise<Response> {
  const response = await mcpHandler(request);
  const headers = new Headers(response.headers);
  for (const [key, value] of Object.entries(CORS_HEADERS)) {
    headers.set(key, value);
  }
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

export async function GET(request: Request): Promise<Response> {
  return withCors(request);
}

export async function POST(request: Request): Promise<Response> {
  return withCors(request);
}

export async function DELETE(request: Request): Promise<Response> {
  return withCors(request);
}

export async function OPTIONS(): Promise<Response> {
  return new Response(null, {
    status: 204,
    headers: CORS_HEADERS,
  });
}
