# Clearance

**Live App:** [https://clearance-blue.vercel.app](https://clearance-blue.vercel.app)  
**Solana Blink / Actions:** [https://clearance-blue.vercel.app/actions.json](https://clearance-blue.vercel.app/actions.json)

**Clearance** is an autonomous Solana pre-trade & treasury policy agent built for the **CoinGecko × Superteam Long Tail Solana Hackathon (AI Agents Track)**.

> *AI Agents Track core question: "Does it act reliably on its own, and are its answers grounded in data?"*  
> Clearance never guesses, simulates, or hallucinates market numbers. Every price, liquidity floor, holder concentration, and mint security check is computed deterministically in TypeScript against live **CoinGecko Pro/Onchain API**, **Jupiter Swap V2**, and **Solana Mainnet RPC**, backed by clickable **Data Receipts** (`{ metric, value, endpoint, fetchedAt }`) and gated transaction assembly.

---

## Screenshots

### 1. Institutional Console (Policy Config Bar + Swap Clearance Terminal + Scout)
![Clearance Institutional Console](docs/screenshots/clearance-console.png)

### 2. `CLEARED` Pre-Trade Audit + Clickable Data Receipts Drawer
![Cleared Audit & Data Receipts](docs/screenshots/audit-cleared-receipts.png)

### 3. `BLOCKED` Audit Verdict with Failing Receipts
![Blocked Audit Verdict](docs/screenshots/audit-blocked.png)

### 4. Autonomous Pool Scout (Live Solana Pool Monitor)
![Autonomous Pool Scout](docs/screenshots/autonomous-scout.png)

---

## How to Use the Live App

1. **Configure Treasury Policy** in the top bar:
   - **Max Deviation %** (default `1.5%`) — max allowed spread between Jupiter Swap V2 effective execution price and CoinGecko Onchain reference price.
   - **Min Liquidity $** (default `$100,000`) — minimum aggregated Solana pool liquidity required.
   - **Max Top-10 Holder %** (default `50%`) — concentration cap for unverified / lower-liquidity tokens (verified CoinGecko blue-chips with `>= $500k` liquidity are surfaced as advisory `WARN` so DAO/CEX wallets do not cause false blocks).
   - **Block Freeze Authority** (default `ON`) — blocks SPL mints with an active on-chain freeze authority.
2. **Run a Pre-Trade Audit** in the **Swap Clearance Terminal**:
   - Pick a quick-select token (`SOL`, `JUP`, `BONK`, `WIF`, `JTO`, `PYTH`, `RAY`) or paste any Solana SPL mint address, enter a USDC amount, and click **Run Clearance Audit**.
   - Click any **Data Receipt** card (or **Data Receipts**) to inspect the exact API endpoint, timestamp, threshold, and `Data by Coingecko API` attribution.
3. **Execute Gated Swap** (Wallet Connected):
   - **Sign & Execute Swap** is unlocked **only** when the policy verdict is `CLEARED`. If `BLOCKED`, Jupiter `/swap/v2/order` is never assembled with a taker transaction.
4. **Monitor Live Pools** in the **Autonomous Pool Scout**:
   - Auto-refreshes every 30s against live Solana pools, displaying `CLEARED` / `BLOCKED` verdicts, receipts, and 1-click **Audit in Terminal**.

### Quick Judge Test Mints

| Asset | Mint Address | Expected Verdict | Why |
| :--- | :--- | :--- | :--- |
| **JUP** | `JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN` | `CLEARED` | 6 decimals, <1.5% deviation, >$3M liquidity, revoked freeze authority, CoinGecko-verified blue-chip |
| **BONK** | `DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263` | `CLEARED` | 5 on-chain decimals verified via Solana RPC, <1.5% deviation, >$600k liquidity |
| **Unlisted Mint** | `TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA` | `BLOCKED` | Missing CoinGecko price / Jupiter quote and `$0` pool liquidity |

---

## How CoinGecko API Is Used

All CoinGecko requests are proxied server-side (`lib/coingecko.ts`) using `COINGECKO_API_KEY` (`x-cg-pro-api-key`) with 15–60s TTL caching (`lib/cache.ts`):

- `GET /onchain/simple/networks/solana/token_price/{address}` — live USD reference price (15s cache).
- `GET /onchain/networks/solana/tokens/{address}/pools` — Solana DEX pool reserves and top pool breakdown (30s cache).
- `GET /onchain/networks/solana/tokens/{address}/info` — token metadata, CoinGecko ID (`coingecko_coin_id`), and verification status (60s cache).
- `GET /onchain/networks/solana/tokens/{address}/top_holders` — top-10 holder concentration percentage (60s cache).
- `GET /onchain/networks/solana/pools/megafilter` (with `/trending_pools` fallback) — autonomous pool screening in `/api/agent/scout` (30s cache).
- `GET /coins/{id}/insights` — grounded market context when available for the audited asset (60s cache).

Every agent report, Data Receipt card, Autonomous Pool Scout card, and footer displays **`Data by Coingecko API`**.

---

## How Solana Is Used

- **Solana Mainnet RPC (`@solana/web3.js`)**: `getParsedAccountInfo` verifies exact on-chain SPL mint `decimals`, `freezeAuthority`, and `mintAuthority` (`lib/solana-rpc.ts`).
- **Jupiter Swap V2 (`https://api.jup.ag/swap/v2`)**: `/order` provides live executable quotes for deviation math and assembles a signable `VersionedTransaction` **only** after `verdict === "CLEARED"`; `/execute` submits the wallet-signed transaction.
- **Solana Wallet Adapter**: `@solana/wallet-adapter-react`, `@solana/wallet-adapter-react-ui`, and `@solana/wallet-adapter-wallets` (Phantom, Solflare) for client-side signing.
- **Solana Actions / Blinks**: `/actions.json` and `/api/actions/clear` expose full Solana Actions v2.1.3 CORS headers (`X-Action-Version: 2.1.3`, `X-Blockchain-Ids: solana:5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp`).

---

## Local Setup

```bash
git clone https://github.com/JimmyOgb/clearance.git
cd clearance
npm install --legacy-peer-deps --ignore-scripts
cp .env.example .env.local
# Add your COINGECKO_API_KEY and JUPITER_API_KEY to .env.local
npm run dev
```

---

*Built from scratch for the CoinGecko × Superteam Long Tail Solana Hackathon (December 2026).*
