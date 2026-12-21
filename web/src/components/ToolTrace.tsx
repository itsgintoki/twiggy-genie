import React, { useState } from 'react';
import { ChevronDown, ChevronRight, ShieldAlert, Terminal, CheckCircle2 } from 'lucide-react';
import type { ToolTraceEntry } from '../types';

export const ToolTrace: React.FC<{ calls: ToolTraceEntry[] }> = ({ calls }) => {
  const [open, setOpen] = useState(false);
  const [expandedId, setExpandedId] = useState<string | null>(null);

  if (!calls || calls.length === 0) return null;

  const hasGuardrail = calls.some((c) => Boolean(c.guardrail_code));

  return (
    <div className="mt-2.5 border-2 border-[#111111] bg-[#FFF8EB] shadow-[3px_3px_0_#111111]">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex w-full flex-wrap items-center justify-between gap-2 px-3 py-2 text-left text-xs font-bold text-[#111111] hover:bg-[#FFE14D]/40 transition-colors"
      >
        <span className="flex items-center gap-1.5 font-mono min-w-0">
          {open ? (
            <ChevronDown className="h-3.5 w-3.5 shrink-0" />
          ) : (
            <ChevronRight className="h-3.5 w-3.5 shrink-0" />
          )}
          <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center border-2 border-[#111111] bg-[#5CE1FF]">
            <Terminal className="h-3 w-3" />
          </span>
          <span className="shrink-0">
            MCP[{calls.length}]
          </span>
          <span className="truncate text-[11px] font-medium text-neutral-700">
            {calls.map((c) => c.name).join(' → ')}
          </span>
        </span>

        {hasGuardrail ? (
          <span className="nb-stamp inline-flex items-center gap-1 bg-[#FF3B5C] px-2 py-0.5 text-[10px] text-white">
            <ShieldAlert className="h-3 w-3" /> GUARDRAIL HIT
          </span>
        ) : (
          <span className="nb-stamp inline-flex items-center gap-1 bg-[#B8F255] px-2 py-0.5 text-[10px] text-[#111111]">
            <CheckCircle2 className="h-3 w-3" /> PASS
          </span>
        )}
      </button>

      {open && (
        <div className="border-t-2 border-[#111111] divide-y-2 divide-[#111111] bg-white">
          {calls.map((tc, index) => {
            const isExpanded = expandedId === tc.id;
            return (
              <div key={tc.id} className="px-3 py-2 text-xs">
                <button
                  type="button"
                  onClick={() => setExpandedId(isExpanded ? null : tc.id)}
                  className="flex w-full items-center justify-between gap-2 text-left"
                >
                  <div className="flex flex-wrap items-center gap-2 min-w-0">
                    <span className="font-mono text-[10px] font-bold text-neutral-500">
                      0{index + 1}
                    </span>
                    <span
                      className={`inline-block h-2.5 w-2.5 border border-[#111111] shrink-0 ${
                        tc.isError ? 'bg-[#FF3B5C]' : 'bg-[#B8F255]'
                      }`}
                    />
                    <span className="font-mono font-bold text-[#111111]">{tc.name}()</span>
                    {tc.guardrail_code && (
                      <span className="nb-stamp bg-[#FF3B5C] px-1.5 py-0.5 text-[9px] text-white">
                        {tc.guardrail_code}
                      </span>
                    )}
                  </div>
                  <span className="shrink-0 font-mono text-[10px] font-bold border border-[#111111] bg-[#FFF8EB] px-1.5 py-0.5">
                    {tc.duration_ms}ms
                  </span>
                </button>

                {isExpanded && (
                  <div className="mt-2.5 grid gap-2.5 sm:grid-cols-2">
                    <div className="border-2 border-[#111111] bg-[#111111]">
                      <div className="border-b-2 border-[#111111] bg-[#5CE1FF] px-2 py-1 font-mono text-[10px] font-bold uppercase text-[#111111]">
                        Input Args
                      </div>
                      <pre className="max-h-44 overflow-auto p-2.5 font-mono text-[11px] text-[#FFF8EB]">
                        {JSON.stringify(tc.args, null, 2)}
                      </pre>
                    </div>
                    <div className="border-2 border-[#111111] bg-[#111111]">
                      <div
                        className={`border-b-2 border-[#111111] px-2 py-1 font-mono text-[10px] font-bold uppercase text-[#111111] ${
                          tc.isError ? 'bg-[#FF3B5C] text-white' : 'bg-[#B8F255]'
                        }`}
                      >
                        Tool Output
                      </div>
                      <pre className="max-h-44 overflow-auto p-2.5 font-mono text-[11px] text-[#B8F255]">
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
