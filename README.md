# Clearance

[![Track](https://img.shields.io/badge/CoinGecko%20%C3%97%20Superteam%20Long%20Tail%20Solana%20Hackathon-AI%20Agents-38BDF8?style=for-the-badge)](#)
[![Live App](https://img.shields.io/badge/Live%20App-clearance--blue.vercel.app-0F172A?style=for-the-badge)](https://clearance-blue.vercel.app)
[![Demo Video](https://img.shields.io/badge/Watch%203--Min%20Demo-YouTube-FF0000?style=for-the-badge&logo=youtube)](https://youtu.be/UdL0YedqEfU)
[![MCP Endpoint](https://img.shields.io/badge/MCP-Stateless%20HTTP-8DC63F?style=for-the-badge)](https://clearance-blue.vercel.app/api/mcp)
[![Solana Blink](https://img.shields.io/badge/Solana%20Blink-actions.json%20v2.1.3-14F195?style=for-the-badge)](https://clearance-blue.vercel.app/actions.json)

*Deterministic pre-trade guardrails for Solana AI agents, exposed as a stateless MCP server (`/api/mcp`), web console, and Solana Blink that enforces live CoinGecko depth, holder, and freeze checks before Jupiter V2 executes.*

**[Live App](https://clearance-blue.vercel.app)** | **[▶ Watch 3-Min Demo Video](https://youtu.be/UdL0YedqEfU)** | **[Live MCP Endpoint](https://clearance-blue.vercel.app/api/mcp)** | **[Solana Blink (`actions.json`)](https://clearance-blue.vercel.app/actions.json)**

[![Watch 3-Minute Live Demo](https://img.youtube.com/vi/UdL0YedqEfU/maxresdefault.jpg)](https://youtu.be/UdL0YedqEfU)

**[▶ Watch 3-Minute Live Demo](https://youtu.be/UdL0YedqEfU)**

---

## Navigation & Routes

| Route | Purpose | Key Features |
| :--- | :--- | :--- |
| **`/`** | **Landing Console** | Live MCP JSON-RPC 2.0 inspector (`audit_solana_swap` & `tools/list`) + `01 → 03` deterministic pipeline walkthrough |
| **`/app`** | **Preloaded Clearance Workspace** | Wallet-optional console with 1-click samples (`Sample 1: Audit JUP ($100)`, `Sample 2: Live MCP Call (SOL)`) and adversarial **Try to Break It** button (`INVALID_MINT_0xDEAD_TRY_TO_BREAK`, `amountUsdc: -50`) demonstrating live rejection |
| **`/proof`** | **Wallet-Free Live Verifier** | Read-only verifier pinging `POST /api/mcp` (`tools/list`), `GET /api/agent/scout`, and `GET /actions.json` with live latency and `"Data by CoinGecko API"` attribution |
| **`/actions.json`** | **Solana Actions / Blinks Manifest** | Solana Actions v2.1.3 discovery manifest for `/api/actions/clear` |

---

## Why People Would Use This Next Week (Usefulness & Real-World Fit)

Most crypto AI agents are thin LLM wrappers that hallucinate token prices, ignore shallow pool depth, and blindly sign swaps that drain user or DAO treasuries. **Clearance** decouples deterministic financial policy math from execution so autonomous agents, trading bots, and treasury operators must pass live CoinGecko liquidity, quote-spread, holder-concentration, and on-chain freeze checks before a Jupiter Swap V2 transaction can even be assembled.

### Cache TTL Notes
- **Live CoinGecko Pro & Onchain Data:** Every `CLEARED` or `BLOCKED` verdict attaches timestamped Data Receipts backed by live pool reserves, spot prices, holder distributions, and token metadata.
- **Server-Side Key Proxying:** `COINGECKO_API_KEY` and `JUPITER_API_KEY` stay strictly server-side across `/api/mcp`, `/api/agent/*`, and `/api/actions/clear`.
- **TTL Edge & Server Caching:** `lib/cache.ts` enforces 15–60s TTL caching across CoinGecko, Jupiter, and Solana RPC calls to keep agent audits fast and deterministic.
- **Strict Input Validation & Physical Execution Gating:** Invalid mints or failed policy thresholds return `BLOCKED` (`swapOrderReady: false`) and refuse to build a Jupiter V2 transaction.
- **Stateless MCP + Solana Actions v2.1.3:** Ready for Claude, Cursor, any MCP-compatible agent, or Blink client with zero mocks.

---

## 60-Second Judge Verification Guide (Live Production First)

### 1. Test the Live Production Web Console (`https://clearance-blue.vercel.app`)
1. Open **[https://clearance-blue.vercel.app](https://clearance-blue.vercel.app)** (`/`) to inspect the live MCP JSON-RPC 2.0 request/response widget (`audit_solana_swap` & `tools/list`) and `01 → 03` pipeline walkthrough.
2. Open **[https://clearance-blue.vercel.app/proof](https://clearance-blue.vercel.app/proof)** (`/proof`) for wallet-free verification of `POST /api/mcp` (`tools/list`), `GET /api/agent/scout`, and `GET /actions.json` with live latency.
3. Open **[https://clearance-blue.vercel.app/app](https://clearance-blue.vercel.app/app)** (`/app`) to run the preloaded workspace (no wallet required):
   - **Sample 1: Audit JUP ($100)** — Confirms `CLEARED`, opens the **Data Receipts Drawer** to inspect all timestamped CoinGecko/Solana receipts, and shows the live Jupiter Swap V2 quote.
   - **Sample 2: Live MCP Call (SOL)** — Executes a live JSON-RPC 2.0 `tools/call` (`audit_solana_swap`) against `POST /api/mcp`.
   - **Try to Break It** — Sends an adversarial payload (`INVALID_MINT_0xDEAD_TRY_TO_BREAK`, `amountUsdc: -50`) to `POST /api/mcp` and demonstrates live rejection.
4. **Autonomous Pool Scout:** Inspect real-time CoinGecko Onchain Solana pools screened as `CLEARED` / `BLOCKED` against the liquidity floor.

### 2. Connect Any AI Agent via MCP
Add to your `.mcp.json` / `claude_desktop_config.json`:

```json
{
  "mcpServers": {
    "clearance": {
      "type": "http",
      "url": "https://clearance-blue.vercel.app/api/mcp"
    }
  }
}
```

Or register in one line with the Claude Code CLI:

```bash
claude mcp add --transport http clearance https://clearance-blue.vercel.app/api/mcp
```

### 3. Live `curl` Verification (MCP JSON-RPC 2.0 & Solana Blink)

1. **List exposed MCP tools (`tools/list`):**
   ```bash
   curl -s -X POST https://clearance-blue.vercel.app/api/mcp \
     -H "Content-Type: application/json" \
     -H "Accept: application/json, text/event-stream" \
     -d '{"jsonrpc":"2.0","id":1,"method":"tools/list","params":{}}'
   ```
2. **Run a live `audit_solana_swap` for `100` USDC → `JUP` (`JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN`):**
   ```bash
   curl -s -X POST https://clearance-blue.vercel.app/api/mcp \
     -H "Content-Type: application/json" \
     -H "Accept: application/json, text/event-stream" \
     -d '{"jsonrpc":"2.0","id":2,"method":"tools/call","params":{"name":"audit_solana_swap","arguments":{"outputMint":"JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN","amountUsdc":100}}}'
   ```
3. **Verify `/actions.json`:**
   ```bash
   curl -s https://clearance-blue.vercel.app/actions.json
   ```

---

## CoinGecko Data at Work (Architecture & Endpoints)

```mermaid
flowchart LR
    U["AI Agent (MCP) / Web Console / Blink"] -->|"POST /api/mcp, /api/agent/audit"| PE["Next.js Policy Engine + TTL Cache (lib/policy-engine.ts)"]
    PE -->|"Spot Price, Pools, Info, Holders, Insights"| CG["CoinGecko Pro & Onchain API"]
    PE -->|"Live Quote & Gated Tx"| JUP["Jupiter Swap V2 (/swap/v2/order, /execute)"]
    PE -->|"Mint Decimals & Freeze Authority"| RPC["Solana Mainnet RPC"]
    PE -->|"CLEARED -> Blink / Tx | BLOCKED -> Refused"| U
```

| Endpoint | Purpose in App | Cache TTL |
| :--- | :--- | :--- |
| `/onchain/simple/networks/solana/token_price/{address}` | Live USD reference price for deterministic quote-spread math | 15s |
| `/onchain/networks/solana/tokens/{address}/pools?page=1` | Aggregated Solana DEX pool reserves for liquidity floor checks | 30s |
| `/onchain/networks/solana/tokens/{address}/info` | Token metadata, `coingecko_coin_id`, and verification status | 60s |
| `/onchain/networks/solana/tokens/{address}/top_holders` | Top-10 holder concentration check (with blue-chip exemption) | 60s |
| `/onchain/networks/solana/pools/megafilter` + `/trending_pools` | Autonomous Pool Scout screening live Solana pools (`/api/agent/scout`) | 30s |
| `/coins/{id}/insights` | Grounded market context for audited tokens | 60s |

**Data by Coingecko API**

---

## Solana Integration

- **Jupiter Swap V2 (`/swap/v2/order` & `/execute`):** Quotes live execution spreads and builds a signable `VersionedTransaction` **only** when `verdict === "CLEARED"`.
- **Solana Mainnet RPC (`@solana/web3.js`):** `getParsedAccountInfo` reads authoritative on-chain SPL `decimals` (e.g., `5` for BONK, `6` for JUP) and inspects `freezeAuthority` / `mintAuthority` (`lib/solana-rpc.ts`).
- **Wallet Adapter:** `@solana/wallet-adapter-react` (Phantom, Solflare) for human-in-the-loop signing from the console.
- **Solana Actions & Blinks v2.1.3:** `/actions.json` and `/api/actions/clear` expose full Blink CORS headers (`X-Action-Version: 2.1.3`, `X-Blockchain-Ids: solana:5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp`).

---

## Screenshots

| Institutional Console & Policy Config | `CLEARED` Audit + Data Receipts |
| :---: | :---: |
| ![Clearance Institutional Console](docs/screenshots/clearance-console.png) | ![Cleared Audit & Data Receipts](docs/screenshots/audit-cleared-receipts.png) |

| `BLOCKED` Audit Verdict (Execution Gated) | Autonomous Pool Scout (Live 30s Monitor) |
| :---: | :---: |
| ![Blocked Audit Verdict](docs/screenshots/audit-blocked.png) | ![Autonomous Pool Scout](docs/screenshots/autonomous-scout.png) |

---

## Post-Hackathon Roadmap

- **Pre-Sign Transaction Simulation:** Run Solana RPC `simulateTransaction` on every `CLEARED` Jupiter V2 payload to verify exact post-swap token balance deltas before signing.
- **Per-Agent Daily Spend Caps:** Enforce stateful per-agent and per-mint USDC velocity limits for autonomous treasury delegations.
- **Multi-Sig Policy Approvals:** Require threshold sign-off when an agent requests a swap above a configurable notional or risk tier.

## Cache TTL Notes

Cache behavior in code: CoinGecko reads use 15–60 second in-process TTLs; Jupiter orders and Solana mint reads are cached for 15 and 60 seconds. Only the pool-scout response sets an explicit edge policy (s-maxage=30, stale-while-revalidate=60). Audit and MCP responses do not set those edge headers.

## Run Locally (Reproducible Setup)

~~~bash
git clone https://github.com/JimmyOgb/clearance.git
cd clearance
cp .env.example .env.local
npm install
npm run dev
~~~

| Environment variable | Purpose |
| --- | --- |
| COINGECKO_API_KEY | Server-side CoinGecko Pro authentication |
| JUPITER_API_KEY | Server-side Jupiter Swap V2 authentication |
| SOLANA_RPC_URL | Solana RPC endpoint for on-chain mint security reads |
