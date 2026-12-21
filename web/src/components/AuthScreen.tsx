import React, { useState } from 'react';
import { ShieldCheck, Sparkles, UtensilsCrossed, Zap } from 'lucide-react';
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
    <div className="min-h-screen bg-[#FAF8F5] flex flex-col lg:flex-row">
      {/* Left Brand Panel */}
      <div className="relative flex flex-col justify-between bg-[#1C1917] px-8 py-10 text-white lg:w-[46%] lg:px-14 lg:py-14">
        <div>
          <div className="inline-flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-orange-600 shadow-lg shadow-orange-600/30">
              <UtensilsCrossed className="h-5 w-5 text-white" />
            </div>
            <div>
              <div className="font-display text-xl font-extrabold tracking-tight">Twiggy Genie</div>
              <div className="text-[11px] font-medium text-stone-400">
                Commerce API · Streamable HTTP MCP · AI Agent
              </div>
            </div>
          </div>

          <h1 className="mt-10 font-display text-3xl font-extrabold leading-tight tracking-tight lg:text-4xl">
            Order safely with natural language — across every AI assistant.
          </h1>
          <p className="mt-4 max-w-md text-sm leading-relaxed text-stone-300">
            120 restaurants and 3,000 dishes across 6 Indian cities, exposed over a per-user authenticated MCP server with hard-coded diet, allergen, budget, and confirmation guardrails.
          </p>

          <div className="mt-8 space-y-3.5 text-sm text-stone-200">
            <div className="flex items-start gap-3">
              <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-emerald-400" />
              <div>
                <div className="font-semibold text-white">Guardrails enforced in code</div>
                <div className="text-xs text-stone-400">
                  Allergens, diets, closed kitchens, confirmation IDs &amp; ₹2,000+ double confirmation can never be bypassed by prompt injections.
                </div>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <Sparkles className="mt-0.5 h-5 w-5 shrink-0 text-orange-400" />
              <div>
                <div className="font-semibold text-white">Multi-turn English &amp; Hinglish agent</div>
                <div className="text-xs text-stone-400">
                  Try &ldquo;make it two&rdquo;, &ldquo;swap for less spicy&rdquo;, or voice ordering with visible MCP tool traces.
                </div>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <Zap className="mt-0.5 h-5 w-5 shrink-0 text-amber-400" />
              <div>
                <div className="font-semibold text-white">Real-time order tracking &amp; group links</div>
                <div className="text-xs text-stone-400">
                  Watch orders move live via SSE from PLACED to DELIVERED, or invite friends with a shareable group order link.
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="mt-10 border-t border-white/10 pt-5 text-xs text-stone-400">
          MCP endpoint: <code className="text-orange-300">/mcp</code> · Eval token API:{' '}
          <code className="text-orange-300">POST /api/eval/token</code>
        </div>
      </div>

      {/* Right Form Panel */}
      <div className="flex flex-1 items-center justify-center px-6 py-10 lg:px-14">
        <div className="w-full max-w-md">
          <div className="mb-6 flex rounded-xl bg-stone-200/70 p-1">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setError('');
              }}
              className={`flex-1 rounded-lg py-2 text-sm font-semibold transition-all ${
                mode === 'login' ? 'bg-white text-stone-900 shadow-sm' : 'text-stone-600'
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
              className={`flex-1 rounded-lg py-2 text-sm font-semibold transition-all ${
                mode === 'signup' ? 'bg-white text-stone-900 shadow-sm' : 'text-stone-600'
              }`}
            >
              Sign Up
            </button>
          </div>

          <button
            type="button"
            onClick={handleDemoLogin}
            disabled={loading}
            className="mb-5 flex w-full items-center justify-center gap-2 rounded-xl border border-orange-200 bg-orange-50 px-4 py-2.5 text-sm font-semibold text-orange-800 hover:bg-orange-100 transition-colors"
          >
            <Sparkles className="h-4 w-4 text-orange-600" />
            Try Demo User (Aarav · Veg · No peanut · Bengaluru)
          </button>

          <form onSubmit={handleSubmit} className="space-y-4 rounded-2xl border border-stone-200 bg-white p-6 shadow-sm">
            {mode === 'signup' && (
              <div>
                <label className="mb-1 block text-xs font-semibold text-stone-700">Full name</label>
                <input
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Priya Nair"
                  className="w-full rounded-xl border border-stone-200 px-3 py-2 text-sm outline-none focus:border-orange-500 focus:ring-2 focus:ring-orange-100"
                />
              </div>
            )}

            <div>
              <label className="mb-1 block text-xs font-semibold text-stone-700">Email</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full rounded-xl border border-stone-200 px-3 py-2 text-sm outline-none focus:border-orange-500 focus:ring-2 focus:ring-orange-100"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-stone-700">Password</label>
              <input
                type="password"
                required
                minLength={mode === 'signup' ? 6 : 1}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full rounded-xl border border-stone-200 px-3 py-2 text-sm outline-none focus:border-orange-500 focus:ring-2 focus:ring-orange-100"
              />
            </div>

            {mode === 'signup' && (
              <>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-stone-700">City</label>
                    <select
                      value={city}
                      onChange={(e) => setCity(e.target.value)}
                      className="w-full rounded-xl border border-stone-200 px-3 py-2 text-sm outline-none focus:border-orange-500"
                    >
                      {CITIES.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-stone-700">Diet</label>
                    <select
                      value={diet}
                      onChange={(e) => setDiet(e.target.value as Diet)}
                      className="w-full rounded-xl border border-stone-200 px-3 py-2 text-sm outline-none focus:border-orange-500"
                    >
                      <option value="veg">Vegetarian</option>
                      <option value="jain">Jain</option>
                      <option value="eggetarian">Eggetarian</option>
                      <option value="nonveg">Non-veg</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-stone-700">
                    Delivery Address
                  </label>
                  <input
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    placeholder="Optional — defaults to city center"
                    className="w-full rounded-xl border border-stone-200 px-3 py-2 text-sm outline-none focus:border-orange-500"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-stone-700">
                    Default Budget (₹)
                  </label>
                  <input
                    type="number"
                    min={50}
                    max={10000}
                    value={budget}
                    onChange={(e) => setBudget(Number(e.target.value))}
                    className="w-full rounded-xl border border-stone-200 px-3 py-2 text-sm outline-none focus:border-orange-500"
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-stone-700">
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
                          className={`rounded-full border px-2.5 py-1 text-xs font-medium transition-colors ${
                            active
                              ? 'border-red-500 bg-red-50 text-red-700'
                              : 'border-stone-200 bg-stone-50 text-stone-600 hover:border-stone-300'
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
              <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-xl bg-orange-600 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-orange-700 disabled:opacity-50 transition-colors"
            >
              {loading ? 'Please wait...' : mode === 'login' ? 'Log In' : 'Create Account'}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};
