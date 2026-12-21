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
      setStatusMsg(`Added ${dish.name} for ${participant.trim()}!`);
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
      setStatusMsg(`Imported ${res.imported} item(s) into your cart.${skippedText}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Import failed (host login required).');
    }
  };

  return (
    <div className="min-h-screen px-4 py-8">
      <div className="mx-auto max-w-4xl">
        <a
          href="/"
          className="nb-btn inline-flex items-center gap-1.5 bg-white px-3 py-1.5 font-mono text-xs font-bold uppercase text-[#111111]"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Back to Twiggy Genie
        </a>

        {!data ? (
          <div className="nb-card mt-6 bg-white p-8 text-center font-mono text-sm font-bold uppercase">
            {error || 'Loading group order...'}
          </div>
        ) : (
          <div className="mt-5 space-y-5">
            <div className="nb-card-lg bg-[#5CE1FF] p-6">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <div className="nb-stamp inline-flex items-center gap-1.5 bg-[#111111] px-2.5 py-1 text-xs text-[#FFE14D]">
                    <Users className="h-3.5 w-3.5" /> GROUP ORDER · {data.group.code}
                  </div>
                  <h1 className="mt-3 font-display text-2xl font-bold uppercase text-[#111111]">
                    {data.group.title}
                  </h1>
                  <p className="mt-1 font-mono text-xs font-bold text-[#111111]">
                    {data.restaurant.name} ({data.restaurant.city}) · {data.group.participant_count}{' '}
                    friend(s) · {data.group.status}
                  </p>
                </div>
                {getStoredToken() && (
                  <button
                    type="button"
                    onClick={handleImport}
                    className="nb-btn bg-[#B8F255] px-4 py-2.5 font-mono text-xs font-bold uppercase text-[#111111]"
                  >
                    Import to Host Cart ✓
                  </button>
                )}
              </div>

              <div className="mt-4">
                <label className="mb-1 block font-mono text-[11px] font-bold uppercase">
                  Your Name
                </label>
                <input
                  value={participant}
                  onChange={(e) => setParticipant(e.target.value)}
                  placeholder="e.g. Rohan"
                  className="nb-input w-full max-w-xs px-3 py-2 text-sm font-bold"
                />
              </div>

              {statusMsg && (
                <div className="mt-3 border-2 border-[#111111] bg-[#B8F255] px-3 py-2 text-xs font-bold text-[#111111]">
                  {statusMsg}
                </div>
              )}
              {error && (
                <div className="mt-3 border-2 border-[#111111] bg-[#FF3B5C] px-3 py-2 text-xs font-bold text-white">
                  {error}
                </div>
              )}
            </div>

            <div className="grid gap-5 lg:grid-cols-3">
              <div className="lg:col-span-2 space-y-3">
                <h2 className="font-display text-base font-bold uppercase text-[#111111] flex items-center gap-2">
                  <UtensilsCrossed className="h-4 w-4 text-[#FF5C1A]" /> Menu
                </h2>
                <div className="grid gap-3 sm:grid-cols-2">
                  {data.menu.map((dish) => (
                    <div
                      key={dish.id}
                      className="nb-card bg-white p-3.5 flex items-start justify-between gap-2"
                    >
                      <div>
                        <div className="font-display text-sm font-bold text-[#111111]">
                          {dish.name}
                        </div>
                        <div className="mt-1 font-mono text-[11px] font-bold text-neutral-600">
                          ₹{dish.price} · {dish.veg_type.toUpperCase()}
                          {dish.jain_friendly ? ' · JAIN' : ''}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleAdd(dish)}
                        className="nb-btn inline-flex items-center gap-1 bg-[#FF5C1A] px-2.5 py-1.5 font-mono text-xs font-bold uppercase text-white"
                      >
                        <Plus className="h-3.5 w-3.5" /> Add
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              <div className="nb-card bg-white p-4 h-fit">
                <h2 className="border-b-2 border-[#111111] pb-2 font-display text-sm font-bold uppercase text-[#111111]">
                  Group Bag — ₹{data.group.total}
                </h2>
                {data.group.items.length === 0 ? (
                  <p className="mt-3 text-xs font-medium text-neutral-600">
                    No items added yet. Be the first!
                  </p>
                ) : (
                  <div className="mt-2 divide-y-2 divide-dashed divide-[#111111]">
                    {data.group.items.map((item) => (
                      <div key={item.id} className="py-2.5 flex items-center justify-between text-xs">
                        <div>
                          <div className="font-bold text-[#111111]">
                            {item.quantity}x {item.dish_name}
                          </div>
                          <div className="font-mono text-[10px] font-bold uppercase text-neutral-600">
                            BY {item.participant_name}
                          </div>
                        </div>
                        <span className="font-mono font-bold text-[#111111]">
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
