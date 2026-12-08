"use client";

import React, { useState } from "react";
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  ExternalLink,
  FileText,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Terminal,
  Zap,
} from "lucide-react";
import { buildCitedMemoText } from "@/lib/memo";
import { KNOWN_SOLANA_TOKENS } from "@/lib/tokens";
import {
  AgentDecision,
  AgentInsight,
  DataReceipt,
  EvidenceCitations,
  PolicyRuleEvaluation,
  ScoutResponse,
} from "@/lib/types";

interface McpAuditPayload {
  verdict: "CLEARED" | "BLOCKED";
  decision: AgentDecision;
  metrics: {
    tokenAddress: string;
    tokenSymbol: string;
    tokenName: string;
    tokenDecimals: number;
    coingeckoCoinId: string | null;
    inputMint: string;
    inputAmountUsd: number;
    cgPriceUsd: number | null;
    jupiterEffectivePriceUsd: number | null;
    jupiterOutAmountFormatted: string | null;
    deviationPct: number | null;
    priceImpactBps: number | null;
    priceChange24hPct: number | null;
    volume24hUsd: number | null;
    liquidityUsd: number | null;
    topPoolName: string | null;
    topPoolAddress: string | null;
    top10HolderPct: number | null;
    freezeAuthority: string | null;
    mintAuthority: string | null;
    rules: PolicyRuleEvaluation[];
    evaluatedAt: string;
  };
  insights: AgentInsight;
  citations: EvidenceCitations;
  blockedReasons: string[];
  receipts: DataReceipt[];
  blinkUrl: string | null;
  attribution?: string;
}

function formatUsd(val: number | null | undefined): string {
  if (val === null || val === undefined || !Number.isFinite(val)) return "—";
  if (val >= 1_000_000) return `$${(val / 1_000_000).toFixed(2)}M`;
  if (val >= 1_000) return `$${(val / 1_000).toFixed(1)}k`;
  if (val >= 1) return `$${val.toFixed(4)}`;
  return `$${val.toPrecision(4)}`;
}

function parseMcpResponseText(rawText: string, contentType: string): unknown {
  if (contentType.includes("text/event-stream") || rawText.includes("data:")) {
    const dataLines = rawText
      .split(/\r?\n/)
      .filter((line) => line.startsWith("data:"))
      .map((line) => line.slice(5).trim())
      .filter((line) => line && line !== "[DONE]");
    for (let i = dataLines.length - 1; i >= 0; i -= 1) {
      try {
        return JSON.parse(dataLines[i]);
      } catch {
        // continue searching previous data line
      }
    }
  }
  return JSON.parse(rawText);
}

interface AgentInterceptionPanelProps {
  scoutData: ScoutResponse | null;
}

export function AgentInterceptionPanel({ scoutData }: AgentInterceptionPanelProps) {
  const [loadingMode, setLoadingMode] = useState<"safe" | "risk" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<McpAuditPayload | null>(null);
  const [rawRequest, setRawRequest] = useState<string | null>(null);
  const [rawResponse, setRawResponse] = useState<string | null>(null);
  const [showRawProof, setShowRawProof] = useState<boolean>(false);
  const [memoCopied, setMemoCopied] = useState<boolean>(false);

  const runMcpAudit = async (mode: "safe" | "risk") => {
    setLoadingMode(mode);
    setError(null);
    setMemoCopied(false);

    const solMint = KNOWN_SOLANA_TOKENS[0].mint;
    const thinBlockedPool = scoutData?.pools.find(
      (p) => p.verdict === "BLOCKED" && p.baseTokenAddress && p.baseTokenAddress !== solMint
    );

    const toolArgs =
      mode === "safe"
        ? {
            outputMint: solMint,
            amountUsdc: 100,
          }
        : thinBlockedPool
        ? {
            outputMint: thinBlockedPool.baseTokenAddress,
            amountUsdc: 25000,
          }
        : {
            outputMint: "EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm",
            amountUsdc: 500000,
            maxDeviationPct: 0.5,
          };

    const rpcBody = {
      jsonrpc: "2.0",
      id: Date.now(),
      method: "tools/call",
      params: {
        name: "audit_solana_swap",
        arguments: toolArgs,
      },
    };

    const requestJson = JSON.stringify(rpcBody, null, 2);
    setRawRequest(requestJson);

    try {
      const res = await fetch("/api/mcp", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json, text/event-stream",
        },
        body: requestJson,
      });

      const text = await res.text();
      if (!res.ok) {
        setRawResponse(text);
        throw new Error(`MCP endpoint returned HTTP ${res.status}`);
      }

      const contentType = res.headers.get("content-type") || "";
      const rpcEnvelope = parseMcpResponseText(text, contentType) as {
        result?: {
          isError?: boolean;
          content?: Array<{ type: string; text?: string }>;
        };
        error?: { message?: string };
      };

      setRawResponse(JSON.stringify(rpcEnvelope, null, 2));

      if (rpcEnvelope.error) {
        throw new Error(rpcEnvelope.error.message || "MCP JSON-RPC error");
      }

      const contentText = rpcEnvelope.result?.content?.[0]?.text;
      if (!contentText) {
        throw new Error("MCP response missing tool content");
      }

      const parsedPayload = JSON.parse(contentText) as McpAuditPayload & { error?: string };
      if (rpcEnvelope.result?.isError || parsedPayload.error) {
        throw new Error(parsedPayload.error || "MCP audit_solana_swap returned an error");
      }

      setResult(parsedPayload);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to call /api/mcp");
    } finally {
      setLoadingMode(null);
    }
  };

  const handleCopyMemo = async () => {
    if (!result) return;
    const memoText = buildCitedMemoText({
      decision: result.decision,
      verdict: result.verdict,
      tokenSymbol: result.metrics.tokenSymbol,
      tokenName: result.metrics.tokenName,
      tokenAddress: result.metrics.tokenAddress,
      inputAmountUsd: result.metrics.inputAmountUsd,
      cgPriceUsd: result.metrics.cgPriceUsd,
      liquidityUsd: result.metrics.liquidityUsd,
      priceImpactBps: result.metrics.priceImpactBps,
      deviationPct: result.metrics.deviationPct,
      freezeAuthority: result.metrics.freezeAuthority,
      mintAuthority: result.metrics.mintAuthority,
      topPoolName: result.metrics.topPoolName,
      blockedReasons: result.blockedReasons,
      insights: result.insights,
      citations: result.citations,
      evaluatedAt: result.metrics.evaluatedAt,
    });
    try {
      await navigator.clipboard.writeText(memoText);
      setMemoCopied(true);
      setTimeout(() => setMemoCopied(false), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  const blinkHref = result
    ? `/api/actions/clear?token=${encodeURIComponent(result.metrics.tokenAddress)}&amount=${encodeURIComponent(String(result.metrics.inputAmountUsd))}`
    : `/api/actions/clear?token=${KNOWN_SOLANA_TOKENS[0].mint}&amount=10`;

  return (
    <section className="lg:col-span-12 rounded-2xl border border-white/10 bg-[#0c1018] p-4 sm:p-5 space-y-4">
      {/* Live Agent Interception Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-emerald-500/10 border border-emerald-500/25 flex items-center justify-center">
            <Terminal className="w-4 h-4 text-emerald-400" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-semibold text-white">Live Agent Interception</h2>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-mono bg-white/5 border border-white/10 text-zinc-300">
                POST /api/mcp · JSON-RPC 2.0
              </span>
            </div>
            <p className="text-[11px] text-zinc-400">
              Simulate autonomous agent pre-trade checks with live CoinGecko Onchain, Jupiter V2 &amp; Solana RPC receipts
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            onClick={() => runMcpAudit("safe")}
            disabled={loadingMode !== null}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-zinc-950 font-semibold text-xs transition cursor-pointer"
          >
            {loadingMode === "safe" ? (
              <RefreshCw className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <ShieldCheck className="w-3.5 h-3.5" />
            )}
            <span>Run Safe Swap Audit (SOL → USDC)</span>
          </button>

          <button
            onClick={() => runMcpAudit("risk")}
            disabled={loadingMode !== null}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 disabled:opacity-50 border border-rose-500/40 text-rose-200 font-semibold text-xs transition cursor-pointer"
          >
            {loadingMode === "risk" ? (
              <RefreshCw className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <ShieldAlert className="w-3.5 h-3.5 text-rose-400" />
            )}
            <span>Test High-Risk Interception</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-200 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0 text-rose-400" />
          <span>{error}</span>
        </div>
      )}

      {/* Visual Agent Decision Receipt */}
      {result && (
        <div className="rounded-xl border border-white/10 bg-[#090c12] p-4 space-y-4">
          {/* Receipt Header */}
          <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-white/10">
            <div className="flex items-center gap-3">
              {result.decision === "ALLOW" ? (
                <div className="w-9 h-9 rounded-lg bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center">
                  <CheckCircle2 className="w-5 h-5 text-emerald-400" />
                </div>
              ) : result.decision === "WARN" ? (
                <div className="w-9 h-9 rounded-lg bg-amber-500/15 border border-amber-500/30 flex items-center justify-center">
                  <AlertTriangle className="w-5 h-5 text-amber-400" />
                </div>
              ) : (
                <div className="w-9 h-9 rounded-lg bg-rose-500/15 border border-rose-500/30 flex items-center justify-center">
                  <ShieldAlert className="w-5 h-5 text-rose-400" />
                </div>
              )}

              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-medium text-zinc-400">Agent Decision Receipt:</span>
                  <span
                    className={`px-2.5 py-0.5 rounded-md text-xs font-mono font-bold tracking-wide border ${
                      result.decision === "ALLOW"
                        ? "bg-emerald-500/20 text-emerald-300 border-emerald-500/40"
                        : result.decision === "WARN"
                        ? "bg-amber-500/20 text-amber-300 border-amber-500/40"
                        : "bg-rose-500/20 text-rose-300 border-rose-500/40"
                    }`}
                  >
                    {result.decision}
                  </span>
                  <span className="text-sm font-semibold text-white">
                    {result.metrics.tokenSymbol}
                  </span>
                  <span className="text-xs text-zinc-400">
                    (${result.metrics.inputAmountUsd.toLocaleString()} USDC)
                  </span>
                </div>
                <p className="text-[11px] font-mono text-zinc-400 mt-0.5">
                  Mint: {result.metrics.tokenAddress} ·{" "}
                  {new Date(result.metrics.evaluatedAt).toLocaleTimeString()}
                </p>
              </div>
            </div>

            <span className="text-[11px] font-medium text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 px-2.5 py-1 rounded-full">
              Data by Coingecko API
            </span>
          </div>

          {/* 4 Cited Metric Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="rounded-xl bg-[#111622] border border-white/5 p-3 space-y-1.5">
              <div className="flex items-center justify-between text-[11px] text-zinc-400">
                <span>CoinGecko Ref Price</span>
                {result.citations.coingeckoUrl && (
                  <a
                    href={result.citations.coingeckoUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-emerald-400 hover:text-emerald-300 font-mono text-[10px]"
                  >
                    <span>CoinGecko</span>
                    <ExternalLink className="w-2.5 h-2.5" />
                  </a>
                )}
              </div>
              <div className="text-sm font-mono font-semibold text-white">
                {formatUsd(result.metrics.cgPriceUsd)}
              </div>
            </div>

            <div className="rounded-xl bg-[#111622] border border-white/5 p-3 space-y-1.5">
              <div className="flex items-center justify-between text-[11px] text-zinc-400">
                <span>Pool Liquidity</span>
                {(result.citations.poolUrl || result.citations.coingeckoUrl) && (
                  <a
                    href={result.citations.poolUrl ?? result.citations.coingeckoUrl ?? "#"}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-emerald-400 hover:text-emerald-300 font-mono text-[10px]"
                  >
                    <span>CG Onchain</span>
                    <ExternalLink className="w-2.5 h-2.5" />
                  </a>
                )}
              </div>
              <div className="text-sm font-mono font-semibold text-white">
                {formatUsd(result.metrics.liquidityUsd)}
              </div>
              {result.metrics.topPoolName && (
                <div className="text-[10px] text-zinc-400 truncate">
                  {result.metrics.topPoolName}
                </div>
              )}
            </div>

            <div className="rounded-xl bg-[#111622] border border-white/5 p-3 space-y-1.5">
              <div className="flex items-center justify-between text-[11px] text-zinc-400">
                <span>Price Impact / Spread</span>
                <span className="font-mono text-[10px] text-zinc-400">CG vs Jup V2</span>
              </div>
              <div
                className={`text-sm font-mono font-semibold ${
                  result.decision === "ALLOW"
                    ? "text-emerald-300"
                    : result.decision === "WARN"
                    ? "text-amber-300"
                    : "text-rose-300"
                }`}
              >
                {result.metrics.priceImpactBps !== null
                  ? `${result.metrics.priceImpactBps} bps (${result.metrics.deviationPct?.toFixed(3)}%)`
                  : "Unavailable"}
              </div>
            </div>

            <div className="rounded-xl bg-[#111622] border border-white/5 p-3 space-y-1.5">
              <div className="flex items-center justify-between text-[11px] text-zinc-400">
                <span>Authority Checks</span>
                <a
                  href={result.citations.solscanUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-emerald-400 hover:text-emerald-300 font-mono text-[10px]"
                >
                  <span>Solscan RPC</span>
                  <ExternalLink className="w-2.5 h-2.5" />
                </a>
              </div>
              <div className="text-xs font-mono font-semibold text-white">
                Freeze: {result.metrics.freezeAuthority ? "ACTIVE" : "Revoked (null)"}
              </div>
              <div className="text-[10px] font-mono text-zinc-400">
                Mint: {result.metrics.mintAuthority ? "ACTIVE" : "Revoked (null)"}
              </div>
            </div>
          </div>

          {/* Risk Triggers / Policy Outcome */}
          {result.blockedReasons.length > 0 ? (
            <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 space-y-1">
              <div className="text-xs font-semibold text-rose-300">
                Execution Halted — CoinGecko &amp; Policy Risk Triggers
              </div>
              <ul className="list-disc list-inside text-xs text-rose-200 space-y-0.5">
                {result.blockedReasons.map((reason) => (
                  <li key={reason}>{reason}</li>
                ))}
              </ul>
            </div>
          ) : (
            <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/5 px-3 py-2 text-xs text-emerald-300 flex items-center justify-between">
              <span>
                All deterministic CoinGecko depth, spread, and Solana RPC authority checks passed.
              </span>
              {result.metrics.jupiterOutAmountFormatted && (
                <span className="font-mono font-semibold">
                  Est. {result.metrics.jupiterOutAmountFormatted}
                </span>
              )}
            </div>
          )}

          {/* Why Did It Move? (CoinGecko Insights / 24h Deltas) + Grounded Due-Diligence Memo */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
            <div className="rounded-xl border border-white/10 bg-[#0c1018] p-3.5 space-y-2">
              <div className="flex items-center justify-between text-xs font-medium text-emerald-300">
                <span className="inline-flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5" />
                  Why Did It Move? (CoinGecko Insights)
                </span>
                <span className="text-[10px] font-mono text-emerald-400/90">
                  Data by Coingecko API
                </span>
              </div>
              <p className="text-xs text-zinc-300 leading-relaxed">
                {result.insights.available && result.insights.summary
                  ? result.insights.summary
                  : "No live CoinGecko insights or 24h delta entry available for this mint."}
              </p>
              {result.insights.endpoint && (
                <div className="text-[10px] font-mono text-zinc-500 truncate">
                  Source: {result.insights.endpoint}
                </div>
              )}
            </div>

            <div className="rounded-xl border border-white/10 bg-[#0c1018] p-3.5 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-200">
                  <FileText className="w-3.5 h-3.5 text-emerald-400" />
                  Grounded Due-Diligence Memo
                </span>
                <button
                  onClick={handleCopyMemo}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-white/5 hover:bg-white/10 border border-white/10 text-[11px] font-medium text-zinc-200 transition cursor-pointer"
                >
                  {memoCopied ? (
                    <>
                      <Check className="w-3 h-3 text-emerald-400" />
                      <span className="text-emerald-300">Copied Cited Memo</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3 h-3 text-emerald-400" />
                      <span>Copy Cited Memo</span>
                    </>
                  )}
                </button>
              </div>
              <div className="text-[11px] text-zinc-300 leading-relaxed space-y-1">
                <div>
                  <span className="font-mono text-zinc-400">Verdict:</span>{" "}
                  <span className="font-semibold text-white">{result.decision}</span> ({result.verdict}) ·{" "}
                  <span className="font-mono text-zinc-400">Liq:</span>{" "}
                  {formatUsd(result.metrics.liquidityUsd)} ·{" "}
                  <span className="font-mono text-zinc-400">Spread:</span>{" "}
                  {result.metrics.priceImpactBps !== null ? `${result.metrics.priceImpactBps} bps` : "N/A"}
                </div>
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  {result.citations.poolUrl && (
                    <a
                      href={result.citations.poolUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-500/10 border border-emerald-500/25 text-[10px] font-mono text-emerald-300 hover:bg-emerald-500/20"
                    >
                      <span>CG Pool</span>
                      <ExternalLink className="w-2.5 h-2.5" />
                    </a>
                  )}
                  {result.citations.coingeckoUrl && (
                    <a
                      href={result.citations.coingeckoUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-500/10 border border-emerald-500/25 text-[10px] font-mono text-emerald-300 hover:bg-emerald-500/20"
                    >
                      <span>CG Token</span>
                      <ExternalLink className="w-2.5 h-2.5" />
                    </a>
                  )}
                  <a
                    href={result.citations.solscanUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-white/5 border border-white/10 text-[10px] font-mono text-zinc-300 hover:bg-white/10"
                  >
                    <span>Solscan Mint</span>
                    <ExternalLink className="w-2.5 h-2.5" />
                  </a>
                </div>
              </div>
            </div>
          </div>

          {/* Bottom Proof & Blink Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-white/10">
            <button
              onClick={() => setShowRawProof((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-mono text-zinc-200 transition cursor-pointer"
            >
              {showRawProof ? (
                <ChevronUp className="w-3.5 h-3.5 text-emerald-400" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5 text-emerald-400" />
              )}
              <span>View Raw MCP JSON-RPC Proof</span>
            </button>

            <a
              href={blinkHref}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/35 text-xs font-mono text-amber-300 transition"
            >
              <Zap className="w-3.5 h-3.5" />
              <span>Open Live Solana Blink</span>
              <ExternalLink className="w-3 h-3" />
            </a>
          </div>

          {showRawProof && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 pt-2">
              <div className="rounded-lg border border-white/10 bg-[#05070b] p-3">
                <div className="text-[10px] font-mono uppercase tracking-wider text-zinc-400 mb-1.5">
                  MCP Request (POST /api/mcp)
                </div>
                <pre className="text-[11px] font-mono text-emerald-300/90 overflow-x-auto max-h-60">
                  {rawRequest}
                </pre>
              </div>
              <div className="rounded-lg border border-white/10 bg-[#05070b] p-3">
                <div className="text-[10px] font-mono uppercase tracking-wider text-zinc-400 mb-1.5">
                  MCP JSON-RPC 2.0 Response
                </div>
                <pre className="text-[11px] font-mono text-zinc-300 overflow-x-auto max-h-60">
                  {rawResponse}
                </pre>
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
