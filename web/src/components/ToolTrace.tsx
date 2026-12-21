import React, { useState } from 'react';
import { ChevronDown, ChevronRight, Terminal } from 'lucide-react';
import type { ToolTraceEntry } from '../types';

export const ToolTrace: React.FC<{ calls: ToolTraceEntry[] }> = ({ calls }) => {
  const [open, setOpen] = useState(false);
  const [expandedId, setExpandedId] = useState<string | null>(null);

  if (!calls || calls.length === 0) return null;

  const hasGuardrail = calls.some((c) => Boolean(c.guardrail_code));

  return (
    <div className="mt-2 overflow-hidden rounded-2xl border border-[#E6DFD4] bg-[#FBF9F5]">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex w-full flex-wrap items-center justify-between gap-2 px-3.5 py-2 text-left text-xs transition hover:bg-[#EFEAE1]/70"
      >
        <span className="flex min-w-0 items-center gap-2 font-mono text-[11px] text-[#5C564F]">
          {open ? (
            <ChevronDown className="h-3.5 w-3.5 shrink-0 text-[#8A837A]" />
          ) : (
            <ChevronRight className="h-3.5 w-3.5 shrink-0 text-[#8A837A]" />
          )}
          <Terminal className="h-3.5 w-3.5 shrink-0 text-[#C84B31]" />
          <span className="shrink-0 font-semibold text-[#181614]">MCP · {calls.length}</span>
          <span className="truncate text-[#8A837A]">
            {calls.map((c) => c.name).join(' → ')}
          </span>
        </span>

        {hasGuardrail ? (
          <span className="ed-badge-danger inline-flex items-center gap-1.5 px-2.5 py-0.5 text-[10px]">
            <span className="h-1.5 w-1.5 rounded-full bg-[#A62B2B]" />
            Guardrail
          </span>
        ) : (
          <span className="ed-badge-emerald inline-flex items-center gap-1.5 px-2.5 py-0.5 text-[10px]">
            <span className="h-1.5 w-1.5 rounded-full bg-[#1B6B4A]" />
            Verified
          </span>
        )}
      </button>

      {open && (
        <div className="divide-y divide-[#E6DFD4] border-t border-[#E6DFD4] bg-white">
          {calls.map((tc, index) => {
            const isExpanded = expandedId === tc.id;
            return (
              <div key={tc.id} className="px-3.5 py-2.5 text-xs">
                <button
                  type="button"
                  onClick={() => setExpandedId(isExpanded ? null : tc.id)}
                  className="flex w-full items-center justify-between gap-2 text-left"
                >
                  <div className="flex min-w-0 flex-wrap items-center gap-2">
                    <span className="font-mono text-[10px] text-[#8A837A]">0{index + 1}</span>
                    <span
                      className={`inline-block h-1.5 w-1.5 shrink-0 rounded-full ${
                        tc.isError ? 'bg-[#C84B31]' : 'bg-[#1B6B4A]'
                      }`}
                    />
                    <span className="font-mono text-[11px] font-medium text-[#181614]">
                      {tc.name}()
                    </span>
                    {tc.guardrail_code && (
                      <span className="ed-badge-danger px-2 py-0.5 text-[9px]">
                        {tc.guardrail_code}
                      </span>
                    )}
                  </div>
                  <span className="shrink-0 font-mono text-[10px] tabular-nums text-[#8A837A]">
                    {tc.duration_ms}ms
                  </span>
                </button>

                {isExpanded && (
                  <div className="mt-2.5 grid gap-2 sm:grid-cols-2">
                    <div className="overflow-hidden rounded-xl border border-[#2C2824] bg-[#181614]">
                      <div className="border-b border-white/10 px-2.5 py-1 font-mono text-[10px] uppercase tracking-wider text-white/55">
                        Input
                      </div>
                      <pre className="max-h-40 overflow-auto p-2.5 font-mono text-[11px] text-[#EAE4DA]">
                        {JSON.stringify(tc.args, null, 2)}
                      </pre>
                    </div>
                    <div className="overflow-hidden rounded-xl border border-[#2C2824] bg-[#181614]">
                      <div
                        className={`border-b border-white/10 px-2.5 py-1 font-mono text-[10px] uppercase tracking-wider ${
                          tc.isError ? 'text-[#FCA5A5]' : 'text-[#86EFAC]'
                        }`}
                      >
                        Output
                      </div>
                      <pre className="max-h-40 overflow-auto p-2.5 font-mono text-[11px] text-[#E6F2EC]">
                        {JSON.stringify(tc.result, null, 2)}
                      </pre>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
