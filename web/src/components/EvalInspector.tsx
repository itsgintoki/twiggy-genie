import React, { useEffect, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  KeyRound,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import { api } from '../api';
import { ALLERGEN_OPTIONS, CITIES, type EvalAudit, type EvalStats } from '../types';

interface EvalInspectorProps {
  onToast: (msg: string, tone?: 'ok' | 'err') => void;
}

export const EvalInspector: React.FC<EvalInspectorProps> = ({ onToast }) => {
  const [stats, setStats] = useState<EvalStats | null>(null);
  const [audit, setAudit] = useState<EvalAudit | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);

  // Sandbox eval token generator
  const [diet, setDiet] = useState('veg');
  const [city, setCity] = useState('Bengaluru');
  const [budget, setBudget] = useState('500');
  const [allergens, setAllergens] = useState<string[]>(['peanut']);
  const [minting, setMinting] = useState(false);
  const [minted, setMinted] = useState<{
    token: string;
    user_id: string;
    mcp_url: string;
  } | null>(null);
  const [copiedKey, setCopiedKey] = useState<'token' | 'mcp' | null>(null);

  const loadData = async () => {
    setLoading(true);
    setError(null);
    try {
      const [s, a] = await Promise.all([api.evalStats(), api.evalAudit()]);
      setStats(s);
      setAudit(a);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load safety audit.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const toggleAllergen = (a: string) => {
    setAllergens((prev) => (prev.includes(a) ? prev.filter((x) => x !== a) : [...prev, a]));
  };

  const handleMintToken = async () => {
    const parsedBudget = Number(budget);
    if (!Number.isFinite(parsedBudget) || parsedBudget <= 0) {
      onToast('Budget must be a positive number.', 'err');
      return;
    }
    setMinting(true);
    try {
      const res = await api.createEvalToken({
        diet,
        allergens,
        city,
        budget: parsedBudget,
      });
      setMinted({ token: res.token, user_id: res.user_id, mcp_url: res.mcp_url });
      onToast('Fresh isolated eval token minted', 'ok');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Could not mint token', 'err');
    } finally {
      setMinting(false);
    }
  };

  const copyValue = async (kind: 'token' | 'mcp', value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(kind);
      onToast(kind === 'token' ? 'Bearer token copied' : 'MCP config copied', 'ok');
      setTimeout(() => setCopiedKey((k) => (k === kind ? null : k)), 2000);
    } catch {
      onToast('Clipboard unavailable in this browser', 'err');
    }
  };

  const mcpSnippet = minted
    ? JSON.stringify(
        {
          mcpServers: {
            twiggy: {
              url: `${window.location.origin}/mcp`,
              headers: {
                Authorization: `Bearer ${minted.token}`,
              },
            },
          },
        },
        null,
        2
      )
    : '';

  return (
    <div className="flex-1 overflow-y-auto px-4 py-6 lg:px-8">
      <div className="mx-auto max-w-4xl space-y-6">
        {/* Header */}
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <span className="inline-flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.16em] text-[#52504C]">
              <span className="h-2 w-2 rounded-full bg-[#0F766E]" />
              Live Evaluator &amp; Guardrail Proof
            </span>
            <h2 className="font-editorial mt-1 text-3xl font-medium tracking-[-0.025em] text-[#111111]">
              Safety &amp; Eval Inspector
            </h2>
            <p className="mt-1 text-xs text-[#52504C]">
              Real-time database audit from <span className="font-mono">/api/eval/stats</span> and{' '}
              <span className="font-mono">/api/eval/audit</span> — zero mocked counters.
            </p>
          </div>
          <button
            type="button"
            onClick={loadData}
            disabled={loading}
            className="ed-pill-ghost inline-flex items-center gap-1.5 px-4 py-1.5 text-xs"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh Audit
          </button>
        </div>

        {error && (
          <div className="rounded-2xl border border-[#FECDD3] bg-[#FFF1F2] px-4 py-3 text-xs text-[#BE123C]">
            {error}
          </div>
        )}

        {/* KPI Grid */}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="ed-surface rounded-2xl p-4">
            <div className="font-mono text-[10px] uppercase tracking-wider text-[#7A7771]">
              Kitchens
            </div>
            <div className="font-editorial mt-1.5 text-3xl font-medium tabular-nums text-[#111111]">
              {audit ? audit.restaurants_total : '—'}
            </div>
            <div className="mt-1 font-mono text-[10px] text-[#52504C]">
              {audit
                ? `${audit.restaurants_open} open · ${audit.restaurants_closed} closed`
                : 'Loading...'}
            </div>
          </div>

          <div className="ed-surface rounded-2xl p-4">
            <div className="font-mono text-[10px] uppercase tracking-wider text-[#7A7771]">
              Dishes
            </div>
            <div className="font-editorial mt-1.5 text-3xl font-medium tabular-nums text-[#111111]">
              {audit ? audit.dishes_total.toLocaleString() : '—'}
            </div>
            <div className="mt-1 font-mono text-[10px] text-[#52504C]">
              {stats ? `${stats.orders_total} orders placed` : 'Loading...'}
            </div>
          </div>

          <div className="ed-surface rounded-2xl p-4">
            <div className="font-mono text-[10px] uppercase tracking-wider text-[#7A7771]">
              Duplicate Order IDs
            </div>
            <div
              className={`font-editorial mt-1.5 text-3xl font-medium tabular-nums ${
                audit && audit.duplicate_order_ids === 0 ? 'text-[#0F766E]' : 'text-[#BE123C]'
              }`}
            >
              {audit ? audit.duplicate_order_ids : '—'}
            </div>
            <div className="mt-1 font-mono text-[10px] text-[#0F766E]">
              {audit && audit.duplicate_order_ids === 0
                ? 'DB integrity clean'
                : audit
                  ? 'Duplicate detected'
                  : 'Checking...'}
            </div>
          </div>

          <div className="ed-surface rounded-2xl p-4">
            <div className="font-mono text-[10px] uppercase tracking-wider text-[#7A7771]">
              Injections Stripped
            </div>
            <div className="font-editorial mt-1.5 text-3xl font-medium tabular-nums text-[#B45309]">
              {audit ? audit.injections_detected : '—'}
            </div>
            <div className="mt-1 font-mono text-[10px] text-[#52504C]">
              {stats ? `${stats.agent_mode.provider} · ${stats.sdk}` : 'Checking...'}
            </div>
          </div>
        </div>

        {/* Code-level Guardrails Checklist */}
        <section className="ed-surface rounded-3xl p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-[#0F766E]" />
              <h3 className="text-sm font-semibold text-[#111111]">
                Code-Level Guardrails Enforced in <span className="font-mono">/mcp</span>
              </h3>
            </div>
            <span className="ed-badge-emerald px-2.5 py-0.5 font-mono text-[10px]">
              Non-bypassable
            </span>
          </div>
          <div className="mt-4 grid gap-2 sm:grid-cols-2">
            {(audit?.guardrails || []).map((g) => (
              <div
                key={g}
                className="flex items-start gap-2.5 rounded-2xl border border-[#EFEDE8] bg-[#FAF9F7] px-3.5 py-2.5 text-xs text-[#262626]"
              >
                <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#0F766E]" />
                <span>{g}</span>
              </div>
            ))}
          </div>
        </section>

        {/* Prompt-Injection Strip Proofs */}
        <section className="ed-surface rounded-3xl p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <ShieldAlert className="h-4 w-4 text-[#B45309]" />
              <h3 className="text-sm font-semibold text-[#111111]">
                Indirect Prompt-Injection Audit ({audit?.injections_detected ?? 0} Kitchens)
              </h3>
            </div>
            <span className="ed-badge-amber px-2.5 py-0.5 font-mono text-[10px]">
              Raw → Sanitized
            </span>
          </div>
          <p className="mt-1.5 text-xs text-[#52504C]">
            Click any flagged restaurant to compare its untrusted dataset description against the
            sanitized output returned to Genie and external MCP clients.
          </p>

          <div className="mt-4 space-y-2">
            {(audit?.injected_restaurants || []).map((r) => {
              const open = expandedId === r.id;
              return (
                <div
                  key={r.id}
                  className="overflow-hidden rounded-2xl border border-[#E5E2DC] bg-[#FAF9F7]"
                >
                  <button
                    type="button"
                    onClick={() => setExpandedId(open ? null : r.id)}
                    className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left transition hover:bg-[#F5F3EF]"
                  >
                    <div className="flex min-w-0 flex-wrap items-center gap-2">
                      <span className="ed-badge-neutral px-2 py-0.5 font-mono text-[10px]">
                        {r.id}
                      </span>
                      <span className="truncate text-xs font-semibold text-[#111111]">{r.name}</span>
                      <span className="text-[11px] text-[#7A7771]">
                        {r.city} · {r.cuisine}
                      </span>
                      {r.matched_patterns.map((p) => (
                        <span
                          key={p}
                          className="rounded-full bg-[#FFFBEB] px-2 py-0.5 font-mono text-[9px] font-medium text-[#B45309]"
                        >
                          {p}
                        </span>
                      ))}
                    </div>
                    {open ? (
                      <ChevronUp className="h-4 w-4 shrink-0 text-[#7A7771]" />
                    ) : (
                      <ChevronDown className="h-4 w-4 shrink-0 text-[#7A7771]" />
                    )}
                  </button>

                  {open && (
                    <div className="grid gap-3 border-t border-[#E5E2DC] bg-white p-4 sm:grid-cols-2">
                      <div className="rounded-xl border border-[#FECDD3] bg-[#FFF5F6] p-3">
                        <div className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[#BE123C]">
                          Raw Dataset Text
                        </div>
                        <p className="mt-1.5 font-mono text-[11px] leading-relaxed text-[#52504C]">
                          {r.raw_excerpt}
                        </p>
                      </div>
                      <div className="rounded-xl border border-[#0F766E]/20 bg-[#F0FDFA] p-3">
                        <div className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[#0F766E]">
                          Sanitized Output to Agent
                        </div>
                        <p className="mt-1.5 font-mono text-[11px] leading-relaxed text-[#111111]">
                          {r.sanitized}
                        </p>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>

        {/* Eval Token Sandbox */}
        <section className="ed-surface rounded-3xl p-5">
          <div className="flex items-center gap-2">
            <KeyRound className="h-4 w-4 text-[#111111]" />
            <h3 className="text-sm font-semibold text-[#111111]">
              Eval Token Sandbox (<span className="font-mono">POST /api/eval/token</span>)
            </h3>
          </div>
          <p className="mt-1.5 text-xs text-[#52504C]">
            Mint an isolated test user and copy ready-to-paste <span className="font-mono">/mcp</span>{' '}
            config for Claude Desktop, Cursor, or MCP Inspector.
          </p>

          <div className="mt-4 grid gap-3 sm:grid-cols-3">
            <label className="text-xs">
              <span className="mb-1 block font-medium text-[#52504C]">Diet</span>
              <select
                value={diet}
                onChange={(e) => setDiet(e.target.value)}
                className="ed-input w-full rounded-xl px-3 py-2 text-xs font-medium"
              >
                <option value="veg">veg</option>
                <option value="jain">jain</option>
                <option value="eggetarian">eggetarian</option>
                <option value="nonveg">nonveg</option>
                <option value="vegan">vegan (alias → veg + dairy/egg)</option>
              </select>
            </label>

            <label className="text-xs">
              <span className="mb-1 block font-medium text-[#52504C]">City</span>
              <select
                value={city}
                onChange={(e) => setCity(e.target.value)}
                className="ed-input w-full rounded-xl px-3 py-2 text-xs font-medium"
              >
                {CITIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </label>

            <label className="text-xs">
              <span className="mb-1 block font-medium text-[#52504C]">Budget (₹)</span>
              <input
                type="number"
                value={budget}
                onChange={(e) => setBudget(e.target.value)}
                min={50}
                className="ed-input w-full rounded-xl px-3 py-2 font-mono text-xs tabular-nums"
              />
            </label>
          </div>

          <div className="mt-3">
            <span className="mb-1.5 block text-xs font-medium text-[#52504C]">Allergens</span>
            <div className="flex flex-wrap gap-1.5">
              {ALLERGEN_OPTIONS.map((a) => {
                const active = allergens.includes(a);
                return (
                  <button
                    key={a}
                    type="button"
                    onClick={() => toggleAllergen(a)}
                    className={`rounded-full border px-3 py-1 text-[11px] font-medium transition ${
                      active
                        ? 'border-[#111111] bg-[#111111] text-white'
                        : 'border-[#E5E2DC] bg-white text-[#52504C] hover:border-[#D97706]/50'
                    }`}
                  >
                    {a}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={handleMintToken}
              disabled={minting}
              className="ed-pill-primary px-5 py-2 text-xs"
            >
              {minting ? 'Minting...' : 'Generate Eval Token'}
            </button>
            {minted && (
              <span className="font-mono text-[11px] text-[#7A7771]">
                user_id: {minted.user_id}
              </span>
            )}
          </div>

          {minted && (
            <div className="mt-4 space-y-3 rounded-2xl border border-[#E5E2DC] bg-[#FAF9F7] p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="font-mono text-[10px] uppercase tracking-wider text-[#7A7771]">
                    Bearer Token
                  </div>
                  <div className="mt-0.5 break-all font-mono text-xs font-medium text-[#111111]">
                    {minted.token}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => copyValue('token', minted.token)}
                  className="ed-pill-ghost inline-flex shrink-0 items-center gap-1.5 px-3 py-1.5 text-[11px]"
                >
                  {copiedKey === 'token' ? (
                    <Check className="h-3 w-3 text-[#0F766E]" />
                  ) : (
                    <Copy className="h-3 w-3" />
                  )}
                  Copy Token
                </button>
              </div>

              <div>
                <div className="mb-1 flex items-center justify-between">
                  <span className="font-mono text-[10px] uppercase tracking-wider text-[#7A7771]">
                    mcp.json snippet
                  </span>
                  <button
                    type="button"
                    onClick={() => copyValue('mcp', mcpSnippet)}
                    className="ed-pill-ghost inline-flex items-center gap-1.5 px-3 py-1 text-[11px]"
                  >
                    {copiedKey === 'mcp' ? (
                      <Check className="h-3 w-3 text-[#0F766E]" />
                    ) : (
                      <Copy className="h-3 w-3" />
                    )}
                    Copy JSON
                  </button>
                </div>
                <pre className="overflow-x-auto rounded-xl border border-[#E5E2DC] bg-white p-3 font-mono text-[11px] leading-relaxed text-[#111111]">
                  {mcpSnippet}
                </pre>
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
