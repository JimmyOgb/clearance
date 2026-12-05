"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ShieldCheck, Terminal, CheckCircle2, Zap } from "lucide-react";

interface TopNavProps {
  rightSlot?: React.ReactNode;
}

export function TopNav({ rightSlot }: TopNavProps) {
  const pathname = usePathname();

  const navItems = [
    { href: "/", label: "Overview" },
    { href: "/app", label: "Console" },
    { href: "/proof", label: "Proof" },
  ];

  return (
    <header className="border-b border-white/10 bg-[#0A0A0C]/95 backdrop-blur-md sticky top-0 z-30">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
        <div className="flex items-center gap-6">
          <Link href="/" className="flex items-center gap-3 group">
            <div className="w-9 h-9 rounded-lg bg-[#06B6D4]/10 border border-[#06B6D4]/30 flex items-center justify-center group-hover:border-[#06B6D4]/60 transition">
              <ShieldCheck className="w-5 h-5 text-[#06B6D4]" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-mono font-bold tracking-tight text-white text-sm sm:text-base">
                  CLEARANCE
                </span>
                <span className="hidden sm:inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-mono uppercase tracking-wider bg-[#06B6D4]/10 text-[#06B6D4] border border-[#06B6D4]/25">
                  MCP 2.0
                </span>
              </div>
              <p className="text-[11px] font-mono text-zinc-500 hidden md:block">
                Pre-Execution Solana Policy Console
              </p>
            </div>
          </Link>

          <nav className="flex items-center gap-1 bg-[#111216] border border-white/10 rounded-lg p-1">
            {navItems.map((item) => {
              const active = pathname === item.href;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`px-3 py-1 rounded-md text-xs font-mono transition ${
                    active
                      ? "bg-[#06B6D4]/15 text-[#06B6D4] border border-[#06B6D4]/30"
                      : "text-zinc-400 hover:text-zinc-100 border border-transparent"
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>
        </div>

        <div className="flex items-center gap-3">
          <a
            href="/actions.json"
            target="_blank"
            rel="noreferrer"
            className="hidden lg:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-mono bg-white/5 hover:bg-white/10 border border-white/10 text-zinc-300 transition"
          >
            <Zap className="w-3.5 h-3.5 text-[#06B6D4]" />
            <span>/actions.json</span>
          </a>
          {rightSlot ?? (
            <div className="hidden sm:flex items-center gap-2">
              <Link
                href="/proof"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-mono border border-white/10 bg-[#111216] hover:border-[#06B6D4]/40 text-zinc-200 transition"
              >
                <CheckCircle2 className="w-3.5 h-3.5 text-[#22C55E]" />
                <span>Verify Proof</span>
              </Link>
              <Link
                href="/app"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-mono font-semibold bg-[#06B6D4] hover:bg-[#22D3EE] text-[#0A0A0C] transition"
              >
                <Terminal className="w-3.5 h-3.5" />
                <span>Launch /app</span>
              </Link>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
