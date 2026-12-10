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
1. Open **[https://clearance-blue.vercel.app](https://clearance-blue.vercel.app)**.
2. **Cleared Swap Audit (`JUP`):** Enter `100` USDC → `JUP` (`JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN`) and click **Run Clearance Audit**. Confirm `CLEARED`, open the **Data Receipts Drawer** to inspect all 6 timestamped CoinGecko/Solana receipts, and verify the live Jupiter Swap V2 quote + gated Solana Blink link.
3. **5-Decimal Precision Check (`BONK`):** Run `BONK` (`DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263`) to confirm live Solana RPC decimal scaling and `CLEARED` verdict.
4. **Deterministic Safety Block (Unlisted Mint):** Paste `TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA` and run the audit. Confirm `BLOCKED` and that Clearance refuses to assemble a Jupiter transaction or Blink.
5. **Autonomous Pool Scout:** Scroll to the live **Autonomous Pool Scout** panel to inspect real-time CoinGecko Onchain Solana pools screened as `CLEARED` / `BLOCKED` against the liquidity floor.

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

## How Coingecko API Is Used

```mermaid
flowchart LR
    U["AI Agent (MCP) / Web Console / Blink"] -->|"POST /api/mcp, /api/agent/audit"| PE["Next.js Policy Engine + TTL Cache (lib/policy-engine.ts)"]
    PE -->|"Spot Price, Pools, Info, Holders, Insights"| CG["CoinGecko Pro & Onchain API"]
    PE -->|"Live Quote & Gated Tx"| JUP["Jupiter Swap V2 (/swap/v2/order, /execute)"]
    PE -->|"Mint Decimals & Freeze Authority"| RPC["Solana Mainnet RPC"]
    PE -->|"ALLOW/CLEARED -> Blink / Tx | BLOCK -> Refused"| U
```

| App Surface / Route | Source File(s) | CoinGecko Endpoints & Features Used |
| :--- | :--- | :--- |
| `POST /api/mcp` (`audit_solana_swap`, `scout_solana_pools`) | [app/api/mcp/route.ts](app/api/mcp/route.ts), [lib/policy-engine.ts](lib/policy-engine.ts), [lib/coingecko.ts](lib/coingecko.ts) | `/onchain/simple/networks/solana/token_price/{address}?include_24hr_vol=true&include_24hr_price_change=true`, `/onchain/networks/solana/tokens/{address}/pools`, `/tokens/{address}/info`, `/tokens/{address}/top_holders`, `/coins/{id}/insights` (with 24h delta fallback) — returns `ALLOW`/`WARN`/`BLOCK`, `priceImpactBps`, cited receipts, and gated Blink URL. |
| `POST /api/agent/audit` | [app/api/agent/audit/route.ts](app/api/agent/audit/route.ts), [lib/policy-engine.ts](lib/policy-engine.ts), [lib/coingecko.ts](lib/coingecko.ts) | Live CoinGecko Onchain spot price, 24h deltas, pool liquidity depth, top-10 holder concentration, and `coingecko_coin_id` verification before assembling a Jupiter Swap V2 transaction. |
| `GET /api/agent/scout` | [app/api/agent/scout/route.ts](app/api/agent/scout/route.ts), [lib/policy-engine.ts](lib/policy-engine.ts), [lib/coingecko.ts](lib/coingecko.ts) | `/onchain/networks/solana/pools/megafilter` + `/trending_pools` screening live Solana DEX pools into `PASS` / `WATCH` / `REJECT` tiers with Telegram/Discord markdown brief export ([lib/memo.ts](lib/memo.ts)). |
| `/insights` ("Why Did It Move?") | [lib/coingecko.ts](lib/coingecko.ts), [components/AgentInterceptionPanel.tsx](components/AgentInterceptionPanel.tsx), [components/ClearanceConsole.tsx](components/ClearanceConsole.tsx) | Calls `/coins/{id}/insights` for CoinGecko AI Coin Insights and degrades gracefully to live CoinGecko 24h volume & price-change deltas when `/insights` is unavailable for a long-tail mint or plan. |

**Data by CoinGecko API**

---

## How Solana Is Used

- **MCP Pre-Trade Swap Auditing (`POST /api/mcp`):** Stateless JSON-RPC 2.0 MCP server exposing `audit_solana_swap` and `scout_solana_pools` so autonomous agents can verify live CoinGecko pool depth, Jupiter Swap V2 quote deviation (`priceImpactBps`), and on-chain mint security before signing.
- **Solana Mainnet RPC Authority Checks (`lib/solana-rpc.ts`):** Uses `@solana/web3.js` `getParsedAccountInfo` and `getMultipleParsedAccounts` to read authoritative on-chain SPL `decimals` (e.g., `5` for BONK, `6` for JUP) and verify `freezeAuthority` and `mintAuthority` status across both single audits and batch pool scouting.
- **Jupiter Swap V2 (`/swap/v2/order` & `/execute`):** Quotes live execution spreads and builds a signable `VersionedTransaction` **only** when `verdict === "CLEARED"` (`ALLOW`).
- **Solana Actions & Blinks (`/actions.json`, `/api/actions/clear`):** Exposes Solana Actions v2.1.3 endpoints with full CORS headers (`X-Action-Version: 2.1.3`, `X-Blockchain-Ids: solana:5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp`) so cleared swaps can be executed directly as a Solana Blink while blocked swaps are rejected at the action layer.
- **Wallet Adapter:** `@solana/wallet-adapter-react` (Phantom, Solflare) for human-in-the-loop signing from the console.

---

## Screenshots

| Live Agent Interception Receipt (`ALLOW` + Cited Memo + MCP Proof) | Autonomous Pool Scout + Telegram / Discord Brief Export |
| :---: | :---: |
| ![Live Agent Interception Receipt](docs/screenshots/01-agent-interception-receipt.png) | ![Autonomous Pool Scout Brief](docs/screenshots/02-pool-scout-brief.png) |

| Live Solana Actions / Blink Flow (`/api/actions/clear`) | Institutional Console & Policy Config |
| :---: | :---: |
| ![Solana Actions Blink Flow](docs/screenshots/03-blink-action-flow.png) | ![Clearance Institutional Console](docs/screenshots/clearance-console.png) |

---

## Post-Hackathon Roadmap

- **Pre-Sign Transaction Simulation:** Run Solana RPC `simulateTransaction` on every `CLEARED` Jupiter V2 payload to verify exact post-swap token balance deltas before signing.
- **Per-Agent Daily Spend Caps:** Enforce stateful per-agent and per-mint USDC velocity limits for autonomous treasury delegations.
- **Multi-Sig Policy Approvals:** Require threshold sign-off when an agent requests a swap above a configurable notional or risk tier.

## Cache TTL Notes

Cache behavior in code: CoinGecko reads use 15–60 second in-process TTLs; Jupiter orders and Solana mint reads are cached for 15 and 60 seconds. Only the pool-scout response sets an explicit edge policy (s-maxage=30, stale-while-revalidate=60). Audit and MCP responses do not set those edge headers.

## What's Next & Sustainability

- **Post-Hackathon Roadmap:** Add automated unit tests for `policy-engine.ts`, support custom multi-sig / DAO treasury rule sets, and package the `/api/mcp` policy gate as a drop-in SDK for major Solana agent frameworks.
- **Sustainable Business Model (Zero-Incentive Fit):** B2B per-policy-check metering and monthly guarded-wallet tiers for agent builders, trading teams, and DAO treasuries—selling derived `ALLOW / BLOCK` verdicts and auditable decision receipts (not raw CoinGecko data pass-throughs) to protect capital and stay aligned with commercial API licensing.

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
