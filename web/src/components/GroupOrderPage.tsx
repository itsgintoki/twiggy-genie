import React, { useEffect, useState } from 'react';
import { ArrowLeft, Plus, Users, UtensilsCrossed } from 'lucide-react';
import { api, getStoredToken } from '../api';
import type { DishView } from '../types';

export const GroupOrderPage: React.FC<{ code: string }> = ({ code }) => {
  const [data, setData] = useState<Awaited<ReturnType<typeof api.getGroupOrder>> | null>(null);
  const [participant, setParticipant] = useState('');
  const [error, setError] = useState('');
  const [statusMsg, setStatusMsg] = useState('');

  const load = async () => {
    try {
      const res = await api.getGroupOrder(code);
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Group order not found');
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [code]);

  const handleAdd = async (dish: DishView) => {
    if (!participant.trim()) {
      setError('Enter your name first so the host knows who added each dish.');
      return;
    }
    setError('');
    try {
      await api.addGroupItem(code, participant.trim(), dish.id, 1);
      setStatusMsg(`Added ${dish.name} for ${participant.trim()}.`);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not add dish');
    }
  };

  const handleImport = async () => {
    setError('');
    try {
      const res = await api.importGroupOrder(code);
      const skippedText =
        res.skipped.length > 0
          ? ` Skipped ${res.skipped.length} item(s) due to host diet/allergen guardrails.`
          : '';
      setStatusMsg(`Imported ${res.imported} item(s) into your bag.${skippedText}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Import failed (host login required).');
    }
  };

  return (
    <div className="ed-canvas min-h-screen px-5 py-8 text-[#111111]">
      <div className="mx-auto max-w-5xl">
        <a href="/" className="ed-pill-ghost inline-flex items-center gap-2 px-4 py-2 text-xs">
          <ArrowLeft className="h-3.5 w-3.5" /> Back to Twiggy
        </a>

        {!data ? (
          <div className="ed-surface mt-6 rounded-3xl p-10 text-center text-sm text-[#52504C]">
            {error || 'Loading group order...'}
          </div>
        ) : (
          <div className="mt-6 space-y-6">
            <div className="ed-surface rounded-3xl p-6 sm:p-7">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <span className="ed-badge-emerald inline-flex items-center gap-1.5 px-2.5 py-0.5 text-[10px]">
                    <Users className="h-3 w-3" /> Group · {data.group.code}
                  </span>
                  <h1 className="font-editorial mt-3 text-3xl font-medium tracking-[-0.025em] text-[#111111]">
                    {data.group.title}
                  </h1>
                  <p className="mt-1 text-xs text-[#52504C]">
                    {data.restaurant.name} ({data.restaurant.city}) · {data.group.participant_count}{' '}
                    friend(s) · {data.group.status}
                  </p>
                </div>
                {getStoredToken() && (
                  <button
                    type="button"
                    onClick={handleImport}
                    className="ed-pill-primary px-5 py-2.5 text-xs"
                  >
                    Import to Host Bag
                  </button>
                )}
              </div>

              <div className="mt-5">
                <label className="mb-1.5 block text-[11px] font-medium uppercase tracking-[0.08em] text-[#52504C]">
                  Your Name
                </label>
                <input
                  value={participant}
                  onChange={(e) => setParticipant(e.target.value)}
                  placeholder="e.g. Rohan"
                  className="ed-input w-full max-w-xs rounded-full px-4 py-2 text-sm"
                />
              </div>

              {statusMsg && (
                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#0F766E]/20 bg-[#F0FDFA] px-4 py-2.5 text-xs text-[#0F766E]">
                  <span>{statusMsg}</span>
                  {statusMsg.startsWith('Imported ') && (
                    <a href="/" className="font-semibold underline underline-offset-2">
                      Open Bag →
                    </a>
                  )}
                </div>
              )}
              {error && (
                <div className="mt-4 rounded-2xl border border-[#FECDD3] bg-[#FFF1F2] px-4 py-2.5 text-xs text-[#BE123C]">
                  {error}
                </div>
              )}
            </div>

            <div className="grid gap-6 lg:grid-cols-3">
              <div className="space-y-3 lg:col-span-2">
                <h2 className="flex items-center gap-2 text-sm font-semibold text-[#111111]">
                  <UtensilsCrossed className="h-4 w-4 text-[#D97706]" /> Menu
                </h2>
                <div className="grid gap-3 sm:grid-cols-2">
                  {data.menu.map((dish) => (
                    <div
                      key={dish.id}
                      className="ed-surface-hover flex items-start justify-between gap-3 rounded-2xl p-4"
                    >
                      <div>
                        <div className="text-sm font-semibold text-[#111111]">{dish.name}</div>
                        <div className="mt-1 font-mono text-[11px] text-[#7A7771]">
                          ₹{dish.price} · {dish.veg_type}
                          {dish.jain_friendly ? ' · jain' : ''}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleAdd(dish)}
                        className="ed-pill-primary inline-flex shrink-0 items-center gap-1 px-3 py-1.5 text-xs"
                      >
                        <Plus className="h-3.5 w-3.5" /> Add
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              <div className="ed-surface h-fit rounded-3xl p-5">
                <h2 className="border-b border-[#E5E2DC] pb-3 text-sm font-semibold text-[#111111]">
                  Group Bag · <span className="font-mono tabular-nums">₹{data.group.total}</span>
                </h2>
                {data.group.items.length === 0 ? (
                  <p className="mt-4 text-xs text-[#7A7771]">
                    No items added yet. Be the first!
                  </p>
                ) : (
                  <div className="mt-2 divide-y divide-[#EFEDE8]">
                    {data.group.items.map((item) => (
                      <div key={item.id} className="flex items-center justify-between py-3 text-xs">
                        <div>
                          <div className="font-semibold text-[#111111]">
                            {item.quantity}× {item.dish_name}
                          </div>
                          <div className="mt-0.5 text-[11px] text-[#7A7771]">
                            {item.participant_name}
                          </div>
                        </div>
                        <span className="font-mono font-semibold tabular-nums text-[#111111]">
                          ₹{item.line_total}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
