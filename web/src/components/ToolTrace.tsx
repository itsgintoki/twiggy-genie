import React, { useState } from 'react';
import { ChevronDown, ChevronRight, ShieldAlert, Wrench, CheckCircle2 } from 'lucide-react';
import type { ToolTraceEntry } from '../types';

export const ToolTrace: React.FC<{ calls: ToolTraceEntry[] }> = ({ calls }) => {
  const [open, setOpen] = useState(false);
  const [expandedId, setExpandedId] = useState<string | null>(null);

  if (!calls || calls.length === 0) return null;

  const hasGuardrail = calls.some((c) => Boolean(c.guardrail_code));

  return (
    <div className="mt-2 rounded-xl border border-stone-200/80 bg-stone-50/90">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-xs font-medium text-stone-600 hover:text-stone-900 transition-colors"
      >
        <span className="flex items-center gap-1.5">
          {open ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
          <Wrench className="h-3.5 w-3.5 text-orange-600" />
          <span>
            {calls.length} MCP tool call{calls.length > 1 ? 's' : ''}
          </span>
          <span className="text-stone-400">
            ({calls.map((c) => c.name).join(' → ')})
          </span>
        </span>
        {hasGuardrail ? (
          <span className="inline-flex items-center gap-1 rounded-full bg-red-100 px-2 py-0.5 text-[10px] font-semibold text-red-700">
            <ShieldAlert className="h-3 w-3" /> Guardrail triggered
          </span>
        ) : (
          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">
            <CheckCircle2 className="h-3 w-3" /> All clear
          </span>
        )}
      </button>

      {open && (
        <div className="border-t border-stone-200/80 divide-y divide-stone-200/60">
          {calls.map((tc) => {
            const isExpanded = expandedId === tc.id;
            return (
              <div key={tc.id} className="px-3 py-2 text-xs">
                <button
                  type="button"
                  onClick={() => setExpandedId(isExpanded ? null : tc.id)}
                  className="flex w-full items-center justify-between gap-2 text-left"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className={`h-2 w-2 rounded-full shrink-0 ${
                        tc.isError ? 'bg-red-500' : 'bg-emerald-500'
                      }`}
                    />
                    <span className="font-mono font-semibold text-stone-800">{tc.name}</span>
                    {tc.guardrail_code && (
                      <span className="rounded bg-red-100 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-red-700">
                        {tc.guardrail_code}
                      </span>
                    )}
                  </div>
                  <span className="shrink-0 font-mono text-[11px] text-stone-400">
                    {tc.duration_ms}ms
                  </span>
                </button>

                {isExpanded && (
                  <div className="mt-2 grid gap-2 sm:grid-cols-2">
                    <div>
                      <div className="mb-1 text-[10px] font-semibold uppercase tracking-wide text-stone-400">
                        Input Args
                      </div>
                      <pre className="max-h-40 overflow-auto rounded-lg bg-stone-900 p-2 font-mono text-[11px] text-stone-100">
                        {JSON.stringify(tc.args, null, 2)}
                      </pre>
                    </div>
                    <div>
                      <div className="mb-1 text-[10px] font-semibold uppercase tracking-wide text-stone-400">
                        Result
                      </div>
                      <pre className="max-h-40 overflow-auto rounded-lg bg-stone-900 p-2 font-mono text-[11px] text-emerald-100">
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
