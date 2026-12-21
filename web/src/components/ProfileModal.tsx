import React, { useState } from 'react';
import { Check, Copy, Terminal, X } from 'lucide-react';
import { api, getStoredToken } from '../api';
import { ALLERGEN_OPTIONS, CITIES, type Diet, type UserProfile } from '../types';

interface ProfileModalProps {
  user: UserProfile;
  onClose: () => void;
  onUpdated: (user: UserProfile) => void;
}

export const ProfileModal: React.FC<ProfileModalProps> = ({ user, onClose, onUpdated }) => {
  const [name, setName] = useState(user.name);
  const [city, setCity] = useState(user.city);
  const [address, setAddress] = useState(user.address);
  const [diet, setDiet] = useState<Diet>(user.diet);
  const [allergens, setAllergens] = useState<string[]>(user.allergens);
  const [budget, setBudget] = useState(user.budget);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState<'mcp' | 'curl' | null>(null);

  const token = getStoredToken() || '';
  const origin = window.location.origin;
  const mcpUrl = `${origin}/mcp`;

  const toggleAllergen = (a: string) => {
    setAllergens((prev) => (prev.includes(a) ? prev.filter((x) => x !== a) : [...prev, a]));
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSaving(true);
    try {
      const res = await api.updateProfile({ name, city, address, diet, allergens, budget });
      onUpdated(res.user);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save profile changes.');
    } finally {
      setSaving(false);
    }
  };

  const copyMcp = () => {
    const snippet = JSON.stringify(
      {
        mcpServers: {
          twiggy: {
            url: mcpUrl,
            headers: { Authorization: `Bearer ${token}` },
          },
        },
      },
      null,
      2
    );
    navigator.clipboard?.writeText(snippet);
    setCopied('mcp');
    setTimeout(() => setCopied(null), 1800);
  };

  const copyCurl = () => {
    const cmd = `curl -s -X POST ${origin}/api/eval/token -H "Content-Type: application/json" -d '{"diet":"${diet}","allergens":${JSON.stringify(allergens)},"city":"${city}","budget":${budget}}'`;
    navigator.clipboard?.writeText(cmd);
    setCopied('curl');
    setTimeout(() => setCopied(null), 1800);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#111111]/45 p-4 backdrop-blur-sm">
      <div className="ed-modal max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-[28px] p-6 sm:p-7">
        <div className="flex items-center justify-between border-b border-[#E5E2DC] pb-4">
          <div>
            <h3 className="font-editorial text-xl font-medium tracking-[-0.02em] text-[#111111]">
              Safety Profile &amp; MCP Key
            </h3>
            <p className="mt-0.5 text-xs text-[#7A7771]">
              Changes take effect immediately inside every /mcp tool call.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full p-2 text-[#52504C] transition hover:bg-[#EFEDE8] hover:text-[#111111]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSave} className="mt-5 space-y-4">
          {error && (
            <div className="rounded-2xl border border-[#FECDD3] bg-[#FFF1F2] px-3.5 py-2.5 text-xs text-[#BE123C]">
              {error}
            </div>
          )}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1.5 block text-[11px] font-medium uppercase tracking-[0.08em] text-[#52504C]">
                Name
              </label>
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="ed-input w-full rounded-xl px-3.5 py-2.5 text-sm"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-[11px] font-medium uppercase tracking-[0.08em] text-[#52504C]">
                City
              </label>
              <select
                value={city}
                onChange={(e) => setCity(e.target.value)}
                className="ed-input w-full rounded-xl px-3 py-2.5 text-sm"
              >
                {CITIES.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-[11px] font-medium uppercase tracking-[0.08em] text-[#52504C]">
              Delivery Address
            </label>
            <input
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              className="ed-input w-full rounded-xl px-3.5 py-2.5 text-sm"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1.5 block text-[11px] font-medium uppercase tracking-[0.08em] text-[#52504C]">
                Diet Rule
              </label>
              <select
                value={diet}
                onChange={(e) => setDiet(e.target.value as Diet)}
                className="ed-input w-full rounded-xl px-3 py-2.5 text-sm"
              >
                <option value="veg">Vegetarian</option>
                <option value="jain">Jain</option>
                <option value="eggetarian">Eggetarian</option>
                <option value="nonveg">Non-veg</option>
              </select>
            </div>
            <div>
              <label className="mb-1.5 block text-[11px] font-medium uppercase tracking-[0.08em] text-[#52504C]">
                Default Budget (₹)
              </label>
              <input
                type="number"
                min={50}
                max={20000}
                value={budget}
                onChange={(e) => setBudget(Number(e.target.value))}
                className="ed-input w-full rounded-xl px-3.5 py-2.5 font-mono text-sm tabular-nums"
              />
            </div>
          </div>

          <div>
            <label className="mb-2 block text-[11px] font-medium uppercase tracking-[0.08em] text-[#52504C]">
              Allergens (hard-blocked in code)
            </label>
            <div className="flex flex-wrap gap-1.5">
              {ALLERGEN_OPTIONS.map((a) => {
                const active = allergens.includes(a);
                return (
                  <button
                    key={a}
                    type="button"
                    onClick={() => toggleAllergen(a)}
                    className={`rounded-full border px-3 py-1 text-[11px] font-medium capitalize transition ${
                      active
                        ? 'border-[#D97706] bg-[#FFFBEB] text-[#B45309]'
                        : 'border-[#E5E2DC] bg-[#F8F7F4] text-[#52504C] hover:border-[#D1CCC3] hover:bg-[#EFEDE8]'
                    }`}
                  >
                    {a.replace('_', ' ')}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="overflow-hidden rounded-2xl border border-[#262626] bg-[#111111]">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 px-3.5 py-2.5">
              <span className="inline-flex items-center gap-1.5 font-mono text-[11px] text-white/80">
                <Terminal className="h-3.5 w-3.5 text-[#F59E0B]" />
                Claude / Cursor / MCP Inspector
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={copyCurl}
                  className="inline-flex items-center gap-1 rounded-full border border-white/20 px-2.5 py-1 font-mono text-[10px] text-white/85 transition hover:bg-white/10"
                >
                  {copied === 'curl' ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                  {copied === 'curl' ? 'Copied' : 'Eval cURL'}
                </button>
                <button
                  type="button"
                  onClick={copyMcp}
                  className="inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-1 font-mono text-[10px] font-semibold text-[#111111] transition hover:bg-[#EFEDE8]"
                >
                  {copied === 'mcp' ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                  {copied === 'mcp' ? 'Copied' : 'Copy JSON'}
                </button>
              </div>
            </div>
            <pre className="overflow-x-auto p-3.5 font-mono text-[11px] text-[#F0FDFA]">
{`{
  "mcpServers": {
    "twiggy": {
      "url": "${mcpUrl}",
      "headers": {
        "Authorization": "Bearer ${token.slice(0, 14)}..."
      }
    }
  }
}`}
            </pre>
          </div>

          <div className="flex justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="ed-pill-ghost px-5 py-2.5 text-xs"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="ed-pill-primary px-6 py-2.5 text-xs"
            >
              {saving ? 'Saving...' : 'Save Changes'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
