"use client";

import React, { useState } from "react";
import { Check, Copy, ExternalLink, FileCheck2, X } from "lucide-react";
import { DataReceipt } from "@/lib/types";

interface ReceiptsDrawerProps {
  open: boolean;
  title: string;
  receipts: DataReceipt[];
  onClose: () => void;
}

export function ReceiptsDrawer({ open, title, receipts, onClose }: ReceiptsDrawerProps) {
  const [copiedId, setCopiedId] = useState<string | null>(null);

  if (!open) return null;

  const copyEndpoint = async (id: string, endpoint: string) => {
    try {
      await navigator.clipboard.writeText(endpoint);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1500);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/70 backdrop-blur-xs">
      <div className="relative w-full max-w-xl bg-[#0b0f17] border-l border-white/10 h-full flex flex-col shadow-2xl">
        <div className="flex items-center justify-between px-5 py-4 border-b border-white/10">
          <div className="flex items-center gap-2.5">
            <FileCheck2 className="w-5 h-5 text-emerald-400" />
            <div>
              <h3 className="text-sm font-semibold text-white">Verifiable Data Receipts</h3>
              <p className="text-xs text-zinc-400">{title}</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-white/5 transition"
            aria-label="Close receipts drawer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-3">
          {receipts.map((r) => (
            <div
              key={r.id}
              className="rounded-xl border border-white/10 bg-[#101622] p-4 space-y-2.5"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="text-xs font-medium text-zinc-400">{r.metric}</div>
                  <div className="text-base font-mono font-semibold text-white mt-0.5">
                    {r.value}
                  </div>
                </div>
                {typeof r.passed === "boolean" && (
                  <span
                    className={`px-2 py-0.5 rounded text-[11px] font-mono font-medium border ${
                      r.passed
                        ? "bg-emerald-500/10 text-emerald-300 border-emerald-500/30"
                        : "bg-rose-500/10 text-rose-300 border-rose-500/30"
                    }`}
                  >
                    {r.passed ? "PASS" : "FAIL"} {r.threshold ? `(${r.threshold})` : ""}
                  </span>
                )}
              </div>

              <div className="flex items-center justify-between gap-2 pt-2 border-t border-white/5 text-[11px] font-mono text-zinc-400">
                <span className="truncate flex-1" title={r.endpoint}>
                  {r.endpoint}
                </span>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    onClick={() => copyEndpoint(r.id, r.endpoint)}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-white/5 hover:bg-white/10 text-zinc-300 transition"
                    title="Copy API endpoint"
                  >
                    {copiedId === r.id ? (
                      <>
                        <Check className="w-3 h-3 text-emerald-400" />
                        <span>Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3 h-3" />
                        <span>Endpoint</span>
                      </>
                    )}
                  </button>
                  {r.endpoint.startsWith("https://") && (
                    <a
                      href={r.endpoint}
                      target="_blank"
                      rel="noreferrer"
                      className="p-1 rounded bg-white/5 hover:bg-white/10 text-zinc-300 transition"
                      title="Open endpoint URL"
                    >
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                </div>
              </div>

              <div className="flex items-center justify-between text-[11px] text-zinc-500">
                <span className="font-medium text-emerald-400/90">{r.attribution}</span>
                <span className="font-mono">Fetched: {new Date(r.fetchedAt).toLocaleTimeString()}</span>
              </div>
            </div>
          ))}
        </div>

        <div className="px-5 py-3 border-t border-white/10 bg-[#080b11] flex items-center justify-between text-xs text-zinc-400">
          <span className="font-medium text-emerald-400">Data by Coingecko API</span>
          <span>Deterministic Policy Verification</span>
        </div>
      </div>
    </div>
  );
}
