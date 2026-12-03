# Clearance

**Autonomous Solana Pre-Trade & Treasury Policy Agent — Grounded in Live CoinGecko & Jupiter V2 Data**

[![Next.js](https://img.shields.io/badge/Next.js-16-000000?style=flat-square&logo=next.js)](https://nextjs.org/)
[![Solana](https://img.shields.io/badge/Solana-Mainnet-14F195?style=flat-square&logo=solana&logoColor=black)](https://solana.com/)
[![CoinGecko Pro API](https://img.shields.io/badge/Data-CoinGecko%20Pro%20API-8DC63F?style=flat-square)](https://www.coingecko.com/en/api)
[![Jupiter Swap V2](https://img.shields.io/badge/Execution-Jupiter%20Swap%20V2-00D18C?style=flat-square)](https://station.jup.ag/)
[![Solana Blinks v2.1.3](https://img.shields.io/badge/Actions%20%2F%20Blinks-v2.1.3-38BDF8?style=flat-square)](https://solana.com/docs/advanced/actions)
[![Zero Mocks](https://img.shields.io/badge/Policy%20Math-Zero%20Mocks-10B981?style=flat-square)](#)
[![Watch Demo Video](https://img.shields.io/badge/YouTube-Watch%203--Minute%20Demo-FF0000?style=flat-square&logo=youtube)](https://youtu.be/UdL0YedqEfU)

- **Watch 3-Minute Demo Video:** [https://youtu.be/UdL0YedqEfU](https://youtu.be/UdL0YedqEfU) (1920×1080 @ 60fps narrated walkthrough)
- **Live App:** [https://clearance-blue.vercel.app](https://clearance-blue.vercel.app)
- **Solana Blink Manifest:** [https://clearance-blue.vercel.app/actions.json](https://clearance-blue.vercel.app/actions.json)
- **MCP Endpoint (Streamable HTTP):** [https://clearance-blue.vercel.app/api/mcp](https://clearance-blue.vercel.app/api/mcp)

![Clearance Institutional Console](docs/screenshots/clearance-console.png)

### Connect Any AI Agent via MCP

Clearance exposes a stateless **Model Context Protocol (MCP)** server at [`https://clearance-blue.vercel.app/api/mcp`](https://clearance-blue.vercel.app/api/mcp) so Claude, Cursor, or any autonomous AI agent can deterministically audit swaps and screen pools before signing on Solana.

#### 1. Connect in Claude Code / Cursor / MCP Clients (Streamable HTTP)

Add to your `.mcp.json` / `claude_desktop_config.json`:

```json
{
  "mcpServers": {
    "clearance": {
      "url": "https://clearance-blue.vercel.app/api/mcp"
    }
  }
}
```

Or register in one line with the Claude Code CLI:

```bash
claude mcp add --transport http clearance https://clearance-blue.vercel.app/api/mcp
```

**Exposed MCP Tools:**
- `audit_solana_swap(outputMint, amountUsdc, ...)` — returns `CLEARED` / `BLOCKED`, 6 timestamped CoinGecko/Solana Data Receipts, and a gated Solana Blink URL (`null` when blocked).
- `scout_solana_pools(minLiquidityUsd, limit)` — screens live Solana DEX pools via CoinGecko Onchain API against a liquidity floor.

#### 2. 5-Second `curl` Verification (JSON-RPC 2.0)

List exposed tools:

```bash
curl -s -X POST https://clearance-blue.vercel.app/api/mcp \
  -H "Content-Type: application/json" \
  -H "Accept: application/json, text/event-stream" \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/list","params":{}}'
```

Run a live `audit_solana_swap` for `100` USDC → `JUP` (`JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN`):

```bash
curl -s -X POST https://clearance-blue.vercel.app/api/mcp \
  -H "Content-Type: application/json" \
  -H "Accept: application/json, text/event-stream" \
  -d '{"jsonrpc":"2.0","id":2,"method":"tools/call","params":{"name":"audit_solana_swap","arguments":{"outputMint":"JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN","amountUsdc":100}}}'
```

---

## The Problem & Why Clearance Wins the AI Agents Lens

> **AI Agents Track Core Question:** *"Does it act reliably on its own, and are its answers grounded in data?"*

Most crypto "AI agents" are thin LLM chat wrappers that hallucinate token prices, ignore shallow pool depth, and blindly sign swaps that drain wallets or DAO treasuries.

**Clearance** solves this by decoupling **deterministic financial policy math** from execution:

1. **Deterministic Policy Engine (`lib/policy-engine.ts`):** Every swap is evaluated in TypeScript against hard treasury guardrails—quote spread %, pool liquidity floor, top-10 holder concentration, and on-chain SPL freeze authority—before any transaction can be built.
2. **Clickable Data Receipts:** Every verdict attaches timestamped **Data Receipts** (`{ metric, value, endpoint, fetchedAt, attribution }`) linking each claim to the exact CoinGecko, Jupiter V2, or Solana RPC endpoint.
3. **Gated Solana Execution:** If any rule fails, Clearance returns `BLOCKED` and **physically refuses** to assemble a Jupiter Swap V2 taker transaction (`swapOrder.ready = false`).

---

## 60-Second Judge Verification Guide (Zero Mocks)

Open **[https://clearance-blue.vercel.app](https://clearance-blue.vercel.app)** and run these 5 live checks directly in the browser or via `curl`:

1. **Test 1 — Blue-Chip Pass (6 Decimals):**
   - Select **JUP** (`JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN`), enter `100` USDC, and click **Run Clearance Audit**.
   - **Expected:** `CLEARED` with live CoinGecko vs. Jupiter V2 quote spread (`< 1.5%`), `$3.7M+` pool depth, `6` on-chain decimals verified, and **6 clickable Data Receipts**.
2. **Test 2 — 5-Decimal Scaling Pass:**
   - Select **BONK** (`DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263`), enter `100` USDC, and click **Run Clearance Audit**.
   - **Expected:** `CLEARED` — confirming 5-decimal SPL mint scaling from Solana Mainnet RPC produces an accurate live spread (`< 1.5%`).
3. **Test 3 — Deterministic Safety Block:**
   - Paste unlisted mint `TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA` into the custom mint field and click **Run Clearance Audit**.
   - **Expected:** `BLOCKED` (`swapOrderReady: false`) with exact failing receipts citing missing price oracle / Jupiter quote and `$0.00` liquidity.
4. **Test 4 — Autonomous Pool Scout:**
   - Observe the **Autonomous Pool Scout** panel on the right (auto-refreshes every 30s), screening live Solana pools via CoinGecko Onchain API with `CLEARED` / `BLOCKED` verdicts and UTC-timestamped receipts.
5. **Test 5 — Solana Blink / Actions v2.1.3:**
   - Inspect [https://clearance-blue.vercel.app/actions.json](https://clearance-blue.vercel.app/actions.json) and `OPTIONS /api/actions/clear` to confirm HTTP `200` with `Access-Control-Allow-Origin: *`, `X-Action-Version: 2.1.3`, and `X-Blockchain-Ids: solana:5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp`.

---

## System Architecture

```mermaid
flowchart LR
    U["User / Agent Intent (USDC -> SPL Mint)"] --> PE["Deterministic Policy Engine (TypeScript)"]
    PE --> CG["CoinGecko Pro & Onchain API (15-60s Cache)"]
    PE --> RPC["Solana Mainnet RPC (getParsedAccountInfo)"]
    PE --> JUP["Jupiter Swap V2 (/order Quote)"]
    CG --> R["Timestamped Data Receipts"]
    RPC --> R
    JUP --> R
    R --> V{"Policy Verdict"}
    V -- "CLEARED (All Rules Pass)" --> TX["Assemble Signable Jupiter V2 Tx / Solana Blink"]
    V -- "BLOCKED (Rule Failed)" --> STOP["Execution Refused (swapOrderReady: false)"]
```

---

## How CoinGecko API Is Used

All CoinGecko calls are server-side proxied in [`lib/coingecko.ts`](lib/coingecko.ts) with `x-cg-pro-api-key`, 15–60s TTL caching ([`lib/cache.ts`](lib/cache.ts)), zero client-side key exposure, and **`Data by Coingecko API`** attribution on every audit report, Data Receipt card, Autonomous Pool Scout card, and footer.

| Endpoint | Purpose | Cache TTL |
| :--- | :--- | :--- |
| `/onchain/simple/networks/solana/token_price/{address}` | Live USD reference price for deterministic quote deviation math | 15s |
| `/onchain/networks/solana/tokens/{address}/pools` | Aggregated Solana DEX pool reserves for liquidity floor enforcement | 30s |
| `/onchain/networks/solana/tokens/{address}/info` | Token metadata, CoinGecko ID (`coingecko_coin_id`), and verification status | 60s |
| `/onchain/networks/solana/tokens/{address}/top_holders` | Top-10 holder concentration check (with blue-chip DAO/CEX exemption `>= $500k`) | 60s |
| `/onchain/networks/solana/pools/megafilter` + `/trending_pools` | Autonomous Pool Scout screening live Solana pools (`/api/agent/scout`) | 30s |
| `/coins/{id}/insights` | Grounded market context when available for the audited token | 60s |

---

## How Solana Is Used

- **Solana Wallet Adapter:** `@solana/wallet-adapter-react`, `@solana/wallet-adapter-react-ui`, and `@solana/wallet-adapter-wallets` (Phantom, Solflare) for client-side transaction signing.
- **Solana Mainnet RPC (`@solana/web3.js`):** `getParsedAccountInfo` reads authoritative on-chain SPL mint `decimals` (e.g., `5` for BONK, `6` for JUP, `9` for SOL) and inspects `freezeAuthority` / `mintAuthority` (`lib/solana-rpc.ts`).
- **Jupiter Swap V2 (`https://api.jup.ag/swap/v2`):** `/order` supplies live executable quotes for spread calculation and assembles a signable `VersionedTransaction` **only** when `verdict === "CLEARED"`; `/execute` submits the wallet-signed transaction (`lib/jupiter.ts`).
- **Solana Actions & Blinks (`v2.1.3`):** [`app/actions.json/route.ts`](app/actions.json/route.ts) and [`app/api/actions/clear/route.ts`](app/api/actions/clear/route.ts) expose full Blink CORS headers (`X-Action-Version: 2.1.3`, `X-Blockchain-Ids: solana:5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp`).

---

## Visual Walkthrough

### 1. Institutional Console & Policy Config Bar
Configure max quote deviation %, minimum liquidity floor $, top-10 holder cap %, and freeze-authority blocking in real time.
![Clearance Institutional Console](docs/screenshots/clearance-console.png)

### 2. `CLEARED` Pre-Trade Audit + Clickable Data Receipts Drawer
Every metric opens a verifiable receipt card displaying the exact API endpoint, fetched timestamp, threshold, and `Data by Coingecko API` attribution.
![Cleared Audit & Data Receipts](docs/screenshots/audit-cleared-receipts.png)

### 3. `BLOCKED` Audit Verdict (Execution Gated)
Unlisted or illiquid mints are deterministically blocked before Jupiter Swap V2 transaction assembly, citing the exact failing receipts.
![Blocked Audit Verdict](docs/screenshots/audit-blocked.png)

### 4. Autonomous Pool Scout (Live 30s Monitor)
Screens live Solana pools against active treasury policy rules with `CLEARED` / `BLOCKED` verdicts and 1-click **Audit in Terminal**.
![Autonomous Pool Scout](docs/screenshots/autonomous-scout.png)

---

## Run Locally

```bash
git clone https://github.com/JimmyOgb/clearance.git
cd clearance
npm install --legacy-peer-deps --ignore-scripts
cp .env.example .env.local
# Add your COINGECKO_API_KEY and JUPITER_API_KEY to .env.local
npm run dev
```

---

### Built From Scratch
All application code, policy engine logic, Solana Actions endpoints, and motion-graphics video assets were built from scratch in December 2026 for the **CoinGecko × Superteam Long Tail Solana Hackathon (AI Agents Track)**.

**Data by Coingecko API**
