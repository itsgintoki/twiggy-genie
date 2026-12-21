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
    <div className="au-canvas min-h-screen px-5 py-8 text-white">
      <div className="mx-auto max-w-5xl">
        <a href="/" className="au-pill-ghost inline-flex items-center gap-2 px-4 py-2 text-xs">
          <ArrowLeft className="h-3.5 w-3.5" /> Back to Twiggy
        </a>

        {!data ? (
          <div className="au-glass mt-6 rounded-3xl p-10 text-center text-sm text-white/70">
            {error || 'Loading group order...'}
          </div>
        ) : (
          <div className="mt-6 space-y-6">
            <div className="au-glass rounded-3xl p-6 sm:p-7">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <span className="au-badge-lime inline-flex items-center gap-1.5 px-2.5 py-0.5 text-[10px]">
                    <Users className="h-3 w-3" /> Group · {data.group.code}
                  </span>
                  <h1 className="mt-3 text-3xl font-normal tracking-[-0.03em] text-white">
                    {data.group.title}
                  </h1>
                  <p className="mt-1 text-xs text-white/65">
                    {data.restaurant.name} ({data.restaurant.city}) · {data.group.participant_count}{' '}
                    friend(s) · {data.group.status}
                  </p>
                </div>
                {getStoredToken() && (
                  <button
                    type="button"
                    onClick={handleImport}
                    className="au-pill-primary px-5 py-2.5 text-xs"
                  >
                    Import to Host Bag
                  </button>
                )}
              </div>

              <div className="mt-5">
                <label className="mb-1.5 block text-[11px] uppercase tracking-[0.1em] text-white/60">
                  Your Name
                </label>
                <input
                  value={participant}
                  onChange={(e) => setParticipant(e.target.value)}
                  placeholder="e.g. Rohan"
                  className="au-input w-full max-w-xs rounded-full px-4 py-2 text-sm"
                />
              </div>

              {statusMsg && (
                <div className="mt-4 rounded-2xl border border-[#D6F85A]/30 bg-[#D6F85A]/12 px-4 py-2.5 text-xs text-[#E8FFAC]">
                  {statusMsg}
                </div>
              )}
              {error && (
                <div className="mt-4 rounded-2xl border border-rose-300/35 bg-rose-500/18 px-4 py-2.5 text-xs text-rose-100">
                  {error}
                </div>
              )}
            </div>

            <div className="grid gap-6 lg:grid-cols-3">
              <div className="space-y-3 lg:col-span-2">
                <h2 className="flex items-center gap-2 text-sm font-medium text-white/90">
                  <UtensilsCrossed className="h-4 w-4 text-[#D6F85A]" /> Menu
                </h2>
                <div className="grid gap-3 sm:grid-cols-2">
                  {data.menu.map((dish) => (
                    <div
                      key={dish.id}
                      className="au-glass-card flex items-start justify-between gap-3 rounded-2xl p-4"
                    >
                      <div>
                        <div className="text-sm font-medium text-white">{dish.name}</div>
                        <div className="mt-1 font-mono text-[11px] text-white/55">
                          ₹{dish.price} · {dish.veg_type}
                          {dish.jain_friendly ? ' · jain' : ''}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleAdd(dish)}
                        className="au-pill-primary inline-flex shrink-0 items-center gap-1 px-3 py-1.5 text-xs"
                      >
                        <Plus className="h-3.5 w-3.5" /> Add
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              <div className="au-glass h-fit rounded-3xl p-5">
                <h2 className="border-b border-white/12 pb-3 text-sm font-medium text-white">
                  Group Bag · <span className="font-mono tabular-nums">₹{data.group.total}</span>
                </h2>
                {data.group.items.length === 0 ? (
                  <p className="mt-4 text-xs font-light text-white/55">
                    No items added yet. Be the first!
                  </p>
                ) : (
                  <div className="mt-2 divide-y divide-white/10">
                    {data.group.items.map((item) => (
                      <div key={item.id} className="flex items-center justify-between py-3 text-xs">
                        <div>
                          <div className="font-medium text-white">
                            {item.quantity}× {item.dish_name}
                          </div>
                          <div className="mt-0.5 text-[11px] text-white/50">
                            {item.participant_name}
                          </div>
                        </div>
                        <span className="font-mono tabular-nums text-white/90">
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
