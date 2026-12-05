"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  CheckCircle2,
  Cpu,
  Play,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Terminal,
} from "lucide-react";
import { callMcpEndpoint, McpRpcResult } from "@/lib/mcp-client";
import { TopNav } from "./TopNav";

type InspectorMode = "audit_solana_swap" | "tools/list";

function extractVerdict(response: unknown): "CLEARED" | "BLOCKED" | null {
  try {
    if (!response || typeof response !== "object") return null;
    const result = (response as { result?: { content?: Array<{ text?: string }> } }).result;
    const text = result?.content?.[0]?.text;
    if (!text) return null;
    const parsed = JSON.parse(text) as { verdict?: string };
    if (parsed.verdict === "CLEARED" || parsed.verdict === "BLOCKED") {
      return parsed.verdict;
    }
    return null;
  } catch {
    return null;
  }
}

export function LandingConsole() {
  const [mode, setMode] = useState<InspectorMode>("audit_solana_swap");
  const [loading, setLoading] = useState<boolean>(true);
  const [rpcResult, setRpcResult] = useState<McpRpcResult | null>(null);

  const runLiveCheck = useCallback(async (selectedMode: InspectorMode) => {
    setLoading(true);
    if (selectedMode === "tools/list") {
      const res = await callMcpEndpoint("tools/list", {});
      setRpcResult(res);
    } else {
      const res = await callMcpEndpoint("tools/call", {
        name: "audit_solana_swap",
        arguments: {
          outputMint: "JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN",
          amountUsdc: 100,
        },
      });
      setRpcResult(res);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    const t = setTimeout(() => {
      void runLiveCheck(mode);
    }, 0);
    return () => clearTimeout(t);
  }, [mode, runLiveCheck]);

  const verdict = rpcResult ? extractVerdict(rpcResult.response) : null;

  return (
    <div className="min-h-screen flex flex-col bg-[#0A0A0C] text-zinc-100">
      <TopNav />

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-10 sm:py-14 space-y-12">
        {/* Hero Section */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          <div className="lg:col-span-5 space-y-6 pt-2">
            {/* Eyebrow Pill */}
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#06B6D4]/10 border border-[#06B6D4]/30 text-[11px] font-mono uppercase tracking-wider text-[#06B6D4]">
              <span className="w-1.5 h-1.5 rounded-full bg-[#06B6D4] animate-pulse" />
              <span>LIVE MCP JSON-RPC 2.0 · POWERED BY COINGECKO API</span>
            </div>

            {/* Headline (7 words) */}
            <h1 className="text-3xl sm:text-4xl lg:text-[40px] font-semibold tracking-tight text-white leading-[1.12]">
              Pre-execution Solana swap clearance verified before signing.
            </h1>

            <p className="text-sm text-zinc-400 leading-relaxed max-w-lg">
              Every swap and autonomous agent call is deterministically screened against live
              CoinGecko Onchain liquidity, Jupiter Swap V2 quote deviation, holder concentration,
              and Solana freeze authority before execution.
            </p>

            {/* Dual CTA */}
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Link
                href="/app"
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#06B6D4] hover:bg-[#22D3EE] text-[#0A0A0C] font-mono font-semibold text-xs transition"
              >
                <Terminal className="w-4 h-4" />
                <span>Run Live Clearance — No Wallet</span>
              </Link>
              <Link
                href="/proof"
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#111216] hover:border-[#06B6D4]/50 border border-white/15 text-zinc-200 font-mono text-xs transition"
              >
                <span>Verify MCP &amp; Feed Proof →</span>
              </Link>
            </div>

            <div className="flex flex-wrap items-center gap-4 pt-2 text-[11px] font-mono text-zinc-500">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-[#22C55E]" />
                <span>CLEARED</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-[#EF4444]" />
                <span>BLOCKED</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-[#06B6D4]" />
                <span>ACTIVE RPC</span>
              </span>
              <span className="text-zinc-400">Data by CoinGecko API</span>
            </div>
          </div>

          {/* Hero Live Widget: MCP JSON-RPC 2.0 Inspector */}
          <div className="lg:col-span-7 rounded-2xl border border-white/10 bg-[#0F1014] overflow-hidden shadow-2xl">
            <div className="px-4 py-3 border-b border-white/10 bg-[#13151B] flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Cpu className="w-4 h-4 text-[#06B6D4]" />
                <span className="text-xs font-mono font-semibold text-white">
                  POST /api/mcp · Live JSON-RPC 2.0 Inspector
                </span>
              </div>

              <div className="flex items-center gap-2">
                <div className="flex items-center rounded-md bg-[#0A0A0C] border border-white/10 p-0.5 text-[11px] font-mono">
                  <button
                    onClick={() => setMode("audit_solana_swap")}
                    className={`px-2 py-0.5 rounded transition cursor-pointer ${
                      mode === "audit_solana_swap"
                        ? "bg-[#06B6D4]/20 text-[#06B6D4]"
                        : "text-zinc-400 hover:text-zinc-200"
                    }`}
                  >
                    audit_solana_swap
                  </button>
                  <button
                    onClick={() => setMode("tools/list")}
                    className={`px-2 py-0.5 rounded transition cursor-pointer ${
                      mode === "tools/list"
                        ? "bg-[#06B6D4]/20 text-[#06B6D4]"
                        : "text-zinc-400 hover:text-zinc-200"
                    }`}
                  >
                    tools/list
                  </button>
                </div>

                <button
                  onClick={() => void runLiveCheck(mode)}
                  disabled={loading}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#06B6D4]/15 hover:bg-[#06B6D4]/25 border border-[#06B6D4]/30 text-[11px] font-mono text-[#06B6D4] transition cursor-pointer disabled:opacity-50"
                >
                  {loading ? (
                    <RefreshCw className="w-3 h-3 animate-spin" />
                  ) : (
                    <Play className="w-3 h-3" />
                  )}
                  <span>{loading ? "Calling..." : "Execute"}</span>
                </button>
              </div>
            </div>

            {/* Status Strip */}
            <div className="px-4 py-2 border-b border-white/5 bg-[#0B0C10] flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono">
              <div className="flex items-center gap-3">
                <span
                  className={`inline-flex items-center gap-1.5 ${
                    loading
                      ? "text-[#06B6D4]"
                      : rpcResult?.ok
                      ? "text-[#22C55E]"
                      : "text-[#EF4444]"
                  }`}
                >
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${
                      loading
                        ? "bg-[#06B6D4] animate-pulse"
                        : rpcResult?.ok
                        ? "bg-[#22C55E]"
                        : "bg-[#EF4444]"
                    }`}
                  />
                  <span>
                    {loading
                      ? "DISPATCHING JSON-RPC"
                      : rpcResult?.ok
                      ? `HTTP ${rpcResult.status} OK`
                      : `FAILED (${rpcResult?.error ?? "ERROR"})`}
                  </span>
                </span>
                {rpcResult && !loading && (
                  <span className="text-zinc-500">{rpcResult.latencyMs} ms</span>
                )}
              </div>

              {verdict && !loading && (
                <span
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded font-bold ${
                    verdict === "CLEARED"
                      ? "bg-[#22C55E]/15 text-[#22C55E] border border-[#22C55E]/30"
                      : "bg-[#EF4444]/15 text-[#EF4444] border border-[#EF4444]/30"
                  }`}
                >
                  {verdict === "CLEARED" ? (
                    <CheckCircle2 className="w-3 h-3" />
                  ) : (
                    <ShieldAlert className="w-3 h-3" />
                  )}
                  <span>{verdict}</span>
                </span>
              )}
            </div>

            {/* Request / Response Split */}
            <div className="grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-white/10">
              <div className="p-4 space-y-2">
                <div className="text-[10px] font-mono uppercase tracking-wider text-zinc-500">
                  JSON-RPC 2.0 Request
                </div>
                <pre className="text-[11px] font-mono text-[#06B6D4] overflow-x-auto max-h-64 leading-relaxed">
                  {JSON.stringify(
                    rpcResult?.request ?? {
                      jsonrpc: "2.0",
                      method: mode === "tools/list" ? "tools/list" : "tools/call",
                      params:
                        mode === "tools/list"
                          ? {}
                          : {
                              name: "audit_solana_swap",
                              arguments: {
                                outputMint: "JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN",
                                amountUsdc: 100,
                              },
                            },
                    },
                    null,
                    2
                  )}
                </pre>
              </div>

              <div className="p-4 space-y-2 bg-[#0A0A0C]/60">
                <div className="text-[10px] font-mono uppercase tracking-wider text-zinc-500">
                  Live Endpoint Response
                </div>
                <pre className="text-[11px] font-mono text-zinc-200 overflow-x-auto max-h-64 leading-relaxed">
                  {loading
                    ? "// Awaiting live response from POST /api/mcp..."
                    : JSON.stringify(rpcResult?.response ?? { error: rpcResult?.error }, null, 2)}
                </pre>
              </div>
            </div>
          </div>
        </section>

        {/* Compact 3-Step Walkthrough (01 -> 03) */}
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-mono uppercase tracking-wider text-zinc-400">
              Deterministic Clearance Pipeline · 01 → 03
            </h2>
            <span className="text-xs font-mono text-zinc-500">Zero Mocks · Live Telemetry</span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {/* Step 01 */}
            <div className="rounded-xl border border-white/10 bg-[#0F1014] p-5 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-mono font-bold text-[#06B6D4]">01</span>
                <span className="px-2 py-0.5 rounded text-[10px] font-mono bg-[#06B6D4]/10 text-[#06B6D4] border border-[#06B6D4]/25">
                  MCP TOOL CALL
                </span>
              </div>
              <div className="text-sm font-semibold text-white">
                Agent invokes <code className="font-mono text-[#06B6D4]">audit_solana_swap</code>
              </div>
              <div className="rounded-lg bg-[#0A0A0C] border border-white/5 p-3 font-mono text-[11px] text-zinc-300 space-y-1">
                <div className="text-zinc-500">POST /api/mcp</div>
                <div>mint: JUPyiw...DvCN</div>
                <div>amountUsdc: 100</div>
              </div>
            </div>

            {/* Step 02 */}
            <div className="rounded-xl border border-white/10 bg-[#0F1014] p-5 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-mono font-bold text-[#06B6D4]">02</span>
                <span className="px-2 py-0.5 rounded text-[10px] font-mono bg-white/5 text-zinc-300 border border-white/10">
                  COINGECKO RISK CHECK
                </span>
              </div>
              <div className="text-sm font-semibold text-white">
                Live market, liquidity &amp; authority gates
              </div>
              <div className="rounded-lg bg-[#0A0A0C] border border-white/5 p-3 font-mono text-[11px] text-zinc-300 space-y-1">
                <div className="flex justify-between">
                  <span className="text-zinc-500">Pool Floor</span>
                  <span>&ge; $100,000</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-zinc-500">Jupiter vs CG Dev</span>
                  <span>&le; 1.50%</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-zinc-500">Freeze Authority</span>
                  <span>Revoked</span>
                </div>
              </div>
            </div>

            {/* Step 03 */}
            <div className="rounded-xl border border-white/10 bg-[#0F1014] p-5 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-mono font-bold text-[#22C55E]">03</span>
                <span className="px-2 py-0.5 rounded text-[10px] font-mono bg-[#22C55E]/10 text-[#22C55E] border border-[#22C55E]/25">
                  CLEARED / BLOCKED
                </span>
              </div>
              <div className="text-sm font-semibold text-white">
                Verdict + Timestamped Data Receipts
              </div>
              <div className="rounded-lg bg-[#0A0A0C] border border-white/5 p-3 font-mono text-[11px] space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-[#22C55E] inline-flex items-center gap-1">
                    <ShieldCheck className="w-3.5 h-3.5" /> CLEARED
                  </span>
                  <span className="text-zinc-400">Blink + Tx Unlocked</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-[#EF4444] inline-flex items-center gap-1">
                    <ShieldAlert className="w-3.5 h-3.5" /> BLOCKED
                  </span>
                  <span className="text-zinc-400">Execution Gated</span>
                </div>
              </div>
            </div>
          </div>

          <div className="flex justify-end">
            <Link
              href="/app"
              className="inline-flex items-center gap-1.5 text-xs font-mono text-[#06B6D4] hover:text-[#22D3EE] transition"
            >
              <span>Open Full Clearance Console</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        </section>
      </main>

      <footer className="border-t border-white/10 bg-[#0A0A0C] py-4 mt-auto">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 flex flex-wrap items-center justify-between gap-3 text-xs font-mono text-zinc-500">
          <div className="flex items-center gap-2">
            <span className="text-zinc-200 font-semibold">CLEARANCE</span>
            <span>·</span>
            <span className="text-[#22C55E]">Data by CoinGecko API</span>
            <span>·</span>
            <span>Jupiter Swap V2</span>
          </div>
          <div>MCP JSON-RPC 2.0 · Solana Actions v2.1.3</div>
        </div>
      </footer>
    </div>
  );
}
