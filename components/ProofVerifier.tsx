"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Activity,
  CheckCircle2,
  Cpu,
  RefreshCw,
  ShieldAlert,
  Terminal,
  Zap,
} from "lucide-react";
import { callMcpEndpoint, McpRpcResult } from "@/lib/mcp-client";
import { ScoutResponse } from "@/lib/types";
import { TopNav } from "./TopNav";

type CheckStatus = "checking" | "live" | "verified" | "failed";

interface EndpointCheckState {
  status: CheckStatus;
  latencyMs: number | null;
  httpStatus: number | null;
  checkedAt: string | null;
  error?: string;
}

function StatusBadge({ status }: { status: CheckStatus }) {
  if (status === "checking") {
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-mono uppercase bg-[#06B6D4]/15 text-[#06B6D4] border border-[#06B6D4]/30">
        <RefreshCw className="w-3 h-3 animate-spin" />
        <span>checking</span>
      </span>
    );
  }
  if (status === "live" || status === "verified") {
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-mono uppercase font-bold bg-[#22C55E]/15 text-[#22C55E] border border-[#22C55E]/35">
        <CheckCircle2 className="w-3 h-3" />
        <span>{status}</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-mono uppercase font-bold bg-[#EF4444]/15 text-[#EF4444] border border-[#EF4444]/35">
      <ShieldAlert className="w-3 h-3" />
      <span>failed</span>
    </span>
  );
}

export function ProofVerifier() {
  const [mcpCheck, setMcpCheck] = useState<EndpointCheckState>({
    status: "checking",
    latencyMs: null,
    httpStatus: null,
    checkedAt: null,
  });
  const [mcpRpcResult, setMcpRpcResult] = useState<McpRpcResult | null>(null);

  const [cgCheck, setCgCheck] = useState<EndpointCheckState>({
    status: "checking",
    latencyMs: null,
    httpStatus: null,
    checkedAt: null,
  });
  const [scoutSample, setScoutSample] = useState<ScoutResponse | null>(null);

  const [actionsCheck, setActionsCheck] = useState<EndpointCheckState>({
    status: "checking",
    latencyMs: null,
    httpStatus: null,
    checkedAt: null,
  });

  const runAllChecks = useCallback(async () => {
    setMcpCheck((prev) => ({ ...prev, status: "checking", error: undefined }));
    setCgCheck((prev) => ({ ...prev, status: "checking", error: undefined }));
    setActionsCheck((prev) => ({ ...prev, status: "checking", error: undefined }));

    // 1. Live MCP JSON-RPC 2.0 tools/list
    const mcpPromise = callMcpEndpoint("tools/list", {}).then((res) => {
      setMcpRpcResult(res);
      const hasTools =
        res.ok &&
        Boolean(
          (res.response as { result?: { tools?: unknown[] } } | null)?.result?.tools?.length
        );
      setMcpCheck({
        status: res.ok && hasTools ? "verified" : res.ok ? "live" : "failed",
        latencyMs: res.latencyMs,
        httpStatus: res.status,
        checkedAt: new Date().toISOString(),
        error: res.error,
      });
    });

    // 2. Live CoinGecko API feed via /api/agent/scout
    const cgStarted = performance.now();
    const cgPromise = fetch("/api/agent/scout?minLiquidityUsd=100000")
      .then(async (res) => {
        const latencyMs = Math.round(performance.now() - cgStarted);
        const data = (await res.json()) as ScoutResponse & { error?: string };
        if (!res.ok || data.error) {
          throw new Error(data.error || `HTTP ${res.status}`);
        }
        setScoutSample(data);
        setCgCheck({
          status: Array.isArray(data.pools) && data.pools.length > 0 ? "live" : "verified",
          latencyMs,
          httpStatus: res.status,
          checkedAt: data.fetchedAt || new Date().toISOString(),
        });
      })
      .catch((err) => {
        const latencyMs = Math.round(performance.now() - cgStarted);
        setCgCheck({
          status: "failed",
          latencyMs,
          httpStatus: null,
          checkedAt: new Date().toISOString(),
          error: err instanceof Error ? err.message : "CoinGecko feed check failed",
        });
      });

    // 3. Solana Actions /actions.json
    const actStarted = performance.now();
    const actPromise = fetch("/actions.json")
      .then(async (res) => {
        const latencyMs = Math.round(performance.now() - actStarted);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        await res.json();
        setActionsCheck({
          status: "verified",
          latencyMs,
          httpStatus: res.status,
          checkedAt: new Date().toISOString(),
        });
      })
      .catch((err) => {
        const latencyMs = Math.round(performance.now() - actStarted);
        setActionsCheck({
          status: "failed",
          latencyMs,
          httpStatus: null,
          checkedAt: new Date().toISOString(),
          error: err instanceof Error ? err.message : "Actions manifest failed",
        });
      });

    await Promise.all([mcpPromise, cgPromise, actPromise]);
  }, []);

  useEffect(() => {
    const t = setTimeout(() => {
      void runAllChecks();
    }, 0);
    return () => clearTimeout(t);
  }, [runAllChecks]);

  const registeredTools =
    (
      mcpRpcResult?.response as {
        result?: { tools?: Array<{ name: string; title?: string; description?: string }> };
      } | null
    )?.result?.tools ?? [];

  return (
    <div className="min-h-screen flex flex-col bg-[#0A0A0C] text-zinc-100">
      <TopNav />

      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-10 space-y-8">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-6">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-2 px-2.5 py-0.5 rounded-full bg-[#06B6D4]/10 border border-[#06B6D4]/30 text-[11px] font-mono text-[#06B6D4]">
              <span>WALLET-FREE READ-ONLY VERIFIER</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-white">
              Live MCP &amp; Market Feed Proof
            </h1>
            <p className="text-xs sm:text-sm text-zinc-400">
              Real-time protocol health, JSON-RPC 2.0 tool discovery, and live CoinGecko Onchain API
              latency. Data by CoinGecko API.
            </p>
          </div>

          <div className="flex items-center gap-3">
            <button
              onClick={() => void runAllChecks()}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-[#111216] hover:border-[#06B6D4]/50 border border-white/15 text-xs font-mono text-zinc-200 transition cursor-pointer"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 text-[#06B6D4] ${
                  mcpCheck.status === "checking" || cgCheck.status === "checking"
                    ? "animate-spin"
                    : ""
                }`}
              />
              <span>Re-run Verification</span>
            </button>

            <Link
              href="/app"
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-[#06B6D4] hover:bg-[#22D3EE] text-[#0A0A0C] font-mono font-semibold text-xs transition"
            >
              <Terminal className="w-3.5 h-3.5" />
              <span>Open /app</span>
            </Link>
          </div>
        </div>

        {/* 3 Live Status Cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {/* MCP JSON-RPC 2.0 */}
          <div className="rounded-xl border border-white/10 bg-[#0F1014] p-5 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Cpu className="w-4 h-4 text-[#06B6D4]" />
                <span className="text-xs font-mono font-semibold text-white">MCP JSON-RPC 2.0</span>
              </div>
              <StatusBadge status={mcpCheck.status} />
            </div>
            <div className="text-[11px] font-mono text-zinc-400 space-y-1">
              <div className="flex justify-between">
                <span>Endpoint</span>
                <span className="text-zinc-200">POST /api/mcp</span>
              </div>
              <div className="flex justify-between">
                <span>Method</span>
                <span className="text-[#06B6D4]">tools/list</span>
              </div>
              <div className="flex justify-between">
                <span>Latency</span>
                <span className="text-zinc-200">
                  {mcpCheck.latencyMs !== null ? `${mcpCheck.latencyMs} ms` : "—"}
                </span>
              </div>
              <div className="flex justify-between">
                <span>Registered Tools</span>
                <span className="text-zinc-200">{registeredTools.length}</span>
              </div>
            </div>
            {mcpCheck.error && (
              <div className="text-[11px] font-mono text-[#EF4444] pt-1">{mcpCheck.error}</div>
            )}
          </div>

          {/* CoinGecko Live Feed */}
          <div className="rounded-xl border border-white/10 bg-[#0F1014] p-5 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Activity className="w-4 h-4 text-[#22C55E]" />
                <span className="text-xs font-mono font-semibold text-white">
                  CoinGecko Onchain Feed
                </span>
              </div>
              <StatusBadge status={cgCheck.status} />
            </div>
            <div className="text-[11px] font-mono text-zinc-400 space-y-1">
              <div className="flex justify-between">
                <span>Endpoint</span>
                <span className="text-zinc-200">GET /api/agent/scout</span>
              </div>
              <div className="flex justify-between">
                <span>Pools Screened</span>
                <span className="text-zinc-200">{scoutSample?.pools?.length ?? "—"}</span>
              </div>
              <div className="flex justify-between">
                <span>Latency</span>
                <span className="text-zinc-200">
                  {cgCheck.latencyMs !== null ? `${cgCheck.latencyMs} ms` : "—"}
                </span>
              </div>
              <div className="flex justify-between">
                <span>Attribution</span>
                <span className="text-[#22C55E]">Data by CoinGecko API</span>
              </div>
            </div>
            {cgCheck.error && (
              <div className="text-[11px] font-mono text-[#EF4444] pt-1">{cgCheck.error}</div>
            )}
          </div>

          {/* Solana Actions Manifest */}
          <div className="rounded-xl border border-white/10 bg-[#0F1014] p-5 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Zap className="w-4 h-4 text-[#06B6D4]" />
                <span className="text-xs font-mono font-semibold text-white">
                  Solana Actions Blink
                </span>
              </div>
              <StatusBadge status={actionsCheck.status} />
            </div>
            <div className="text-[11px] font-mono text-zinc-400 space-y-1">
              <div className="flex justify-between">
                <span>Endpoint</span>
                <span className="text-zinc-200">GET /actions.json</span>
              </div>
              <div className="flex justify-between">
                <span>HTTP Status</span>
                <span className="text-zinc-200">{actionsCheck.httpStatus ?? "—"}</span>
              </div>
              <div className="flex justify-between">
                <span>Latency</span>
                <span className="text-zinc-200">
                  {actionsCheck.latencyMs !== null ? `${actionsCheck.latencyMs} ms` : "—"}
                </span>
              </div>
              <div className="flex justify-between">
                <span>Checked</span>
                <span className="text-zinc-200">
                  {actionsCheck.checkedAt
                    ? new Date(actionsCheck.checkedAt).toLocaleTimeString()
                    : "—"}
                </span>
              </div>
            </div>
            {actionsCheck.error && (
              <div className="text-[11px] font-mono text-[#EF4444] pt-1">{actionsCheck.error}</div>
            )}
          </div>
        </div>

        {/* Live MCP Tools & Raw JSON-RPC Payload */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <section className="lg:col-span-5 rounded-xl border border-white/10 bg-[#0F1014] p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-mono uppercase tracking-wider text-zinc-300">
                Discovered MCP Tools
              </h2>
              <span className="text-[11px] font-mono text-[#06B6D4]">
                {registeredTools.length} active
              </span>
            </div>

            {registeredTools.length === 0 ? (
              <div className="text-xs font-mono text-zinc-500 py-6 text-center">
                {mcpCheck.status === "checking"
                  ? "Querying POST /api/mcp (tools/list)..."
                  : "No tools returned."}
              </div>
            ) : (
              <div className="space-y-3">
                {registeredTools.map((tool) => (
                  <div
                    key={tool.name}
                    className="rounded-lg border border-white/10 bg-[#0A0A0C] p-3.5 space-y-1.5"
                  >
                    <div className="flex items-center justify-between">
                      <code className="text-xs font-mono font-semibold text-[#06B6D4]">
                        {tool.name}
                      </code>
                      <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-[#22C55E]/10 text-[#22C55E] border border-[#22C55E]/25">
                        READY
                      </span>
                    </div>
                    {tool.description && (
                      <p className="text-[11px] text-zinc-400 leading-relaxed">
                        {tool.description}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="lg:col-span-7 rounded-xl border border-white/10 bg-[#0F1014] overflow-hidden flex flex-col">
            <div className="px-4 py-3 border-b border-white/10 bg-[#13151B] flex items-center justify-between">
              <span className="text-xs font-mono font-semibold text-white">
                Raw Live JSON-RPC 2.0 Response (tools/list)
              </span>
              <span className="text-[11px] font-mono text-zinc-400">
                {mcpCheck.latencyMs !== null ? `${mcpCheck.latencyMs} ms` : "pending"}
              </span>
            </div>
            <pre className="p-4 text-[11px] font-mono text-zinc-200 overflow-x-auto max-h-96 leading-relaxed bg-[#0A0A0C]/70 flex-1">
              {mcpRpcResult
                ? JSON.stringify(mcpRpcResult.response, null, 2)
                : "// Querying /api/mcp..."}
            </pre>
          </section>
        </div>
      </main>

      <footer className="border-t border-white/10 bg-[#0A0A0C] py-4 mt-auto">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 flex flex-wrap items-center justify-between gap-3 text-xs font-mono text-zinc-500">
          <div className="flex items-center gap-2">
            <span className="text-zinc-200 font-semibold">CLEARANCE</span>
            <span>·</span>
            <span className="text-[#22C55E]">Data by CoinGecko API</span>
          </div>
          <div>Read-Only Verifier · Zero Mocks · No Wallet Required</div>
        </div>
      </footer>
    </div>
  );
}
