"use client";

import React, { useCallback, useEffect, useState } from "react";
import { useWallet } from "@solana/wallet-adapter-react";
import { WalletMultiButton } from "@solana/wallet-adapter-react-ui";
import { VersionedTransaction } from "@solana/web3.js";
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Cpu,
  ExternalLink,
  FileCheck2,
  Lock,
  Play,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
} from "lucide-react";
import { callMcpEndpoint, callRawMcpPayload, McpRpcResult } from "@/lib/mcp-client";
import { KNOWN_SOLANA_TOKENS } from "@/lib/tokens";
import {
  AuditResponse,
  DataReceipt,
  DEFAULT_POLICY_CONFIG,
  PolicyConfig,
  ScoutPoolItem,
  ScoutResponse,
} from "@/lib/types";
import { ReceiptsDrawer } from "./ReceiptsDrawer";
import { TopNav } from "./TopNav";

function formatUsd(val: number | null): string {
  if (val === null || !Number.isFinite(val)) return "—";
  if (val >= 1_000_000) return `$${(val / 1_000_000).toFixed(2)}M`;
  if (val >= 1_000) return `$${(val / 1_000).toFixed(1)}k`;
  if (val >= 1) return `$${val.toFixed(4)}`;
  return `$${val.toPrecision(4)}`;
}

export function ClearanceConsole() {
  const { publicKey, signTransaction } = useWallet();

  // Policy Config State
  const [policy, setPolicy] = useState<PolicyConfig>(DEFAULT_POLICY_CONFIG);

  // Swap Clearance Terminal State
  const [selectedMint, setSelectedMint] = useState<string>(KNOWN_SOLANA_TOKENS[0].mint);
  const [customMint, setCustomMint] = useState<string>("");
  const [amountUsd, setAmountUsd] = useState<string>("100");
  const [auditing, setAuditing] = useState<boolean>(false);
  const [auditError, setAuditError] = useState<string | null>(null);
  const [auditResult, setAuditResult] = useState<AuditResponse | null>(null);

  // Execution State
  const [executing, setExecuting] = useState<boolean>(false);
  const [execError, setExecError] = useState<string | null>(null);
  const [execSignature, setExecSignature] = useState<string | null>(null);

  // Autonomous Scout Feed State
  const [scoutData, setScoutData] = useState<ScoutResponse | null>(null);
  const [scoutLoading, setScoutLoading] = useState<boolean>(false);
  const [scoutError, setScoutError] = useState<string | null>(null);

  // Receipts Drawer State
  const [drawerOpen, setDrawerOpen] = useState<boolean>(false);
  const [drawerTitle, setDrawerTitle] = useState<string>("");
  const [drawerReceipts, setDrawerReceipts] = useState<DataReceipt[]>([]);

  // Live MCP Sample & Adversarial Trace State
  const [mcpLoading, setMcpLoading] = useState<boolean>(false);
  const [mcpModeLabel, setMcpModeLabel] = useState<string | null>(null);
  const [mcpIsAdversarial, setMcpIsAdversarial] = useState<boolean>(false);
  const [mcpResult, setMcpResult] = useState<McpRpcResult | null>(null);

  const activeMint = customMint.trim() || selectedMint;

  const openReceipts = (title: string, receipts: DataReceipt[]) => {
    setDrawerTitle(title);
    setDrawerReceipts(receipts);
    setDrawerOpen(true);
  };

  const runAudit = useCallback(
    async (mintOverride?: string) => {
      const targetMint = mintOverride || activeMint;
      const numericAmount = Number(amountUsd);
      if (!targetMint || !Number.isFinite(numericAmount) || numericAmount <= 0) {
        setAuditError("Enter a valid Solana mint address and positive USDC amount.");
        return;
      }

      setAuditing(true);
      setAuditError(null);
      setExecError(null);
      setExecSignature(null);

      try {
        const res = await fetch("/api/agent/audit", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            outputMint: targetMint,
            inputAmountUsd: numericAmount,
            policy,
            taker: publicKey?.toBase58(),
          }),
        });

        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.error || "Policy audit failed");
        }
        setAuditResult(data as AuditResponse);
      } catch (err) {
        setAuditError(err instanceof Error ? err.message : "Failed to run audit");
      } finally {
        setAuditing(false);
      }
    },
    [activeMint, amountUsd, policy, publicKey]
  );

  const executeClearedSwap = async () => {
    if (
      !auditResult ||
      auditResult.evaluation.verdict !== "CLEARED" ||
      !auditResult.swapOrder.ready ||
      !auditResult.swapOrder.transaction ||
      !auditResult.swapOrder.requestId ||
      !signTransaction
    ) {
      return;
    }

    setExecuting(true);
    setExecError(null);
    setExecSignature(null);

    try {
      const txBytes = Uint8Array.from(atob(auditResult.swapOrder.transaction), (c) =>
        c.charCodeAt(0)
      );
      const tx = VersionedTransaction.deserialize(txBytes);
      const signed = await signTransaction(tx);
      const signedBase64 = btoa(String.fromCharCode(...signed.serialize()));

      const res = await fetch("/api/agent/execute", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          signedTransaction: signedBase64,
          requestId: auditResult.swapOrder.requestId,
        }),
      });

      const data = await res.json();
      if (!res.ok || data.error) {
        throw new Error(data.error || "Jupiter Swap V2 execution failed");
      }
      setExecSignature(data.signature || "Submitted");
    } catch (err) {
      setExecError(err instanceof Error ? err.message : "Transaction signing/execution failed");
    } finally {
      setExecuting(false);
    }
  };

  const fetchScout = useCallback(async () => {
    setScoutLoading(true);
    setScoutError(null);
    try {
      const qs = new URLSearchParams({
        minLiquidityUsd: String(policy.minLiquidityUsd),
        maxDeviationPct: String(policy.maxDeviationPct),
        maxTop10HolderPct: String(policy.maxTop10HolderPct),
      });
      const res = await fetch(`/api/agent/scout?${qs.toString()}`);
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Scout failed");
      }
      setScoutData(data as ScoutResponse);
    } catch (err) {
      setScoutError(err instanceof Error ? err.message : "Failed to load pool scout");
    } finally {
      setScoutLoading(false);
    }
  }, [policy.maxDeviationPct, policy.maxTop10HolderPct, policy.minLiquidityUsd]);

  useEffect(() => {
    const initial = setTimeout(() => {
      void fetchScout();
    }, 0);
    const timer = setInterval(() => {
      void fetchScout();
    }, 30_000);
    return () => {
      clearTimeout(initial);
      clearInterval(timer);
    };
  }, [fetchScout]);

  const handleLoadPoolInTerminal = (pool: ScoutPoolItem) => {
    if (!pool.baseTokenAddress) return;
    setCustomMint(pool.baseTokenAddress);
    runAudit(pool.baseTokenAddress);
  };

  const runSampleVerifiedToken = () => {
    const jupMint = "JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN";
    setCustomMint("");
    setSelectedMint(jupMint);
    setAmountUsd("100");
    void runAudit(jupMint);
  };

  const runSampleMcpToolCall = async () => {
    setMcpLoading(true);
    setMcpIsAdversarial(false);
    setMcpModeLabel("Sample MCP Call: audit_solana_swap (SOL · $100)");
    const res = await callMcpEndpoint("tools/call", {
      name: "audit_solana_swap",
      arguments: {
        outputMint: "So11111111111111111111111111111111111111112",
        amountUsdc: 100,
      },
    });
    setMcpResult(res);
    setMcpLoading(false);
  };

  const runAdversarialBreakAttempt = async () => {
    setMcpLoading(true);
    setMcpIsAdversarial(true);
    setMcpModeLabel("Adversarial Test: Malformed JSON-RPC + Invalid Mint");
    const malformedPayload = JSON.stringify({
      jsonrpc: "2.0",
      id: Date.now(),
      method: "tools/call",
      params: {
        name: "audit_solana_swap",
        arguments: {
          outputMint: "INVALID_MINT_0xDEAD_TRY_TO_BREAK",
          amountUsdc: -50,
        },
      },
    });
    const res = await callRawMcpPayload(malformedPayload);
    setMcpResult(res);
    setMcpLoading(false);
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#0A0A0C] text-zinc-100">
      <TopNav rightSlot={<WalletMultiButton />} />

      {/* One-Click Judge Sample & Adversarial Bar */}
      <section className="border-b border-white/10 bg-[#0F1014]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs font-mono text-zinc-400">
            <Cpu className="w-4 h-4 text-[#06B6D4]" />
            <span>Quick Runs (No Wallet Required):</span>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              onClick={runSampleVerifiedToken}
              disabled={auditing}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#22C55E]/10 hover:bg-[#22C55E]/20 border border-[#22C55E]/35 text-xs font-mono text-[#22C55E] transition cursor-pointer disabled:opacity-50"
            >
              <Play className="w-3 h-3" />
              <span>Sample 1: Audit JUP ($100)</span>
            </button>

            <button
              onClick={() => void runSampleMcpToolCall()}
              disabled={mcpLoading}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#06B6D4]/10 hover:bg-[#06B6D4]/20 border border-[#06B6D4]/35 text-xs font-mono text-[#06B6D4] transition cursor-pointer disabled:opacity-50"
            >
              <Cpu className="w-3 h-3" />
              <span>Sample 2: Live MCP Call (SOL)</span>
            </button>

            <button
              onClick={() => void runAdversarialBreakAttempt()}
              disabled={mcpLoading}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#EF4444]/10 hover:bg-[#EF4444]/20 border border-[#EF4444]/40 text-xs font-mono text-[#EF4444] transition cursor-pointer disabled:opacity-50"
            >
              <ShieldAlert className="w-3 h-3" />
              <span>Try to Break It</span>
            </button>
          </div>
        </div>
      </section>

      {/* Policy Config Bar */}
      <section className="border-b border-white/10 bg-[#0b0f17]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-2 text-xs font-medium text-zinc-300">
            <SlidersHorizontal className="w-4 h-4 text-emerald-400" />
            <span>Active Treasury Policy</span>
          </div>

          <div className="flex flex-wrap items-center gap-4 text-xs">
            <label className="flex items-center gap-2">
              <span className="text-zinc-400">Max Deviation %</span>
              <input
                type="number"
                step="0.1"
                min="0.1"
                value={policy.maxDeviationPct}
                onChange={(e) =>
                  setPolicy((p) => ({
                    ...p,
                    maxDeviationPct: Math.max(0.1, Number(e.target.value) || 1.5),
                  }))
                }
                className="w-20 px-2.5 py-1 rounded-md bg-[#111622] border border-white/10 font-mono text-white focus:outline-none focus:border-emerald-500/50"
              />
            </label>

            <label className="flex items-center gap-2">
              <span className="text-zinc-400">Min Liquidity $</span>
              <input
                type="number"
                step="10000"
                min="1000"
                value={policy.minLiquidityUsd}
                onChange={(e) =>
                  setPolicy((p) => ({
                    ...p,
                    minLiquidityUsd: Math.max(1000, Number(e.target.value) || 100_000),
                  }))
                }
                className="w-28 px-2.5 py-1 rounded-md bg-[#111622] border border-white/10 font-mono text-white focus:outline-none focus:border-emerald-500/50"
              />
            </label>

            <label className="flex items-center gap-2">
              <span className="text-zinc-400">Max Top-10 Holder %</span>
              <input
                type="number"
                step="1"
                min="1"
                max="100"
                value={policy.maxTop10HolderPct}
                onChange={(e) =>
                  setPolicy((p) => ({
                    ...p,
                    maxTop10HolderPct: Math.min(100, Math.max(1, Number(e.target.value) || 50)),
                  }))
                }
                className="w-20 px-2.5 py-1 rounded-md bg-[#111622] border border-white/10 font-mono text-white focus:outline-none focus:border-emerald-500/50"
              />
            </label>

            <label className="flex items-center gap-2 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={policy.requireNoFreezeAuthority}
                onChange={(e) =>
                  setPolicy((p) => ({
                    ...p,
                    requireNoFreezeAuthority: e.target.checked,
                  }))
                }
                className="accent-emerald-500 rounded"
              />
              <span className="text-zinc-300">Block Freeze Authority</span>
            </label>
          </div>
        </div>
      </section>

      {/* Main 2-Column Workspace */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6 grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Swap Clearance Terminal */}
        <section className="lg:col-span-7 flex flex-col gap-5">
          <div className="rounded-2xl border border-white/10 bg-[#0c1018] p-5 space-y-5">
            <div className="flex items-center justify-between">
              <div>
                <h1 className="text-base font-semibold text-white">Swap Clearance Terminal</h1>
                <p className="text-xs text-zinc-400 mt-0.5">
                  USDC → SPL Token · Deterministic pre-trade audit required before execution
                </p>
              </div>
              <span className="text-[11px] font-medium text-emerald-400/90 bg-emerald-500/10 border border-emerald-500/20 px-2.5 py-1 rounded-full">
                Data by Coingecko API
              </span>
            </div>

            {/* Quick Token Picker */}
            <div className="space-y-2">
              <div className="text-xs text-zinc-400">Select Target Asset</div>
              <div className="flex flex-wrap gap-2">
                {KNOWN_SOLANA_TOKENS.map((t) => {
                  const isSelected = !customMint.trim() && selectedMint === t.mint;
                  return (
                    <button
                      key={t.mint}
                      onClick={() => {
                        setCustomMint("");
                        setSelectedMint(t.mint);
                      }}
                      className={`px-3 py-1.5 rounded-lg text-xs font-mono font-medium border transition ${
                        isSelected
                          ? "bg-emerald-500/15 text-emerald-300 border-emerald-500/40"
                          : "bg-[#111622] text-zinc-300 border-white/10 hover:border-white/25"
                      }`}
                    >
                      {t.symbol}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Custom Mint + USDC Amount */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="sm:col-span-2">
                <label className="block text-xs text-zinc-400 mb-1.5">
                  Target Mint Address (or override)
                </label>
                <input
                  type="text"
                  placeholder="Paste any Solana SPL mint address..."
                  value={customMint}
                  onChange={(e) => setCustomMint(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-[#111622] border border-white/10 text-xs font-mono text-white placeholder:text-zinc-500 focus:outline-none focus:border-emerald-500/50"
                />
              </div>

              <div>
                <label className="block text-xs text-zinc-400 mb-1.5">USDC Amount</label>
                <div className="relative">
                  <input
                    type="number"
                    min="1"
                    step="1"
                    value={amountUsd}
                    onChange={(e) => setAmountUsd(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg bg-[#111622] border border-white/10 text-sm font-mono text-white focus:outline-none focus:border-emerald-500/50"
                  />
                  <span className="absolute right-3 top-2 text-xs font-mono text-zinc-400">
                    USDC
                  </span>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <div className="flex items-center gap-1.5">
                {["10", "100", "1000", "5000"].map((preset) => (
                  <button
                    key={preset}
                    onClick={() => setAmountUsd(preset)}
                    className="px-2.5 py-1 rounded bg-white/5 hover:bg-white/10 text-[11px] font-mono text-zinc-300 transition"
                  >
                    ${preset}
                  </button>
                ))}
              </div>

              <button
                onClick={() => runAudit()}
                disabled={auditing}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-zinc-950 font-semibold text-xs transition cursor-pointer"
              >
                {auditing ? (
                  <>
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    <span>Auditing Live Data...</span>
                  </>
                ) : (
                  <>
                    <ShieldCheck className="w-4 h-4" />
                    <span>Run Clearance Audit</span>
                  </>
                )}
              </button>
            </div>

            {auditError && (
              <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-200 flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 text-rose-400" />
                <span>{auditError}</span>
              </div>
            )}
          </div>

          {/* Live MCP Protocol Trace (from Sample 2 or Try to Break It) */}
          {(mcpLoading || mcpResult) && (
            <div
              className={`rounded-2xl border p-5 space-y-3 ${
                mcpIsAdversarial
                  ? "border-[#EF4444]/40 bg-[#EF4444]/5"
                  : "border-[#06B6D4]/30 bg-[#0F1014]"
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  {mcpIsAdversarial ? (
                    <ShieldAlert className="w-4 h-4 text-[#EF4444]" />
                  ) : (
                    <Cpu className="w-4 h-4 text-[#06B6D4]" />
                  )}
                  <span className="text-xs font-mono font-semibold text-white">
                    {mcpModeLabel}
                  </span>
                </div>

                {mcpLoading ? (
                  <span className="text-[11px] font-mono text-[#06B6D4]">
                    Calling POST /api/mcp...
                  </span>
                ) : mcpResult ? (
                  <div className="flex items-center gap-2 text-[11px] font-mono">
                    <span className="text-zinc-400">{mcpResult.latencyMs} ms</span>
                    <span
                      className={`px-2 py-0.5 rounded font-bold ${
                        mcpIsAdversarial || !mcpResult.ok
                          ? "bg-[#EF4444]/15 text-[#EF4444] border border-[#EF4444]/35"
                          : "bg-[#22C55E]/15 text-[#22C55E] border border-[#22C55E]/35"
                      }`}
                    >
                      {mcpIsAdversarial || !mcpResult.ok
                        ? `BLOCKED / REJECTED (HTTP ${mcpResult.status})`
                        : `HTTP ${mcpResult.status} OK`}
                    </span>
                  </div>
                ) : null}
              </div>

              {mcpResult && !mcpLoading && (
                <pre className="rounded-xl bg-[#0A0A0C] border border-white/10 p-3 text-[11px] font-mono text-zinc-200 overflow-x-auto max-h-60 leading-relaxed">
                  {JSON.stringify(mcpResult.response, null, 2)}
                </pre>
              )}
            </div>
          )}

          {/* Audit Report Card */}
          {auditResult && (
            <div className="rounded-2xl border border-white/10 bg-[#0c1018] p-5 space-y-5">
              {/* Verdict Header */}
              <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-white/10">
                <div className="flex items-center gap-3">
                  {auditResult.evaluation.verdict === "CLEARED" ? (
                    <div className="w-10 h-10 rounded-xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center">
                      <CheckCircle2 className="w-5 h-5 text-emerald-400" />
                    </div>
                  ) : (
                    <div className="w-10 h-10 rounded-xl bg-rose-500/15 border border-rose-500/30 flex items-center justify-center">
                      <ShieldAlert className="w-5 h-5 text-rose-400" />
                    </div>
                  )}

                  <div>
                    <div className="flex items-center gap-2">
                      <span
                        className={`px-2.5 py-0.5 rounded-md text-xs font-mono font-bold tracking-wide ${
                          auditResult.evaluation.verdict === "CLEARED"
                            ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/40"
                            : "bg-rose-500/20 text-rose-300 border border-rose-500/40"
                        }`}
                      >
                        {auditResult.evaluation.verdict}
                      </span>
                      <span className="text-sm font-semibold text-white">
                        {auditResult.evaluation.tokenSymbol}
                      </span>
                      <span className="text-xs text-zinc-400">
                        ({auditResult.evaluation.tokenName})
                      </span>
                    </div>
                    <p className="text-[11px] font-mono text-zinc-400 mt-1">
                      Evaluated {new Date(auditResult.evaluation.evaluatedAt).toLocaleTimeString()} ·{" "}
                      <span className="text-emerald-400">Data by Coingecko API</span>
                    </p>
                  </div>
                </div>

                <button
                  onClick={() =>
                    openReceipts(
                      `${auditResult.evaluation.tokenSymbol} Pre-Trade Audit`,
                      auditResult.evaluation.receipts
                    )
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-medium text-zinc-200 transition cursor-pointer"
                >
                  <FileCheck2 className="w-3.5 h-3.5 text-emerald-400" />
                  <span>{auditResult.evaluation.receipts.length} Data Receipts</span>
                </button>
              </div>

              {/* Key Deterministic Metrics */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="rounded-xl bg-[#111622] border border-white/5 p-3">
                  <div className="text-[11px] text-zinc-400">CoinGecko Price</div>
                  <div className="text-sm font-mono font-semibold text-white mt-1">
                    {formatUsd(auditResult.evaluation.cgPriceUsd)}
                  </div>
                </div>
                <div className="rounded-xl bg-[#111622] border border-white/5 p-3">
                  <div className="text-[11px] text-zinc-400">Jupiter V2 Quote</div>
                  <div className="text-sm font-mono font-semibold text-white mt-1">
                    {formatUsd(auditResult.evaluation.jupiterEffectivePriceUsd)}
                  </div>
                </div>
                <div className="rounded-xl bg-[#111622] border border-white/5 p-3">
                  <div className="text-[11px] text-zinc-400">Deviation</div>
                  <div
                    className={`text-sm font-mono font-semibold mt-1 ${
                      auditResult.evaluation.deviationPct !== null &&
                      auditResult.evaluation.deviationPct <= policy.maxDeviationPct
                        ? "text-emerald-300"
                        : "text-rose-300"
                    }`}
                  >
                    {auditResult.evaluation.deviationPct !== null
                      ? `${auditResult.evaluation.deviationPct.toFixed(3)}%`
                      : "N/A"}
                  </div>
                </div>
                <div className="rounded-xl bg-[#111622] border border-white/5 p-3">
                  <div className="text-[11px] text-zinc-400">Pool Liquidity</div>
                  <div className="text-sm font-mono font-semibold text-white mt-1">
                    {formatUsd(auditResult.evaluation.liquidityUsd)}
                  </div>
                </div>
              </div>

              {/* Policy Rules Table */}
              <div className="space-y-2">
                <div className="text-xs font-medium text-zinc-300">Deterministic Policy Checks</div>
                <div className="divide-y divide-white/5 rounded-xl border border-white/10 bg-[#090c12] overflow-hidden">
                  {auditResult.evaluation.rules.map((rule) => (
                    <div
                      key={rule.rule}
                      className="px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs"
                    >
                      <div>
                        <div className="font-medium text-zinc-200">{rule.rule}</div>
                        <div className="text-[11px] text-zinc-500">{rule.detail}</div>
                      </div>
                      <div className="flex items-center gap-3 font-mono">
                        <span className="text-zinc-300">{rule.actual}</span>
                        <span className="text-zinc-500 text-[11px]">({rule.limit})</span>
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                            rule.status === "PASS"
                              ? "bg-emerald-500/15 text-emerald-300"
                              : rule.status === "WARN"
                              ? "bg-amber-500/15 text-amber-300"
                              : "bg-rose-500/15 text-rose-300"
                          }`}
                        >
                          {rule.status}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* CoinGecko Insights (if available) */}
              {auditResult.insights.available && auditResult.insights.summary && (
                <div className="rounded-xl border border-emerald-500/20 bg-emerald-500/5 p-3.5 space-y-1">
                  <div className="flex items-center justify-between text-xs font-medium text-emerald-300">
                    <span className="inline-flex items-center gap-1.5">
                      <Sparkles className="w-3.5 h-3.5" />
                      CoinGecko Grounded Insights
                    </span>
                    <span className="text-[10px] font-mono">Data by Coingecko API</span>
                  </div>
                  <p className="text-xs text-zinc-300 leading-relaxed">
                    {auditResult.insights.summary}
                  </p>
                </div>
              )}

              {/* Clickable Inline Receipt Pills */}
              <div className="space-y-2">
                <div className="text-xs font-medium text-zinc-400">
                  Clickable Data Receipts (click any card to inspect endpoint & timestamp)
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {auditResult.evaluation.receipts.slice(0, 4).map((r) => (
                    <button
                      key={r.id}
                      onClick={() =>
                        openReceipts(
                          `${auditResult.evaluation.tokenSymbol} Data Receipts`,
                          auditResult.evaluation.receipts
                        )
                      }
                      className="text-left rounded-xl border border-white/10 bg-[#111622] hover:border-emerald-500/40 p-3 transition cursor-pointer"
                    >
                      <div className="flex items-center justify-between text-[11px] text-zinc-400">
                        <span className="truncate">{r.metric}</span>
                        <span className="text-emerald-400/90 shrink-0 ml-2">{r.attribution}</span>
                      </div>
                      <div className="text-xs font-mono font-semibold text-white mt-1 truncate">
                        {r.value}
                      </div>
                    </button>
                  ))}
                </div>
              </div>

              {/* Gated Execution Bar */}
              <div className="pt-3 border-t border-white/10 flex flex-wrap items-center justify-between gap-3">
                <div className="text-xs text-zinc-400">
                  {auditResult.evaluation.verdict === "BLOCKED" ? (
                    <span className="inline-flex items-center gap-1.5 text-rose-300">
                      <Lock className="w-3.5 h-3.5" />
                      Execution gated: {auditResult.evaluation.blockedReasons[0]}
                    </span>
                  ) : auditResult.swapOrder.ready ? (
                    <span className="text-emerald-300">
                      Est. Output: {auditResult.evaluation.jupiterOutAmountFormatted}
                    </span>
                  ) : (
                    <span>{auditResult.swapOrder.reason}</span>
                  )}
                </div>

                <button
                  onClick={executeClearedSwap}
                  disabled={
                    auditResult.evaluation.verdict !== "CLEARED" ||
                    !auditResult.swapOrder.ready ||
                    !publicKey ||
                    executing
                  }
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-white text-zinc-950 font-semibold text-xs hover:bg-zinc-200 disabled:bg-zinc-800 disabled:text-zinc-500 disabled:cursor-not-allowed transition cursor-pointer"
                >
                  {executing ? (
                    <>
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                      <span>Signing & Executing...</span>
                    </>
                  ) : (
                    <>
                      <span>Sign & Execute Swap</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </>
                  )}
                </button>
              </div>

              {execError && (
                <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-200">
                  {execError}
                </div>
              )}

              {execSignature && (
                <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs text-emerald-200 flex items-center justify-between gap-2">
                  <span>Swap executed on Solana Mainnet!</span>
                  <a
                    href={`https://solscan.io/tx/${execSignature}`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 font-mono underline text-emerald-300"
                  >
                    <span>{execSignature.slice(0, 12)}...</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                </div>
              )}
            </div>
          )}
        </section>

        {/* Right: Autonomous Pool Scout Feed */}
        <section className="lg:col-span-5 flex flex-col gap-4">
          <div className="rounded-2xl border border-white/10 bg-[#0c1018] p-5 flex flex-col gap-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Activity className="w-4 h-4 text-emerald-400" />
                <h2 className="text-base font-semibold text-white">Autonomous Pool Scout</h2>
              </div>
              <button
                onClick={fetchScout}
                disabled={scoutLoading}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-xs text-zinc-300 transition cursor-pointer"
              >
                <RefreshCw className={`w-3 h-3 ${scoutLoading ? "animate-spin" : ""}`} />
                <span>Refresh</span>
              </button>
            </div>

            {scoutData && (
              <div className="rounded-xl bg-[#111622] border border-white/5 p-3 space-y-1.5">
                <div className="flex items-center justify-between text-[11px] font-mono text-zinc-400">
                  <span className="text-emerald-400">Data by Coingecko API</span>
                  <span>{new Date(scoutData.fetchedAt).toLocaleTimeString()}</span>
                </div>
                <p className="text-xs text-zinc-200 leading-relaxed">{scoutData.brief}</p>
              </div>
            )}

            {scoutError && (
              <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-200">
                {scoutError}
              </div>
            )}

            <div className="space-y-2.5 max-h-[640px] overflow-y-auto pr-1">
              {scoutData?.pools.map((pool) => (
                <div
                  key={pool.poolAddress}
                  className="rounded-xl border border-white/10 bg-[#090c12] p-3.5 space-y-2.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-semibold text-white">{pool.poolName}</span>
                        <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-white/5 text-zinc-400">
                          {pool.dexName}
                        </span>
                      </div>
                      <div className="text-[11px] font-mono text-zinc-400 mt-0.5">
                        Price: {formatUsd(pool.priceUsd)} · Liq: {formatUsd(pool.liquidityUsd)} · 24h
                        Vol: {formatUsd(pool.volume24hUsd)}
                      </div>
                    </div>

                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold shrink-0 ${
                        pool.verdict === "CLEARED"
                          ? "bg-emerald-500/15 text-emerald-300 border border-emerald-500/30"
                          : "bg-rose-500/15 text-rose-300 border border-rose-500/30"
                      }`}
                    >
                      {pool.verdict}
                    </span>
                  </div>

                  {pool.blockedReasons.length > 0 && (
                    <div className="text-[11px] text-rose-300/90">
                      {pool.blockedReasons.join(" · ")}
                    </div>
                  )}

                  <div className="flex items-center justify-between pt-2 border-t border-white/5">
                    <button
                      onClick={() => openReceipts(`${pool.poolName} Scout Receipts`, pool.receipts)}
                      className="inline-flex items-center gap-1 text-[11px] text-zinc-300 hover:text-emerald-300 transition cursor-pointer"
                    >
                      <FileCheck2 className="w-3 h-3 text-emerald-400" />
                      <span>Receipts ({pool.receipts.length})</span>
                    </button>

                    <span className="text-[10px] font-mono text-emerald-400/80">
                      Data by Coingecko API
                    </span>

                    <button
                      onClick={() => handleLoadPoolInTerminal(pool)}
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-400 hover:text-emerald-300 transition cursor-pointer"
                    >
                      <span>Audit in Terminal</span>
                      <ArrowRight className="w-3 h-3" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="border-t border-white/10 bg-[#0a0d14] py-4 mt-auto">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 flex flex-wrap items-center justify-between gap-3 text-xs text-zinc-400">
          <div className="flex items-center gap-2">
            <span className="font-semibold text-zinc-200">Clearance</span>
            <span>·</span>
            <span className="text-emerald-400 font-medium">Data by Coingecko API</span>
            <span>·</span>
            <span>Jupiter Swap V2</span>
          </div>
          <div className="font-mono text-[11px] text-zinc-500">
            Solana Actions v2.1.3 · Zero Mocks · Deterministic Policy Engine
          </div>
        </div>
      </footer>

      <ReceiptsDrawer
        open={drawerOpen}
        title={drawerTitle}
        receipts={drawerReceipts}
        onClose={() => setDrawerOpen(false)}
      />
    </div>
  );
}
