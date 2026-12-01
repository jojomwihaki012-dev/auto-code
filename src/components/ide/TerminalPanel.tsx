"use client";

import React, { useEffect, useRef } from "react";
import { Terminal as TerminalIcon } from "lucide-react";
import { TerminalLine } from "@/types/agent";

interface TerminalPanelProps {
  lines: TerminalLine[];
}

export function TerminalPanel({ lines }: TerminalPanelProps) {
  const bottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [lines]);

  return (
    <section className="h-full flex flex-col bg-[#07070b] border-t border-zinc-800/90">
      <div className="h-8 px-3 bg-[#0b0c12] border-b border-zinc-800/80 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <TerminalIcon className="h-3.5 w-3.5 text-cyan-400" />
          <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
            Terminal
          </span>
        </div>
        <span className="text-[10px] font-mono text-zinc-500">
          bash · codebona-agent
        </span>
      </div>

      <div className="flex-1 overflow-y-auto p-3 font-mono text-xs space-y-1">
        {lines.map((line) => {
          const colorClass =
            line.type === "command"
              ? "text-cyan-300 font-semibold"
              : line.type === "success"
              ? "text-emerald-400"
              : line.type === "stderr"
              ? "text-rose-400"
              : line.type === "info"
              ? "text-purple-300"
              : "text-zinc-300";

          return (
            <div key={line.id} className="flex items-start gap-2 leading-relaxed">
              <span className="text-zinc-600 select-none shrink-0">
                [{line.timestamp}]
              </span>
              <span className={colorClass}>{line.text}</span>
            </div>
          );
        })}
        <div ref={bottomRef} />
      </div>
    </section>
  );
}
