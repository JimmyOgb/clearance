"use client";

import React, { useCallback, useEffect, useState } from "react";
import { useWallet } from "@solana/wallet-adapter-react";
import { WalletMultiButton } from "@solana/wallet-adapter-react-ui";
import { VersionedTransaction } from "@solana/web3.js";
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  FileCheck2,
  Lock,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Zap,
} from "lucide-react";
import { buildCitedMemoText, buildScoutBriefMarkdown } from "@/lib/memo";
import { KNOWN_SOLANA_TOKENS } from "@/lib/tokens";
import {
  AuditResponse,
  DataReceipt,
  DEFAULT_POLICY_CONFIG,
  PolicyConfig,
  ScoutPoolItem,
  ScoutResponse,
} from "@/lib/types";
import { AgentInterceptionPanel } from "./AgentInterceptionPanel";
import { ReceiptsDrawer } from "./ReceiptsDrawer";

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

  // Copy states
  const [terminalMemoCopied, setTerminalMemoCopied] = useState<boolean>(false);
  const [scoutBriefCopied, setScoutBriefCopied] = useState<boolean>(false);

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

  const handleCopyTerminalMemo = async () => {
    if (!auditResult) return;
    const ev = auditResult.evaluation;
    const text = buildCitedMemoText({
      decision: ev.decision,
      verdict: ev.verdict,
      tokenSymbol: ev.tokenSymbol,
      tokenName: ev.tokenName,
      tokenAddress: ev.tokenAddress,
      inputAmountUsd: ev.inputAmountUsd,
      cgPriceUsd: ev.cgPriceUsd,
      liquidityUsd: ev.liquidityUsd,
      priceImpactBps: ev.priceImpactBps,
      deviationPct: ev.deviationPct,
      freezeAuthority: ev.freezeAuthority,
      mintAuthority: ev.mintAuthority,
      topPoolName: ev.topPoolName,
      blockedReasons: ev.blockedReasons,
      insights: auditResult.insights,
      citations: ev.citations,
      evaluatedAt: ev.evaluatedAt,
    });
    try {
      await navigator.clipboard.writeText(text);
      setTerminalMemoCopied(true);
      setTimeout(() => setTerminalMemoCopied(false), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleCopyScoutBrief = async () => {
    if (!scoutData) return;
    const briefMd = buildScoutBriefMarkdown(scoutData);
    try {
      await navigator.clipboard.writeText(briefMd);
      setScoutBriefCopied(true);
      setTimeout(() => setScoutBriefCopied(false), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#07090d] text-zinc-100">
      {/* Top Institutional Header */}
      <header className="border-b border-white/10 bg-[#0a0d14]/90 backdrop-blur-md sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center">
              <ShieldCheck className="w-5 h-5 text-emerald-400" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-semibold tracking-tight text-white text-base">
                  CLEARANCE
                </span>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-mono uppercase tracking-wider bg-emerald-500/10 text-emerald-300 border border-emerald-500/25">
                  Solana Policy Agent
                </span>
              </div>
              <p className="text-[11px] text-zinc-400 hidden sm:block">
                Deterministic Pre-Trade Audit · CoinGecko Onchain + Jupiter Swap V2
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <a
              href="/actions.json"
              target="_blank"
              rel="noreferrer"
              className="hidden md:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-mono bg-white/5 hover:bg-white/10 border border-white/10 text-zinc-300 transition"
            >
              <Zap className="w-3.5 h-3.5 text-amber-400" />
              <span>Blink /actions.json</span>
            </a>
            <WalletMultiButton />
          </div>
        </div>
      </header>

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
        <AgentInterceptionPanel scoutData={scoutData} />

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

              {/* Why Did It Move? (CoinGecko Insights / 24h Deltas) & Grounded Memo */}
              <div className="rounded-xl border border-emerald-500/20 bg-emerald-500/5 p-3.5 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-medium text-emerald-300">
                  <span className="inline-flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5" />
                    Why Did It Move? (CoinGecko Insights)
                  </span>
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] font-mono">Data by Coingecko API</span>
                    <button
                      onClick={handleCopyTerminalMemo}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-white/10 hover:bg-white/15 text-[10px] font-mono text-zinc-100 transition cursor-pointer"
                    >
                      {terminalMemoCopied ? (
                        <>
                          <Check className="w-3 h-3 text-emerald-400" />
                          <span>Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3 h-3" />
                          <span>Copy Cited Memo</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
                <p className="text-xs text-zinc-300 leading-relaxed">
                  {auditResult.insights.available && auditResult.insights.summary
                    ? auditResult.insights.summary
                    : "No live CoinGecko insights or 24h delta entry available for this mint."}
                </p>
                <div className="flex flex-wrap items-center gap-2 pt-0.5">
                  {auditResult.evaluation.citations?.poolUrl && (
                    <a
                      href={auditResult.evaluation.citations.poolUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-[10px] font-mono text-emerald-300 hover:underline"
                    >
                      <span>CG Pool</span>
                      <ExternalLink className="w-2.5 h-2.5" />
                    </a>
                  )}
                  {auditResult.evaluation.citations?.coingeckoUrl && (
                    <a
                      href={auditResult.evaluation.citations.coingeckoUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-[10px] font-mono text-emerald-300 hover:underline"
                    >
                      <span>CG Token</span>
                      <ExternalLink className="w-2.5 h-2.5" />
                    </a>
                  )}
                  {auditResult.evaluation.citations?.solscanUrl && (
                    <a
                      href={auditResult.evaluation.citations.solscanUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-[10px] font-mono text-zinc-300 hover:underline"
                    >
                      <span>Solscan Mint</span>
                      <ExternalLink className="w-2.5 h-2.5" />
                    </a>
                  )}
                </div>
              </div>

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
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Activity className="w-4 h-4 text-emerald-400" />
                <h2 className="text-base font-semibold text-white">Autonomous Pool Scout</h2>
              </div>
              <div className="flex items-center gap-2">
                {scoutData && (
                  <button
                    onClick={handleCopyScoutBrief}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-500/10 hover:bg-emerald-500/20 border border-emerald-500/30 text-xs text-emerald-300 transition cursor-pointer"
                  >
                    {scoutBriefCopied ? (
                      <>
                        <Check className="w-3 h-3" />
                        <span>Brief Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3 h-3" />
                        <span>Copy Telegram / Discord Brief</span>
                      </>
                    )}
                  </button>
                )}
                <button
                  onClick={fetchScout}
                  disabled={scoutLoading}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-xs text-zinc-300 transition cursor-pointer"
                >
                  <RefreshCw className={`w-3 h-3 ${scoutLoading ? "animate-spin" : ""}`} />
                  <span>Refresh</span>
                </button>
              </div>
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
                        Vol: {formatUsd(pool.volume24hUsd)} · Mint Auth: {pool.mintAuthorityStatus}
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold ${
                          pool.scoutTier === "PASS"
                            ? "bg-emerald-500/15 text-emerald-300 border border-emerald-500/30"
                            : pool.scoutTier === "WATCH"
                            ? "bg-amber-500/15 text-amber-300 border border-amber-500/30"
                            : "bg-rose-500/15 text-rose-300 border border-rose-500/30"
                        }`}
                      >
                        {pool.scoutTier}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold ${
                          pool.verdict === "CLEARED"
                            ? "bg-emerald-500/15 text-emerald-300 border border-emerald-500/30"
                            : "bg-rose-500/15 text-rose-300 border border-rose-500/30"
                        }`}
                      >
                        {pool.verdict}
                      </span>
                    </div>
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
