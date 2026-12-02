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
