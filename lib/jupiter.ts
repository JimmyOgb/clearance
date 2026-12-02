import { withTtlCache } from "./cache";

const JUPITER_BASE = "https://api.jup.ag/swap/v2";

function getJupiterApiKey(): string {
  const key = process.env.JUPITER_API_KEY;
  if (!key) {
    throw new Error("JUPITER_API_KEY is not configured in server environment.");
  }
  return key;
}

export interface JupiterOrderParams {
  inputMint: string;
  outputMint: string;
  amount: string; // integer base units
  taker?: string;
}

export interface JupiterOrderResponse {
  inputMint?: string;
  outputMint?: string;
  inAmount?: string;
  outAmount?: string;
  priceImpactPct?: string;
  transaction?: string | null;
  requestId?: string;
  errorCode?: number;
  errorMessage?: string;
  slippageBps?: number;
}

export async function getJupiterOrder(params: JupiterOrderParams): Promise<{
  data: JupiterOrderResponse;
  fetchedAt: string;
  endpoint: string;
}> {
  const qs = new URLSearchParams({
    inputMint: params.inputMint,
    outputMint: params.outputMint,
    amount: params.amount,
  });
  if (params.taker) {
    qs.set("taker", params.taker);
  }

  const endpoint = `${JUPITER_BASE}/order?${qs.toString()}`;
  const cacheKey = `jup:order:${params.inputMint}:${params.outputMint}:${params.amount}:${params.taker ?? "quote"}`;

  const { data, fetchedAt } = await withTtlCache<JupiterOrderResponse>(
    cacheKey,
    15,
    async () => {
      const res = await fetch(endpoint, {
        headers: {
          "x-api-key": getJupiterApiKey(),
          Accept: "application/json",
        },
        cache: "no-store",
      });

      if (!res.ok) {
        const body = await res.text().catch(() => "");
        throw new Error(`Jupiter Swap V2 /order error ${res.status}: ${body.slice(0, 200)}`);
      }

      return (await res.json()) as JupiterOrderResponse;
    }
  );

  return { data, fetchedAt, endpoint: `${JUPITER_BASE}/order` };
}

export interface JupiterExecuteParams {
  signedTransaction: string;
  requestId: string;
}

export interface JupiterExecuteResponse {
  status: string;
  signature?: string;
  slot?: string;
  error?: string;
  code?: number;
}

export async function executeJupiterOrder(
  params: JupiterExecuteParams
): Promise<JupiterExecuteResponse> {
  const endpoint = `${JUPITER_BASE}/execute`;
  const res = await fetch(endpoint, {
    method: "POST",
    headers: {
      "x-api-key": getJupiterApiKey(),
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: JSON.stringify({
      signedTransaction: params.signedTransaction,
      requestId: params.requestId,
    }),
    cache: "no-store",
  });

  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new Error(`Jupiter Swap V2 /execute error ${res.status}: ${body.slice(0, 200)}`);
  }

  return (await res.json()) as JupiterExecuteResponse;
}
