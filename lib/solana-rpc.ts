import { Connection, PublicKey } from "@solana/web3.js";
import { withTtlCache } from "./cache";

const DEFAULT_RPC = "https://api.mainnet-beta.solana.com";

export function getSolanaRpcUrl(): string {
  return process.env.SOLANA_RPC_URL || DEFAULT_RPC;
}

export interface MintSecurityInfo {
  validMint: boolean;
  decimals: number | null;
  freezeAuthority: string | null;
  mintAuthority: string | null;
  supply: string | null;
  error: string | null;
}

export async function getMintSecurityInfo(mintAddress: string): Promise<{
  data: MintSecurityInfo;
  fetchedAt: string;
  endpoint: string;
}> {
  const endpoint = getSolanaRpcUrl();

  const { data, fetchedAt } = await withTtlCache<MintSecurityInfo>(
    `rpc:mint:${mintAddress}`,
    60,
    async () => {
      try {
        const pubkey = new PublicKey(mintAddress);
        const connection = new Connection(endpoint, "confirmed");
        const info = await connection.getParsedAccountInfo(pubkey);

        if (!info.value || typeof info.value.data !== "object" || !("parsed" in info.value.data)) {
          return {
            validMint: false,
            decimals: null,
            freezeAuthority: null,
            mintAuthority: null,
            supply: null,
            error: "Account is not a parsed SPL Token mint",
          };
        }

        const parsedInfo = info.value.data.parsed?.info as
          | {
              decimals?: number;
              freezeAuthority?: string | null;
              mintAuthority?: string | null;
              supply?: string;
            }
          | undefined;

        return {
          validMint: true,
          decimals: typeof parsedInfo?.decimals === "number" ? parsedInfo.decimals : null,
          freezeAuthority: parsedInfo?.freezeAuthority ?? null,
          mintAuthority: parsedInfo?.mintAuthority ?? null,
          supply: parsedInfo?.supply ?? null,
          error: null,
        };
      } catch (err) {
        return {
          validMint: false,
          decimals: null,
          freezeAuthority: null,
          mintAuthority: null,
          supply: null,
          error: err instanceof Error ? err.message : "Solana RPC error",
        };
      }
    }
  );

  return { data, fetchedAt, endpoint: `${endpoint} (getParsedAccountInfo)` };
}

export async function getBatchMintSecurityInfo(
  mintAddresses: string[]
): Promise<Record<string, { freezeAuthority: string | null; mintAuthority: string | null }>> {
  const unique = Array.from(new Set(mintAddresses.filter(Boolean))).slice(0, 20);
  if (unique.length === 0) return {};

  const cacheKey = `rpc:batch:${unique.join(",")}`;
  const { data } = await withTtlCache<
    Record<string, { freezeAuthority: string | null; mintAuthority: string | null }>
  >(cacheKey, 60, async () => {
    const out: Record<string, { freezeAuthority: string | null; mintAuthority: string | null }> = {};
    try {
      const validPairs: Array<{ mint: string; pubkey: PublicKey }> = [];
      for (const mint of unique) {
        try {
          validPairs.push({ mint, pubkey: new PublicKey(mint) });
        } catch {
          // skip invalid public key
        }
      }
      if (validPairs.length === 0) return out;

      const connection = new Connection(getSolanaRpcUrl(), "confirmed");
      const res = await Promise.race([
        connection.getMultipleParsedAccounts(validPairs.map((p) => p.pubkey)),
        new Promise<null>((resolve) => setTimeout(() => resolve(null), 4500)),
      ]);

      if (!res) return out;

      validPairs.forEach((pair, idx) => {
        const acc = res.value[idx];
        if (acc && typeof acc.data === "object" && "parsed" in acc.data) {
          const parsedInfo = acc.data.parsed?.info as
            | { freezeAuthority?: string | null; mintAuthority?: string | null }
            | undefined;
          out[pair.mint] = {
            freezeAuthority: parsedInfo?.freezeAuthority ?? null,
            mintAuthority: parsedInfo?.mintAuthority ?? null,
          };
        }
      });
      return out;
    } catch {
      return out;
    }
  });

  return data;
}
