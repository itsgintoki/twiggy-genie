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
  const [copied, setCopied] = useState<'mcp' | 'curl' | null>(null);

  const token = getStoredToken() || '';
  const origin = window.location.origin;
  const mcpUrl = `${origin}/mcp`;

  const toggleAllergen = (a: string) => {
    setAllergens((prev) => (prev.includes(a) ? prev.filter((x) => x !== a) : [...prev, a]));
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await api.updateProfile({ name, city, address, diet, allergens, budget });
      onUpdated(res.user);
      onClose();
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
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4">
      <div className="nb-card-lg max-h-[92vh] w-full max-w-xl overflow-y-auto bg-[#FFF8EB]">
        <div className="flex items-center justify-between border-b-[3px] border-[#111111] bg-[#FFE14D] px-5 py-3.5">
          <h3 className="font-display text-base font-bold uppercase text-[#111111]">
            Safety Profile &amp; MCP Credentials
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="nb-btn bg-white p-1 text-[#111111] hover:bg-[#FF3B5C] hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSave} className="space-y-4 p-5">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block font-mono text-[11px] font-bold uppercase">Name</label>
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="nb-input w-full px-3 py-2 text-sm font-medium"
              />
            </div>
            <div>
              <label className="mb-1 block font-mono text-[11px] font-bold uppercase">City</label>
              <select
                value={city}
                onChange={(e) => setCity(e.target.value)}
                className="nb-input w-full px-3 py-2 text-sm font-medium"
              >
                {CITIES.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="mb-1 block font-mono text-[11px] font-bold uppercase">
              Delivery Address
            </label>
            <input
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              className="nb-input w-full px-3 py-2 text-sm font-medium"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block font-mono text-[11px] font-bold uppercase">
                Diet Rule
              </label>
              <select
                value={diet}
                onChange={(e) => setDiet(e.target.value as Diet)}
                className="nb-input w-full px-3 py-2 text-sm font-medium"
              >
                <option value="veg">Vegetarian</option>
                <option value="jain">Jain</option>
                <option value="eggetarian">Eggetarian</option>
                <option value="nonveg">Non-veg</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block font-mono text-[11px] font-bold uppercase">
                Default Budget (₹)
              </label>
              <input
                type="number"
                min={50}
                max={20000}
                value={budget}
                onChange={(e) => setBudget(Number(e.target.value))}
                className="nb-input w-full px-3 py-2 font-mono text-sm font-bold"
              />
            </div>
          </div>

          <div>
            <label className="mb-1.5 block font-mono text-[11px] font-bold uppercase">
              Allergens (Hard-Blocked in Code)
            </label>
            <div className="flex flex-wrap gap-1.5">
              {ALLERGEN_OPTIONS.map((a) => {
                const active = allergens.includes(a);
                return (
                  <button
                    key={a}
                    type="button"
                    onClick={() => toggleAllergen(a)}
                    className={`border-2 border-[#111111] px-2.5 py-1 font-mono text-[11px] font-bold uppercase transition-colors ${
                      active
                        ? 'bg-[#FF3B5C] text-white shadow-[2px_2px_0_#111111]'
                        : 'bg-white text-[#111111] hover:bg-[#FFE14D]'
                    }`}
                  >
                    {a.replace('_', ' ')}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="border-2 border-[#111111] bg-[#111111] shadow-[4px_4px_0_#111111]">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-[#111111] bg-[#5CE1FF] px-3 py-2">
              <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-bold uppercase text-[#111111]">
                <Terminal className="h-3.5 w-3.5" />
                Connect Claude / Cursor / MCP Inspector
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={copyCurl}
                  className="nb-btn inline-flex items-center gap-1 bg-white px-2 py-0.5 font-mono text-[10px] font-bold uppercase text-[#111111]"
                >
                  {copied === 'curl' ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                  {copied === 'curl' ? 'Copied' : 'Eval cURL'}
                </button>
                <button
                  type="button"
                  onClick={copyMcp}
                  className="nb-btn inline-flex items-center gap-1 bg-[#FFE14D] px-2 py-0.5 font-mono text-[10px] font-bold uppercase text-[#111111]"
                >
                  {copied === 'mcp' ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                  {copied === 'mcp' ? 'Copied' : 'Copy JSON'}
                </button>
              </div>
            </div>
            <pre className="overflow-x-auto p-3 font-mono text-[11px] text-[#B8F255]">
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

          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="nb-btn bg-white px-4 py-2 font-mono text-xs font-bold uppercase text-[#111111]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="nb-btn bg-[#FF5C1A] px-5 py-2 font-display text-xs font-bold uppercase text-white"
            >
              {saving ? 'Saving...' : 'Save Rules ✓'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
