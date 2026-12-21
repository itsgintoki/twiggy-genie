import React, { useState } from 'react';
import { ChevronDown, ChevronRight, Terminal } from 'lucide-react';
import type { ToolTraceEntry } from '../types';

export const ToolTrace: React.FC<{ calls: ToolTraceEntry[] }> = ({ calls }) => {
  const [open, setOpen] = useState(false);
  const [expandedId, setExpandedId] = useState<string | null>(null);

  if (!calls || calls.length === 0) return null;

  const hasGuardrail = calls.some((c) => Boolean(c.guardrail_code));

  return (
    <div className="au-glass-subtle mt-2 overflow-hidden rounded-2xl">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex w-full flex-wrap items-center justify-between gap-2 px-3.5 py-2 text-left text-xs transition hover:bg-white/6"
      >
        <span className="flex min-w-0 items-center gap-2 font-mono text-[11px] text-white/75">
          {open ? (
            <ChevronDown className="h-3.5 w-3.5 shrink-0 text-white/55" />
          ) : (
            <ChevronRight className="h-3.5 w-3.5 shrink-0 text-white/55" />
          )}
          <Terminal className="h-3.5 w-3.5 shrink-0 text-[#D6F85A]" />
          <span className="shrink-0 text-white/90">MCP · {calls.length}</span>
          <span className="truncate text-white/50">
            {calls.map((c) => c.name).join(' → ')}
          </span>
        </span>

        {hasGuardrail ? (
          <span className="au-badge-danger inline-flex items-center gap-1.5 px-2.5 py-0.5 text-[10px]">
            <span className="h-1.5 w-1.5 rounded-full bg-rose-300" />
            Guardrail
          </span>
        ) : (
          <span className="au-badge-lime inline-flex items-center gap-1.5 px-2.5 py-0.5 text-[10px]">
            <span className="h-1.5 w-1.5 rounded-full bg-[#0b2d09]" />
            Verified
          </span>
        )}
      </button>

      {open && (
        <div className="divide-y divide-white/10 border-t border-white/10 bg-black/20">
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
                    <span className="font-mono text-[10px] text-white/40">0{index + 1}</span>
                    <span
                      className={`inline-block h-1.5 w-1.5 shrink-0 rounded-full ${
                        tc.isError ? 'bg-rose-400' : 'bg-[#D6F85A]'
                      }`}
                    />
                    <span className="font-mono text-[11px] font-medium text-white">
                      {tc.name}()
                    </span>
                    {tc.guardrail_code && (
                      <span className="au-badge-danger px-2 py-0.5 text-[9px]">
                        {tc.guardrail_code}
                      </span>
                    )}
                  </div>
                  <span className="shrink-0 font-mono text-[10px] tabular-nums text-white/50">
                    {tc.duration_ms}ms
                  </span>
                </button>

                {isExpanded && (
                  <div className="mt-2.5 grid gap-2 sm:grid-cols-2">
                    <div className="overflow-hidden rounded-xl border border-white/10 bg-black/35">
                      <div className="border-b border-white/10 px-2.5 py-1 font-mono text-[10px] uppercase tracking-wider text-white/55">
                        Input
                      </div>
                      <pre className="max-h-40 overflow-auto p-2.5 font-mono text-[11px] text-white/80">
                        {JSON.stringify(tc.args, null, 2)}
                      </pre>
                    </div>
                    <div className="overflow-hidden rounded-xl border border-white/10 bg-black/35">
                      <div
                        className={`border-b border-white/10 px-2.5 py-1 font-mono text-[10px] uppercase tracking-wider ${
                          tc.isError ? 'text-rose-200' : 'text-[#D6F85A]'
                        }`}
                      >
                        Output
                      </div>
                      <pre className="max-h-40 overflow-auto p-2.5 font-mono text-[11px] text-[#D6F85A]/90">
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
