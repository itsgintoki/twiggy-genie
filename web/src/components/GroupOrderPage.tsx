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
    <div className="min-h-screen bg-[#FAF8F5] px-4 py-8">
      <div className="mx-auto max-w-4xl">
        <a
          href="/"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-orange-700 hover:underline"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Back to Twiggy Genie
        </a>

        {!data ? (
          <div className="mt-8 rounded-2xl border border-stone-200 bg-white p-8 text-center text-sm text-stone-500">
            {error || 'Loading group order...'}
          </div>
        ) : (
          <div className="mt-4 space-y-5">
            <div className="rounded-2xl border border-stone-200 bg-white p-6 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <div className="inline-flex items-center gap-2 rounded-full bg-orange-50 px-3 py-1 text-xs font-bold text-orange-700">
                    <Users className="h-3.5 w-3.5" /> Group Order · {data.group.code}
                  </div>
                  <h1 className="mt-2 font-display text-2xl font-bold text-stone-900">
                    {data.group.title}
                  </h1>
                  <p className="text-xs text-stone-500">
                    {data.restaurant.name} ({data.restaurant.city}) · {data.group.participant_count}{' '}
                    friend(s) · Status: {data.group.status}
                  </p>
                </div>
                {getStoredToken() && (
                  <button
                    type="button"
                    onClick={handleImport}
                    className="rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-emerald-700"
                  >
                    Import into Host Cart (with Guardrails)
                  </button>
                )}
              </div>

              <div className="mt-4">
                <label className="mb-1 block text-xs font-semibold text-stone-700">
                  Your Name
                </label>
                <input
                  value={participant}
                  onChange={(e) => setParticipant(e.target.value)}
                  placeholder="e.g. Rohan"
                  className="w-full max-w-xs rounded-xl border border-stone-200 px-3 py-2 text-sm outline-none focus:border-orange-500"
                />
              </div>

              {statusMsg && (
                <div className="mt-3 rounded-xl bg-emerald-50 px-3 py-2 text-xs text-emerald-800 border border-emerald-200">
                  {statusMsg}
                </div>
              )}
              {error && (
                <div className="mt-3 rounded-xl bg-red-50 px-3 py-2 text-xs text-red-700 border border-red-200">
                  {error}
                </div>
              )}
            </div>

            <div className="grid gap-5 lg:grid-cols-3">
              <div className="lg:col-span-2 space-y-2.5">
                <h2 className="font-display text-sm font-bold text-stone-800 flex items-center gap-1.5">
                  <UtensilsCrossed className="h-4 w-4 text-orange-600" /> Menu
                </h2>
                <div className="grid gap-2.5 sm:grid-cols-2">
                  {data.menu.map((dish) => (
                    <div
                      key={dish.id}
                      className="rounded-xl border border-stone-200 bg-white p-3.5 flex items-start justify-between gap-2"
                    >
                      <div>
                        <div className="text-sm font-semibold text-stone-900">{dish.name}</div>
                        <div className="mt-0.5 text-xs text-stone-500">
                          ₹{dish.price} · {dish.veg_type}
                          {dish.jain_friendly ? ' · Jain' : ''}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleAdd(dish)}
                        className="inline-flex items-center gap-1 rounded-lg bg-orange-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-orange-700"
                      >
                        <Plus className="h-3.5 w-3.5" /> Add
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              <div className="rounded-2xl border border-stone-200 bg-white p-4 h-fit">
                <h2 className="font-display text-sm font-bold text-stone-900">
                  Group Bag (₹{data.group.total})
                </h2>
                {data.group.items.length === 0 ? (
                  <p className="mt-3 text-xs text-stone-500">No items added yet. Be the first!</p>
                ) : (
                  <div className="mt-3 divide-y divide-stone-100">
                    {data.group.items.map((item) => (
                      <div key={item.id} className="py-2 flex items-center justify-between text-xs">
                        <div>
                          <div className="font-semibold text-stone-900">
                            {item.quantity}x {item.dish_name}
                          </div>
                          <div className="text-[11px] text-stone-500">by {item.participant_name}</div>
                        </div>
                        <span className="font-semibold text-stone-800">₹{item.line_total}</span>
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
