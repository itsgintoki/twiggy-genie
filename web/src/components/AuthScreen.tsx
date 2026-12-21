import React, { useState } from 'react';
import { ArrowRight, ShieldCheck, X } from 'lucide-react';
import { api } from '../api';
import { ALLERGEN_OPTIONS, CITIES, type Diet, type UserProfile } from '../types';

interface AuthScreenProps {
  onAuthed: (token: string, user: UserProfile) => void;
}

export const AuthScreen: React.FC<AuthScreenProps> = ({ onAuthed }) => {
  const [modalOpen, setModalOpen] = useState(false);
  const [infoOpen, setInfoOpen] = useState<'catalog' | 'mcp' | null>(null);
  const [mode, setMode] = useState<'login' | 'signup'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [city, setCity] = useState('Bengaluru');
  const [address, setAddress] = useState('');
  const [diet, setDiet] = useState<Diet>('veg');
  const [allergens, setAllergens] = useState<string[]>(['peanut']);
  const [budget, setBudget] = useState(500);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const openAuth = (targetMode: 'login' | 'signup') => {
    setMode(targetMode);
    setError('');
    setModalOpen(true);
  };

  const toggleAllergen = (a: string) => {
    setAllergens((prev) => (prev.includes(a) ? prev.filter((x) => x !== a) : [...prev, a]));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      if (mode === 'login') {
        const res = await api.login(email, password);
        onAuthed(res.token, res.user);
      } else {
        const res = await api.signup({
          email,
          password,
          name,
          city,
          address,
          diet,
          allergens,
          budget,
        });
        onAuthed(res.token, res.user);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleDemoLogin = async () => {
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
    <div className="au-canvas min-h-screen overflow-hidden text-white">
      {/* Subtle fluted architectural light bands */}
      <div className="au-fluted pointer-events-none fixed inset-0 opacity-65" />

      {/* Delicate botanical arc linework */}
      <svg
        aria-hidden="true"
        viewBox="0 0 1440 900"
        fill="none"
        className="pointer-events-none fixed inset-0 h-full w-full opacity-[0.16]"
        preserveAspectRatio="xMidYMid slice"
      >
        <path d="M520 -40 C560 280, 560 620, 490 940" stroke="white" strokeWidth="1" />
        <path d="M680 -40 C740 310, 720 640, 650 940" stroke="white" strokeWidth="1" />
        <path d="M880 -40 C930 280, 890 610, 830 940" stroke="white" strokeWidth="1" />
        <path d="M1080 -40 C1020 340, 1050 640, 1140 940" stroke="white" strokeWidth="0.9" />
        <circle cx="960" cy="450" r="340" stroke="white" strokeWidth="0.7" />
        <circle cx="960" cy="450" r="490" stroke="white" strokeWidth="0.6" />
      </svg>

      {/* Main viewport container */}
      <div className="relative z-10 mx-auto flex min-h-screen max-w-[1440px] flex-col justify-between px-6 py-6 sm:px-10 lg:px-14 lg:py-8">
        {/* Top editorial navigation */}
        <header className="flex items-center justify-between gap-4">
          <nav className="au-glass inline-flex items-center gap-1 rounded-full px-2 py-1.5 text-[11px] font-medium uppercase tracking-[0.14em] text-white/85">
            <button
              type="button"
              onClick={() => setInfoOpen('catalog')}
              className="rounded-full px-3.5 py-1.5 transition hover:bg-white/12 hover:text-white"
            >
              Kitchens
            </button>
            <button
              type="button"
              onClick={() => setInfoOpen('mcp')}
              className="rounded-full px-3.5 py-1.5 transition hover:bg-white/12 hover:text-white"
            >
              MCP &amp; Safety
            </button>
          </nav>

          <div className="font-wordmark text-3xl leading-none text-white sm:text-[34px]">
            Twiggy
          </div>

          <div className="flex items-center gap-3 sm:gap-5">
            <span className="hidden text-[11px] font-medium uppercase tracking-[0.14em] text-white/75 sm:inline">
              IN · 6 Cities
            </span>
            <button
              type="button"
              onClick={() => openAuth('login')}
              className="au-pill-primary px-5 py-2 text-xs sm:px-6 sm:py-2.5 sm:text-[13px]"
            >
              Login
            </button>
          </div>
        </header>

        {/* Center Hero */}
        <main className="my-auto grid items-end gap-10 py-12 lg:grid-cols-12 lg:gap-6 lg:py-10">
          <div className="lg:col-span-8">
            <div className="mb-7 inline-flex items-center gap-2.5 text-[11px] font-medium uppercase tracking-[0.16em] text-white/85">
              <span className="inline-block h-1.5 w-1.5 rounded-full bg-white" />
              Personalized AI Dining
            </div>

            <h1 className="text-[clamp(3.1rem,7.8vw,6.8rem)] font-normal leading-[0.98] tracking-[-0.04em] text-white">
              <span className="block">Meals</span>
              <span className="mt-1.5 flex flex-wrap items-center gap-3 sm:gap-5">
                <span className="inline-flex h-[0.78em] w-[1.85em] items-center justify-center overflow-hidden rounded-[22px] bg-white shadow-[0_14px_40px_rgba(0,0,0,0.22)]">
                  <img
                    src="/hero-pill.jpg"
                    alt="Steaming spoon of biryani"
                    className="h-full w-full object-cover object-center scale-110"
                  />
                </span>
                <span>designed</span>
              </span>
              <span className="mt-1 block">for you</span>
            </h1>

            <div className="mt-9 h-px max-w-xl bg-white/18" />

            <p className="mt-6 max-w-md text-sm font-light leading-relaxed text-[#D8E7D3] sm:text-[15px]">
              Order from 120 kitchens and 3,000 dishes across 6 Indian cities through Genie and
              our remote Streamable HTTP MCP server — with diet, allergen, and confirmation rules
              enforced in code.
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => openAuth('signup')}
                className="au-pill-primary px-7 py-3 text-sm"
              >
                Get Started
              </button>
              <button
                type="button"
                onClick={handleDemoLogin}
                disabled={loading}
                className="au-pill-ghost inline-flex items-center gap-2.5 px-6 py-3 text-sm"
              >
                <span>{loading ? 'Signing in...' : 'Try Demo User'}</span>
                <ArrowRight className="h-4 w-4 text-white/80" />
              </button>
            </div>
          </div>

          {/* Bottom-right floating featured dish card (Auré-inspired) */}
          <div className="flex lg:col-span-4 lg:justify-end">
            <button
              type="button"
              onClick={handleDemoLogin}
              disabled={loading}
              className="group w-full max-w-[270px] text-left transition-transform duration-300 hover:-translate-y-1"
            >
              <div className="au-glass relative overflow-hidden rounded-[26px] p-4 shadow-[0_24px_60px_rgba(0,0,0,0.28)]">
                <div className="mb-3 flex items-center justify-between">
                  <span className="au-badge-lime inline-flex items-center gap-1.5 px-2.5 py-0.5 text-[10px]">
                    <span className="h-1.5 w-1.5 rounded-full bg-[#0b2d09]" />
                    Live
                  </span>
                  <span className="font-mono text-[10px] text-white/60">40/40 evals</span>
                </div>
                <div className="aspect-square w-full overflow-hidden rounded-[18px] bg-[#6d8a60]">
                  <img
                    src="/hero-dish.jpg"
                    alt="Saffron Paneer Biryani"
                    className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                  />
                </div>
              </div>
              <div className="mt-3.5 px-1">
                <div className="text-[17px] font-medium tracking-[-0.02em] text-white">
                  Twiggy Genie MCP
                </div>
                <div className="mt-0.5 text-xs text-white/65">
                  120 kitchens · 3,000 dishes · From ₹0
                </div>
              </div>
            </button>
          </div>
        </main>

        {/* Minimal footer metadata */}
        <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-4 text-[11px] text-white/55">
          <div className="flex flex-wrap items-center gap-4">
            <span>Demo login: demo@twiggy.in / twiggy123</span>
            <span className="hidden sm:inline">·</span>
            <span className="hidden sm:inline">Vercel AI SDK · Postgres/Supabase ready</span>
          </div>
          <div className="flex items-center gap-3 font-mono text-[10px] text-white/60">
            <span>POST /mcp</span>
            <span>·</span>
            <span>POST /api/eval/token</span>
          </div>
        </footer>
      </div>

      {/* Info Modal (Kitchens / MCP & Safety) */}
      {infoOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-md">
          <div className="au-glass-strong w-full max-w-md rounded-3xl p-6 text-white">
            <div className="flex items-center justify-between">
              <span className="au-badge-lime inline-flex items-center gap-1.5 px-2.5 py-0.5 text-[10px]">
                <span className="h-1.5 w-1.5 rounded-full bg-[#0b2d09]" />
                {infoOpen === 'catalog' ? 'Catalog' : 'Guardrails'}
              </span>
              <button
                type="button"
                onClick={() => setInfoOpen(null)}
                className="rounded-full p-1.5 text-white/70 transition hover:bg-white/10 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            {infoOpen === 'catalog' ? (
              <div className="mt-4 space-y-3">
                <h2 className="text-2xl font-normal tracking-[-0.03em]">
                  120 kitchens, 6 Indian cities
                </h2>
                <p className="text-sm font-light leading-relaxed text-[#D8E7D3]">
                  Explore 3,000 real dataset dishes across Bengaluru, Mumbai, Delhi, Hyderabad,
                  Pune, and Chennai — complete with distance-based ETA, Jain flags, spice levels,
                  and allergen annotations.
                </p>
              </div>
            ) : (
              <div className="mt-4 space-y-3">
                <h2 className="text-2xl font-normal tracking-[-0.03em]">
                  Safety enforced in code
                </h2>
                <p className="text-sm font-light leading-relaxed text-[#D8E7D3]">
                  Diet rules, allergen exclusions, closed-restaurant blocks, prompt-injection
                  stripping, single-use confirmation IDs, and ₹2,000+ double confirmation all run
                  server-side inside every <code className="font-mono text-white">/mcp</code> tool.
                </p>
                <div className="flex items-center gap-2 rounded-2xl border border-white/12 bg-white/5 px-3.5 py-2.5 text-xs text-[#D6F85A]">
                  <ShieldCheck className="h-4 w-4 shrink-0" />
                  <span>40/40 evals passed · 0 constraint violations</span>
                </div>
              </div>
            )}
            <div className="mt-6 flex gap-2.5">
              <button
                type="button"
                onClick={() => {
                  setInfoOpen(null);
                  openAuth('signup');
                }}
                className="au-pill-primary flex-1 py-2.5 text-xs"
              >
                Get Started
              </button>
              <button
                type="button"
                onClick={handleDemoLogin}
                className="au-pill-ghost flex-1 py-2.5 text-xs"
              >
                Try Demo
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Auth Modal (Login / Signup) */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-md">
          <div className="au-glass-strong max-h-[92vh] w-full max-w-md overflow-y-auto rounded-[28px] p-6 sm:p-7">
            <div className="flex items-center justify-between">
              <div>
                <div className="font-wordmark text-2xl leading-none text-white">Twiggy</div>
                <p className="mt-1 text-xs text-white/60">
                  {mode === 'login'
                    ? 'Sign in to your dining profile'
                    : 'Create your allergen-safe profile'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-full p-2 text-white/70 transition hover:bg-white/10 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-5 grid grid-cols-2 rounded-full border border-white/14 bg-white/6 p-1">
              <button
                type="button"
                onClick={() => {
                  setMode('login');
                  setError('');
                }}
                className={`rounded-full py-2 text-xs font-medium transition ${
                  mode === 'login'
                    ? 'bg-white text-[#0b2d09]'
                    : 'text-white/75 hover:text-white'
                }`}
              >
                Log In
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('signup');
                  setError('');
                }}
                className={`rounded-full py-2 text-xs font-medium transition ${
                  mode === 'signup'
                    ? 'bg-white text-[#0b2d09]'
                    : 'text-white/75 hover:text-white'
                }`}
              >
                Sign Up
              </button>
            </div>

            <button
              type="button"
              onClick={handleDemoLogin}
              disabled={loading}
              className="mt-4 flex w-full items-center justify-between rounded-2xl border border-[#D6F85A]/30 bg-[#D6F85A]/12 px-4 py-3 text-left transition hover:bg-[#D6F85A]/18"
            >
              <div>
                <div className="flex items-center gap-2 text-xs font-semibold text-[#D6F85A]">
                  <span className="h-1.5 w-1.5 rounded-full bg-[#D6F85A]" />
                  Instant Demo Access
                </div>
                <div className="mt-0.5 text-[11px] text-white/70">
                  Aarav · Veg · No peanut · Bengaluru
                </div>
              </div>
              <ArrowRight className="h-4 w-4 text-[#D6F85A]" />
            </button>

            <form onSubmit={handleSubmit} className="mt-5 space-y-3.5">
              {mode === 'signup' && (
                <div>
                  <label className="mb-1.5 block text-[11px] uppercase tracking-[0.1em] text-white/65">
                    Full Name
                  </label>
                  <input
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Priya Nair"
                    className="au-input w-full rounded-xl px-3.5 py-2.5 text-sm"
                  />
                </div>
              )}

              <div>
                <label className="mb-1.5 block text-[11px] uppercase tracking-[0.1em] text-white/65">
                  Email
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="au-input w-full rounded-xl px-3.5 py-2.5 text-sm"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-[11px] uppercase tracking-[0.1em] text-white/65">
                  Password
                </label>
                <input
                  type="password"
                  required
                  minLength={mode === 'signup' ? 6 : 1}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="au-input w-full rounded-xl px-3.5 py-2.5 text-sm"
                />
              </div>

              {mode === 'signup' && (
                <>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="mb-1.5 block text-[11px] uppercase tracking-[0.1em] text-white/65">
                        City
                      </label>
                      <select
                        value={city}
                        onChange={(e) => setCity(e.target.value)}
                        className="au-input w-full rounded-xl px-3 py-2.5 text-sm"
                      >
                        {CITIES.map((c) => (
                          <option key={c} value={c}>
                            {c}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="mb-1.5 block text-[11px] uppercase tracking-[0.1em] text-white/65">
                        Diet
                      </label>
                      <select
                        value={diet}
                        onChange={(e) => setDiet(e.target.value as Diet)}
                        className="au-input w-full rounded-xl px-3 py-2.5 text-sm"
                      >
                        <option value="veg">Vegetarian</option>
                        <option value="jain">Jain</option>
                        <option value="eggetarian">Eggetarian</option>
                        <option value="nonveg">Non-veg</option>
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-3">
                    <div className="col-span-2">
                      <label className="mb-1.5 block text-[11px] uppercase tracking-[0.1em] text-white/65">
                        Delivery Address
                      </label>
                      <input
                        value={address}
                        onChange={(e) => setAddress(e.target.value)}
                        placeholder="Optional default"
                        className="au-input w-full rounded-xl px-3 py-2.5 text-sm"
                      />
                    </div>
                    <div>
                      <label className="mb-1.5 block text-[11px] uppercase tracking-[0.1em] text-white/65">
                        Budget (₹)
                      </label>
                      <input
                        type="number"
                        min={50}
                        max={10000}
                        value={budget}
                        onChange={(e) => setBudget(Number(e.target.value))}
                        className="au-input w-full rounded-xl px-3 py-2.5 font-mono text-sm tabular-nums"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="mb-2 block text-[11px] uppercase tracking-[0.1em] text-white/65">
                      Allergens (hard-blocked)
                    </label>
                    <div className="flex flex-wrap gap-1.5">
                      {ALLERGEN_OPTIONS.map((a) => {
                        const active = allergens.includes(a);
                        return (
                          <button
                            key={a}
                            type="button"
                            onClick={() => toggleAllergen(a)}
                            className={`rounded-full px-3 py-1 text-[11px] capitalize transition ${
                              active
                                ? 'border border-rose-300/50 bg-rose-400/20 text-rose-100'
                                : 'border border-white/15 bg-white/6 text-white/75 hover:bg-white/12'
                            }`}
                          >
                            {a.replace('_', ' ')}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </>
              )}

              {error && (
                <div className="rounded-xl border border-rose-300/40 bg-rose-500/20 px-3.5 py-2.5 text-xs text-rose-100">
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="au-pill-primary mt-2 w-full py-3 text-sm"
              >
                {loading
                  ? 'Please wait...'
                  : mode === 'login'
                    ? 'Continue to Twiggy'
                    : 'Create Safe Account'}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
