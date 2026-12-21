import React, { useState } from 'react';
import { ShieldCheck, Sparkles, UtensilsCrossed, Zap, ArrowRight } from 'lucide-react';
import { api } from '../api';
import { ALLERGEN_OPTIONS, CITIES, type Diet, type UserProfile } from '../types';

interface AuthScreenProps {
  onAuthed: (token: string, user: UserProfile) => void;
}

export const AuthScreen: React.FC<AuthScreenProps> = ({ onAuthed }) => {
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
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col">
      {/* Top Neo-Brutalist Ticker */}
      <div className="border-b-[3px] border-[#111111] bg-[#111111] py-2 overflow-hidden">
        <div className="nb-marquee-track font-mono text-[11px] font-bold uppercase tracking-widest text-[#FFE14D]">
          <span className="pr-10">
            ● 120 RESTAURANTS &nbsp;● 3,000 DISHES &nbsp;● 6 INDIAN CITIES &nbsp;● /MCP STREAMABLE HTTP &nbsp;● HARD-CODED GUARDRAILS &nbsp;● 40/40 EVALS PASS &nbsp;● ZERO PROMPT-INJECTION LEAKS
          </span>
          <span className="pr-10">
            ● 120 RESTAURANTS &nbsp;● 3,000 DISHES &nbsp;● 6 INDIAN CITIES &nbsp;● /MCP STREAMABLE HTTP &nbsp;● HARD-CODED GUARDRAILS &nbsp;● 40/40 EVALS PASS &nbsp;● ZERO PROMPT-INJECTION LEAKS
          </span>
        </div>
      </div>

      <div className="flex flex-1 flex-col lg:flex-row">
        {/* Left Brutalist Poster Panel */}
        <div className="flex flex-col justify-between border-b-[3px] border-[#111111] bg-[#FF5C1A] px-7 py-10 text-[#111111] lg:w-[48%] lg:border-b-0 lg:border-r-[3px] lg:px-14 lg:py-14">
          <div>
            <div className="inline-flex items-center gap-3">
              <div className="nb-card-sm flex h-12 w-12 items-center justify-center bg-[#FFE14D] -rotate-3">
                <UtensilsCrossed className="h-6 w-6 text-[#111111]" />
              </div>
              <div>
                <div className="font-display text-2xl font-bold uppercase tracking-tight leading-none">
                  Twiggy Genie
                </div>
                <div className="mt-1 inline-block border-2 border-[#111111] bg-white px-2 py-0.5 font-mono text-[10px] font-bold uppercase">
                  Commerce API + MCP + AI Agent
                </div>
              </div>
            </div>

            <h1 className="mt-10 font-display text-4xl font-bold uppercase leading-[0.98] tracking-tight lg:text-5xl">
              Order food with AI.
              <span className="mt-2 inline-block border-[3px] border-[#111111] bg-[#FFE14D] px-3 py-1 shadow-[5px_5px_0_#111111]">
                Safely. Every time.
              </span>
            </h1>

            <p className="mt-6 max-w-md border-l-4 border-[#111111] pl-4 text-sm font-semibold leading-relaxed text-[#111111]">
              One remote MCP server for Claude, Cursor, MCP Inspector &amp; Genie — with diet, allergen, closed-kitchen, and ₹2,000+ confirmation rules enforced in code.
            </p>

            <div className="mt-8 grid gap-3 max-w-lg">
              <div className="nb-card flex items-start gap-3 bg-white p-3.5">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center border-2 border-[#111111] bg-[#B8F255]">
                  <ShieldCheck className="h-4.5 w-4.5 text-[#111111]" />
                </div>
                <div>
                  <div className="font-display text-sm font-bold uppercase">Hard Code Guardrails</div>
                  <div className="text-xs font-medium text-neutral-700">
                    Allergens, diets, closed kitchens, confirmation IDs &amp; injection stripping never rely on the LLM prompt alone.
                  </div>
                </div>
              </div>

              <div className="nb-card flex items-start gap-3 bg-white p-3.5">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center border-2 border-[#111111] bg-[#5CE1FF]">
                  <Sparkles className="h-4.5 w-4.5 text-[#111111]" />
                </div>
                <div>
                  <div className="font-display text-sm font-bold uppercase">Free-Tier Ready + Hinglish</div>
                  <div className="text-xs font-medium text-neutral-700">
                    Runs on Groq, Gemini, OpenRouter <code>:free</code> models, or the zero-cost local MCP planner with auto-fallback.
                  </div>
                </div>
              </div>

              <div className="nb-card flex items-start gap-3 bg-white p-3.5">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center border-2 border-[#111111] bg-[#FFE14D]">
                  <Zap className="h-4.5 w-4.5 text-[#111111]" />
                </div>
                <div>
                  <div className="font-display text-sm font-bold uppercase">Live SSE Tracking &amp; Group Links</div>
                  <div className="text-xs font-medium text-neutral-700">
                    Real-time order updates pushed into chat, voice ordering, weather suggestions &amp; shareable group bags.
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div className="mt-10 flex flex-wrap gap-2 font-mono text-[11px] font-bold">
            <span className="border-2 border-[#111111] bg-[#111111] px-2.5 py-1 text-[#B8F255]">
              POST /mcp
            </span>
            <span className="border-2 border-[#111111] bg-[#111111] px-2.5 py-1 text-[#FFE14D]">
              POST /api/eval/token
            </span>
          </div>
        </div>

        {/* Right Auth Panel */}
        <div className="flex flex-1 items-center justify-center px-6 py-10 lg:px-14">
          <div className="w-full max-w-md">
            <div className="mb-5 grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  setMode('login');
                  setError('');
                }}
                className={`nb-btn py-2.5 font-display text-sm font-bold uppercase ${
                  mode === 'login' ? 'bg-[#111111] text-[#FFE14D]' : 'bg-white text-[#111111]'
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
                className={`nb-btn py-2.5 font-display text-sm font-bold uppercase ${
                  mode === 'signup' ? 'bg-[#111111] text-[#FFE14D]' : 'bg-white text-[#111111]'
                }`}
              >
                Sign Up
              </button>
            </div>

            <button
              type="button"
              onClick={handleDemoLogin}
              disabled={loading}
              className="nb-btn mb-5 flex w-full items-center justify-between gap-2 bg-[#B8F255] px-4 py-3 text-left text-xs font-bold text-[#111111]"
            >
              <span className="flex items-center gap-2">
                <Sparkles className="h-4 w-4 shrink-0" />
                <span>
                  <span className="block font-display text-sm uppercase">Instant Demo Login</span>
                  <span className="font-mono text-[10px] font-medium">
                    Aarav · Veg · No peanut · Bengaluru (demo@twiggy.in)
                  </span>
                </span>
              </span>
              <ArrowRight className="h-4 w-4 shrink-0" />
            </button>

            <form onSubmit={handleSubmit} className="nb-card-lg space-y-4 bg-white p-6">
              {mode === 'signup' && (
                <div>
                  <label className="mb-1 block font-mono text-[11px] font-bold uppercase">
                    Full Name
                  </label>
                  <input
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Priya Nair"
                    className="nb-input w-full px-3 py-2 text-sm font-medium"
                  />
                </div>
              )}

              <div>
                <label className="mb-1 block font-mono text-[11px] font-bold uppercase">
                  Email
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="nb-input w-full px-3 py-2 text-sm font-medium"
                />
              </div>

              <div>
                <label className="mb-1 block font-mono text-[11px] font-bold uppercase">
                  Password
                </label>
                <input
                  type="password"
                  required
                  minLength={mode === 'signup' ? 6 : 1}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="nb-input w-full px-3 py-2 text-sm font-medium"
                />
              </div>

              {mode === 'signup' && (
                <>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="mb-1 block font-mono text-[11px] font-bold uppercase">
                        City
                      </label>
                      <select
                        value={city}
                        onChange={(e) => setCity(e.target.value)}
                        className="nb-input w-full px-3 py-2 text-sm font-medium"
                      >
                        {CITIES.map((c) => (
                          <option key={c} value={c}>
                            {c}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="mb-1 block font-mono text-[11px] font-bold uppercase">
                        Diet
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
                  </div>

                  <div>
                    <label className="mb-1 block font-mono text-[11px] font-bold uppercase">
                      Delivery Address
                    </label>
                    <input
                      value={address}
                      onChange={(e) => setAddress(e.target.value)}
                      placeholder="Optional — defaults to city center"
                      className="nb-input w-full px-3 py-2 text-sm font-medium"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block font-mono text-[11px] font-bold uppercase">
                      Default Budget (₹)
                    </label>
                    <input
                      type="number"
                      min={50}
                      max={10000}
                      value={budget}
                      onChange={(e) => setBudget(Number(e.target.value))}
                      className="nb-input w-full px-3 py-2 font-mono text-sm font-bold"
                    />
                  </div>

                  <div>
                    <label className="mb-1.5 block font-mono text-[11px] font-bold uppercase">
                      Allergens (Hard-Blocked)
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
                                : 'bg-[#FFF8EB] text-[#111111] hover:bg-[#FFE14D]'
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
                <div className="border-2 border-[#111111] bg-[#FF3B5C] px-3 py-2 text-xs font-bold text-white shadow-[2px_2px_0_#111111]">
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="nb-btn w-full bg-[#FF5C1A] py-3 font-display text-sm font-bold uppercase tracking-wide text-white"
              >
                {loading
                  ? 'Please wait...'
                  : mode === 'login'
                    ? 'Enter Twiggy Genie →'
                    : 'Create Safe Account →'}
              </button>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
};
