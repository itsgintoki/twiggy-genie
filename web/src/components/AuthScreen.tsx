import React, { useState } from 'react';
import { ArrowRight, ShieldCheck, X } from 'lucide-react';
import { api } from '../api';
import { CITIES, type Diet, type UserProfile } from '../types';
import { AllergenChips, CitySelect, DietSelect } from './FormControls';

export const AuthScreen: React.FC<{
  onAuthed: (token: string, user: UserProfile) => void;
  currentUser?: UserProfile | null;
  onEnterWorkspace?: () => void;
}> = ({ onAuthed, currentUser = null, onEnterWorkspace }) => {
  const [modalOpen, setModalOpen] = useState(false);
  const [infoOpen, setInfoOpen] = useState<'catalog' | 'mcp' | null>(null);
  const [mode, setMode] = useState<'login' | 'signup'>('login');
  const [form, setForm] = useState({ email: '', password: '', name: '', city: 'Bengaluru', address: '', diet: 'veg' as Diet, allergens: ['peanut'], budget: 500 });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const openAuth = (target: 'login' | 'signup') => {
    if (currentUser && onEnterWorkspace) return onEnterWorkspace();
    setMode(target);
    setError('');
    setModalOpen(true);
  };

  const toggleAllergen = (a: string) =>
    setForm((f) => ({ ...f, allergens: f.allergens.includes(a) ? f.allergens.filter((x) => x !== a) : [...f.allergens, a] }));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = mode === 'login' ? await api.login(form.email, form.password) : await api.signup(form);
      onAuthed(res.token, res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleDemoLogin = async () => {
    if (currentUser && onEnterWorkspace) return onEnterWorkspace();
    setError('');
    setLoading(true);
    try {
      const res = await api.login('demo@twiggy.in', 'twiggy123');
      onAuthed(res.token, res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Demo login failed.');
      setModalOpen(true);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="ed-canvas min-h-screen overflow-hidden text-[#111111]">
      <svg aria-hidden="true" viewBox="0 0 1440 900" fill="none" className="pointer-events-none fixed inset-0 h-full w-full opacity-[0.07]" preserveAspectRatio="xMidYMid slice">
        <path d="M560 -40 C600 280, 590 620, 520 940" stroke="#111111" strokeWidth="1" />
        <path d="M740 -40 C800 310, 770 640, 700 940" stroke="#111111" strokeWidth="1" />
        <path d="M940 -40 C990 280, 950 610, 890 940" stroke="#111111" strokeWidth="0.9" />
        <circle cx="1010" cy="460" r="320" stroke="#111111" strokeWidth="0.8" />
        <circle cx="1010" cy="460" r="460" stroke="#D97706" strokeWidth="0.7" />
      </svg>

      <div className="relative z-10 mx-auto flex min-h-screen max-w-[1400px] flex-col justify-between px-6 py-6 sm:px-10 lg:px-14 lg:py-8">
        <header className="grid grid-cols-[1fr_auto_1fr] items-center gap-4">
          <nav className="ed-glass-nav inline-flex w-fit items-center gap-0.5 rounded-full p-1 text-[11px] font-medium uppercase tracking-[0.12em] text-[#52504C]">
            <button type="button" onClick={() => setInfoOpen('catalog')} className="rounded-full px-3.5 py-1.5 transition hover:bg-[#EFEDE8] hover:text-[#111111]">Kitchens</button>
            <button type="button" onClick={() => setInfoOpen('mcp')} className="rounded-full px-3.5 py-1.5 transition hover:bg-[#EFEDE8] hover:text-[#111111]">MCP &amp; Safety</button>
          </nav>
          <div className="font-wordmark text-3xl leading-none text-[#111111] sm:text-[36px]">Twiggy</div>
          <div className="flex items-center justify-end gap-3.5">
            <span className="hidden font-mono text-[11px] uppercase tracking-[0.12em] text-[#7A7771] sm:inline">
              {currentUser ? `${currentUser.diet} · ${currentUser.city}` : 'IN · 6 Cities'}
            </span>
            <button type="button" onClick={() => openAuth('login')} className="ed-pill-primary px-5 py-2 text-xs tracking-wide">
              {currentUser ? 'Open App' : 'Login'}
            </button>
          </div>
        </header>

        <main className="my-auto grid items-end gap-10 py-10 lg:grid-cols-[1fr_320px] lg:gap-12">
          <div className="max-w-3xl">
            <div className="inline-flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.18em] text-[#52504C]">
              <span className="h-2 w-2 rounded-full bg-[#D97706]" />Safe, Agentic Dining
            </div>
            <h1 className="font-editorial mt-5 text-[clamp(3.3rem,8.4vw,6.8rem)] font-medium leading-[0.95] tracking-[-0.035em] text-[#111111]">
              <span className="block">Meals</span>
              <span className="mt-1 flex flex-wrap items-center gap-3 sm:gap-5">
                <span className="inline-flex h-[0.76em] w-[1.68em] shrink-0 overflow-hidden rounded-full border border-[#E5E2DC] bg-white shadow-[0_10px_30px_rgba(17,17,17,0.08)]">
                  <img src="/hero-pill.jpg" alt="Steaming spiced biryani spoon" className="h-full w-full object-cover object-center grayscale contrast-110" />
                </span>
                <span className="font-wordmark text-[1.06em] font-normal text-[#111111]">curated</span>
              </span>
              <span className="block">for you</span>
            </h1>
            <div className="ed-hairline mt-8 border-t pt-6">
              <p className="max-w-md text-[15px] leading-relaxed text-[#52504C]">
                Tell Genie what you crave in English, Hinglish, or voice. Every cart and order is verified inside <code className="font-mono text-[13px] text-[#B45309]">/mcp</code> against your diet, allergens, and confirmation guardrails.
              </p>
              <div className="mt-7 flex flex-wrap items-center gap-3">
                <button type="button" onClick={() => openAuth('signup')} className="ed-pill-primary px-7 py-3 text-sm">
                  {currentUser ? 'Open Workspace' : 'Get Started'}
                </button>
                <button type="button" onClick={handleDemoLogin} disabled={loading} className="ed-pill-ghost inline-flex items-center gap-2 px-6 py-3 text-sm">
                  <span>{currentUser ? `Continue as ${currentUser.name.split(' ')[0]}` : loading ? 'Signing in...' : 'Try Demo User'}</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            </div>
          </div>

          <button type="button" onClick={() => (currentUser ? onEnterWorkspace?.() : handleDemoLogin())} className="ed-surface-hover group w-full max-w-[300px] justify-self-start rounded-[28px] p-3.5 text-left lg:justify-self-end">
            <div className="relative overflow-hidden rounded-[20px] bg-[#E8EFE9]">
              <img src="/hero-dish.jpg" alt="Saffron Paneer Biryani" className="aspect-[4/3] w-full object-cover transition duration-500 group-hover:scale-[1.04]" />
              <span className="ed-badge-emerald absolute left-3 top-3 inline-flex items-center gap-1.5 bg-white/95 px-2.5 py-1 text-[10px] shadow-sm backdrop-blur-sm">
                <span className="h-1.5 w-1.5 rounded-full bg-[#0F766E]" />Live
              </span>
            </div>
            <div className="px-1.5 pb-1 pt-3.5">
              <div className="flex items-baseline justify-between gap-2">
                <div className="text-[15px] font-semibold tracking-[-0.015em] text-[#111111]">Saffron Paneer Biryani</div>
                <span className="font-mono text-xs font-semibold tabular-nums text-[#D97706]">₹280</span>
              </div>
              <div className="mt-1 flex items-center justify-between text-xs text-[#7A7771]">
                <span>Jain-safe · Nut-free · 24 min</span>
                <ArrowRight className="h-3.5 w-3.5 text-[#111111] transition group-hover:translate-x-0.5" />
              </div>
            </div>
          </button>
        </main>

        <footer className="flex flex-wrap items-center justify-between gap-6 border-t border-[#E5E2DC] pt-5 text-xs">
          <div className="flex flex-wrap items-center gap-8">
            {[['120', 'Verified Kitchens', 'text-[#111111]'], ['3,000+', 'Catalog Dishes', 'text-[#111111]'], ['40 / 40', 'Safety Evals Passed', 'text-[#0F766E]']].map(([val, label, cls]) => (
              <div key={label}><div className={`font-mono text-sm font-semibold tabular-nums ${cls}`}>{val}</div><div className="text-[11px] text-[#7A7771]">{label}</div></div>
            ))}
          </div>
          <div className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#7A7771]">Remote MCP · Streamable HTTP · Zero Unsafe Orders</div>
        </footer>
      </div>

      {infoOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#111111]/40 p-4 backdrop-blur-sm">
          <div className="ed-modal relative w-full max-w-lg rounded-[28px] p-7">
            <button type="button" onClick={() => setInfoOpen(null)} aria-label="Close" className="absolute right-4 top-4 rounded-full p-2 text-[#52504C] transition hover:bg-[#EFEDE8] hover:text-[#111111]"><X className="h-4 w-4" /></button>
            {infoOpen === 'catalog' ? (
              <>
                <span className="ed-badge-emerald inline-flex items-center gap-1.5 px-2.5 py-0.5 text-[10px]"><span className="h-1.5 w-1.5 rounded-full bg-[#0F766E]" />Catalog</span>
                <h2 className="mt-3 text-2xl font-semibold tracking-[-0.03em] text-[#111111]">120 kitchens across 6 Indian cities</h2>
                <p className="mt-2.5 text-sm leading-relaxed text-[#52504C]">Browse 3,000 dishes across Bengaluru, Mumbai, Delhi, Hyderabad, Pune, and Chennai with live ETA estimation, spice levels, Jain compatibility, and allergen tagging.</p>
                <div className="mt-5 flex flex-wrap gap-2">{CITIES.map((c) => <span key={c} className="ed-badge-neutral px-3 py-1 text-xs">{c}</span>)}</div>
              </>
            ) : (
              <>
                <span className="ed-badge-accent inline-flex items-center gap-1.5 px-2.5 py-0.5 text-[10px]"><ShieldCheck className="h-3 w-3" />Guardrails</span>
                <h2 className="mt-3 text-2xl font-semibold tracking-[-0.03em] text-[#111111]">Security enforced in code, not prompts</h2>
                <ul className="mt-4 space-y-2.5 text-sm leading-relaxed text-[#52504C]">
                  {[
                    'Remote stateless Streamable HTTP MCP server at /mcp with Bearer auth.',
                    'Diet rules and allergen aliases are hard-blocked inside cart and checkout tools.',
                    'Restaurant descriptions are sanitized against indirect prompt injections.',
                    'Single-use confirmation_id bound to cart, price, and address hash + ₹2,000 high-value gate.',
                  ].map((item) => <li key={item} className="flex gap-2.5"><span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-[#D97706]" /><span>{item}</span></li>)}
                </ul>
              </>
            )}
            <div className="mt-6 flex justify-end gap-2.5">
              <button type="button" onClick={() => setInfoOpen(null)} className="ed-pill-ghost px-5 py-2 text-xs">Close</button>
              <button type="button" onClick={() => { setInfoOpen(null); openAuth('signup'); }} className="ed-pill-primary px-5 py-2 text-xs">{currentUser ? 'Open Workspace' : 'Get Started'}</button>
            </div>
          </div>
        </div>
      )}

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#111111]/45 p-4 backdrop-blur-sm">
          <div className="ed-modal relative max-h-[92vh] w-full max-w-md overflow-y-auto rounded-[28px] p-6 sm:p-7">
            <button type="button" onClick={() => setModalOpen(false)} aria-label="Close" className="absolute right-4 top-4 rounded-full p-2 text-[#52504C] transition hover:bg-[#EFEDE8] hover:text-[#111111]"><X className="h-4 w-4" /></button>
            <div className="font-wordmark text-3xl text-[#111111]">Twiggy</div>
            <p className="mt-1 text-xs text-[#7A7771]">{mode === 'login' ? 'Sign in to access your safety profile and live orders.' : 'Create your account with strict diet and allergen rules.'}</p>

            <div className="mt-5 grid grid-cols-2 rounded-full bg-[#EFEDE8] p-1">
              {(['login', 'signup'] as const).map((m) => (
                <button key={m} type="button" onClick={() => { setMode(m); setError(''); }} className={`rounded-full py-1.5 text-xs font-semibold transition ${mode === m ? 'bg-white text-[#111111] shadow-sm' : 'text-[#52504C] hover:text-[#111111]'}`}>
                  {m === 'login' ? 'Log In' : 'Sign Up'}
                </button>
              ))}
            </div>

            {error && <div className="mt-4 rounded-2xl border border-[#FECDD3] bg-[#FFF1F2] px-3.5 py-2.5 text-xs text-[#BE123C]">{error}</div>}

            <form onSubmit={handleSubmit} className="mt-4 space-y-3.5">
              {mode === 'signup' && <label className="block"><span className="mb-1 block text-[11px] font-medium uppercase tracking-[0.08em] text-[#52504C]">Full Name</span><input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Aarav Sharma" className="ed-input w-full rounded-xl px-3.5 py-2.5 text-sm" /></label>}
              <label className="block"><span className="mb-1 block text-[11px] font-medium uppercase tracking-[0.08em] text-[#52504C]">Email</span><input required type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} placeholder="demo@twiggy.in" className="ed-input w-full rounded-xl px-3.5 py-2.5 text-sm" /></label>
              <label className="block"><span className="mb-1 block text-[11px] font-medium uppercase tracking-[0.08em] text-[#52504C]">Password</span><input required type="password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} placeholder="••••••••" className="ed-input w-full rounded-xl px-3.5 py-2.5 text-sm" /></label>

              {mode === 'signup' && (
                <>
                  <div className="grid grid-cols-2 gap-3">
                    <label className="block"><span className="mb-1 block text-[11px] font-medium uppercase tracking-[0.08em] text-[#52504C]">City</span><CitySelect value={form.city} onChange={(city) => setForm({ ...form, city })} className="ed-input w-full rounded-xl px-3 py-2.5 text-sm" /></label>
                    <label className="block"><span className="mb-1 block text-[11px] font-medium uppercase tracking-[0.08em] text-[#52504C]">Diet</span><DietSelect value={form.diet} onChange={(d) => setForm({ ...form, diet: d as Diet })} includeVegan className="ed-input w-full rounded-xl px-3 py-2.5 text-sm" /></label>
                  </div>
                  <div className="grid grid-cols-[1fr_96px] gap-3">
                    <label className="block"><span className="mb-1 block text-[11px] font-medium uppercase tracking-[0.08em] text-[#52504C]">Address</span><input value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} placeholder="Indiranagar 100ft Rd" className="ed-input w-full rounded-xl px-3.5 py-2.5 text-sm" /></label>
                    <label className="block"><span className="mb-1 block text-[11px] font-medium uppercase tracking-[0.08em] text-[#52504C]">Budget (₹)</span><input type="number" min={50} max={20000} value={form.budget} onChange={(e) => setForm({ ...form, budget: Number(e.target.value) })} className="ed-input w-full rounded-xl px-3 py-2.5 font-mono text-sm tabular-nums" /></label>
                  </div>
                  <div><span className="mb-1.5 block text-[11px] font-medium uppercase tracking-[0.08em] text-[#52504C]">Allergens to Block</span><AllergenChips selected={form.allergens} onToggle={toggleAllergen} /></div>
                </>
              )}

              <button type="submit" disabled={loading} className="ed-pill-primary mt-2 w-full py-3 text-sm">
                {loading ? 'Please wait...' : mode === 'login' ? 'Sign In' : 'Create Account'}
              </button>
            </form>

            <div className="mt-4 border-t border-[#EFEDE8] pt-4 text-center">
              <button type="button" onClick={handleDemoLogin} disabled={loading} className="text-xs font-medium text-[#52504C] underline decoration-[#D1CCC3] underline-offset-4 transition hover:text-[#111111]">
                Instant Demo Login (demo@twiggy.in / twiggy123)
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
