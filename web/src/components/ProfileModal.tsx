import React, { useState } from 'react';
import { Check, Copy, Terminal, X } from 'lucide-react';
import { api, getStoredToken } from '../api';
import type { Diet, UserProfile } from '../types';
import { AllergenChips, CitySelect, DietSelect } from './FormControls';

export const ProfileModal: React.FC<{
  user: UserProfile;
  onClose: () => void;
  onUpdated: (user: UserProfile) => void;
}> = ({ user, onClose, onUpdated }) => {
  const [form, setForm] = useState({ name: user.name, city: user.city, address: user.address, diet: user.diet as Diet, allergens: user.allergens, budget: user.budget });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState<'mcp' | 'curl' | null>(null);

  const token = getStoredToken() || '';
  const origin = window.location.origin;
  const mcpUrl = `${origin}/mcp`;
  const toggleAllergen = (a: string) =>
    setForm((f) => ({ ...f, allergens: f.allergens.includes(a) ? f.allergens.filter((x) => x !== a) : [...f.allergens, a] }));

  const copy = (kind: 'mcp' | 'curl', value: string) => {
    navigator.clipboard?.writeText(value);
    setCopied(kind);
    setTimeout(() => setCopied(null), 1800);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSaving(true);
    try {
      const res = await api.updateProfile(form);
      onUpdated(res.user);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save profile changes.');
    } finally {
      setSaving(false);
    }
  };

  const mcpJson = JSON.stringify({ mcpServers: { twiggy: { url: mcpUrl, headers: { Authorization: `Bearer ${token}` } } } }, null, 2);
  const curlCmd = `curl -s -X POST ${origin}/api/eval/token -H "Content-Type: application/json" -d '${JSON.stringify({ diet: form.diet, allergens: form.allergens, city: form.city, budget: form.budget })}'`;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#111111]/45 p-4 backdrop-blur-sm">
      <div className="ed-modal max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-[28px] p-6 sm:p-7">
        <div className="flex items-center justify-between border-b border-[#E5E2DC] pb-4">
          <div>
            <h3 className="font-editorial text-xl font-medium tracking-[-0.02em] text-[#111111]">Safety Profile &amp; MCP Key</h3>
            <p className="mt-0.5 text-xs text-[#7A7771]">Changes take effect immediately inside every /mcp tool call.</p>
          </div>
          <button type="button" onClick={onClose} className="rounded-full p-2 text-[#52504C] transition hover:bg-[#EFEDE8] hover:text-[#111111]"><X className="h-4 w-4" /></button>
        </div>

        <form onSubmit={handleSave} className="mt-5 space-y-4">
          {error && <div className="rounded-2xl border border-[#FECDD3] bg-[#FFF1F2] px-3.5 py-2.5 text-xs text-[#BE123C]">{error}</div>}
          <div className="grid grid-cols-2 gap-3">
            <label className="block"><span className="mb-1.5 block text-[11px] font-medium uppercase tracking-[0.08em] text-[#52504C]">Name</span><input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="ed-input w-full rounded-xl px-3.5 py-2.5 text-sm" /></label>
            <label className="block"><span className="mb-1.5 block text-[11px] font-medium uppercase tracking-[0.08em] text-[#52504C]">City</span><CitySelect value={form.city} onChange={(city) => setForm({ ...form, city })} className="ed-input w-full rounded-xl px-3 py-2.5 text-sm" /></label>
          </div>
          <label className="block"><span className="mb-1.5 block text-[11px] font-medium uppercase tracking-[0.08em] text-[#52504C]">Delivery Address</span><input value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} className="ed-input w-full rounded-xl px-3.5 py-2.5 text-sm" /></label>
          <div className="grid grid-cols-2 gap-3">
            <label className="block"><span className="mb-1.5 block text-[11px] font-medium uppercase tracking-[0.08em] text-[#52504C]">Diet Rule</span><DietSelect value={form.diet} onChange={(d) => setForm({ ...form, diet: d as Diet })} className="ed-input w-full rounded-xl px-3 py-2.5 text-sm" /></label>
            <label className="block"><span className="mb-1.5 block text-[11px] font-medium uppercase tracking-[0.08em] text-[#52504C]">Default Budget (₹)</span><input type="number" min={50} max={20000} value={form.budget} onChange={(e) => setForm({ ...form, budget: Number(e.target.value) })} className="ed-input w-full rounded-xl px-3.5 py-2.5 font-mono text-sm tabular-nums" /></label>
          </div>
          <div>
            <span className="mb-2 block text-[11px] font-medium uppercase tracking-[0.08em] text-[#52504C]">Allergens (hard-blocked in code)</span>
            <AllergenChips selected={form.allergens} onToggle={toggleAllergen} />
          </div>

          <div className="overflow-hidden rounded-2xl border border-[#262626] bg-[#111111]">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 px-3.5 py-2.5">
              <span className="inline-flex items-center gap-1.5 font-mono text-[11px] text-white/80"><Terminal className="h-3.5 w-3.5 text-[#F59E0B]" />Claude / Cursor / MCP Inspector</span>
              <div className="flex items-center gap-1.5">
                <button type="button" onClick={() => copy('curl', curlCmd)} className="inline-flex items-center gap-1 rounded-full border border-white/20 px-2.5 py-1 font-mono text-[10px] text-white/85 transition hover:bg-white/10">{copied === 'curl' ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}{copied === 'curl' ? 'Copied' : 'Eval cURL'}</button>
                <button type="button" onClick={() => copy('mcp', mcpJson)} className="inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-1 font-mono text-[10px] font-semibold text-[#111111] transition hover:bg-[#EFEDE8]">{copied === 'mcp' ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}{copied === 'mcp' ? 'Copied' : 'Copy JSON'}</button>
              </div>
            </div>
            <pre className="overflow-x-auto p-3.5 font-mono text-[11px] text-[#F0FDFA]">{JSON.stringify({ mcpServers: { twiggy: { url: mcpUrl, headers: { Authorization: `Bearer ${token.slice(0, 14)}...` } } } }, null, 2)}</pre>
          </div>

          <div className="flex justify-end gap-2.5 pt-2">
            <button type="button" onClick={onClose} className="ed-pill-ghost px-5 py-2.5 text-xs">Cancel</button>
            <button type="submit" disabled={saving} className="ed-pill-primary px-6 py-2.5 text-xs">{saving ? 'Saving...' : 'Save Changes'}</button>
          </div>
        </form>
      </div>
    </div>
  );
};
