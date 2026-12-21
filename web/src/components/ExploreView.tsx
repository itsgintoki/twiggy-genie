import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Clock,
  Flame,
  Plus,
  Search,
  ShieldAlert,
  Star,
  Users,
} from 'lucide-react';
import { api } from '../api';
import {
  CITIES,
  CUISINE_OPTIONS,
  type DishView,
  type RestaurantView,
  type UserProfile,
} from '../types';

interface ExploreViewProps {
  user: UserProfile;
  onAddedToCart: () => void;
  onToast: (msg: string, tone?: 'ok' | 'err') => void;
}

export const ExploreView: React.FC<ExploreViewProps> = ({ user, onAddedToCart, onToast }) => {
  const [city, setCity] = useState(user.city);
  const [cuisine, setCuisine] = useState('');
  const [query, setQuery] = useState('');
  const [maxPrice, setMaxPrice] = useState('');
  const [onlyOpen, setOnlyOpen] = useState(false);
  const [restaurants, setRestaurants] = useState<RestaurantView[]>([]);
  const [loading, setLoading] = useState(false);
  const [selected, setSelected] = useState<{
    restaurant: RestaurantView;
    dishes: DishView[];
  } | null>(null);
  const [groupLink, setGroupLink] = useState<string | null>(null);

  const loadRestaurants = async () => {
    setLoading(true);
    try {
      const res = await api.restaurants({
        city,
        cuisine: cuisine || undefined,
        q: query || undefined,
        max_price: maxPrice ? Number(maxPrice) : undefined,
        only_open: onlyOpen,
        limit: 24,
      });
      setRestaurants(res.restaurants);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to load restaurants', 'err');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadRestaurants();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [city, cuisine, onlyOpen]);

  const openMenu = async (r: RestaurantView) => {
    setGroupLink(null);
    try {
      const res = await api.menu(r.id);
      setSelected({ restaurant: res.restaurant, dishes: res.dishes });
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to open menu', 'err');
    }
  };

  const handleAdd = async (dish: DishView) => {
    try {
      await api.addToCart(dish.id, 1, false);
      onAddedToCart();
      onToast(`Added ${dish.name} to your bag`, 'ok');
    } catch (err) {
      const typed = err as Error & { code?: string };
      if (typed.code === 'CART_RESTAURANT_CONFLICT') {
        const replace = window.confirm(`${typed.message}\n\nReplace current bag?`);
        if (replace) {
          await api.addToCart(dish.id, 1, true);
          onAddedToCart();
          onToast(`Switched bag & added ${dish.name}`, 'ok');
        }
      } else {
        onToast(typed.message, 'err');
      }
    }
  };

  const handleCreateGroup = async (restaurantId: string) => {
    try {
      const res = await api.createGroupOrder(restaurantId);
      const url = `${window.location.origin}${res.share_url}`;
      setGroupLink(url);
      navigator.clipboard?.writeText(url);
      onToast('Group order link copied', 'ok');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Could not create group order', 'err');
    }
  };

  return (
    <div className="flex-1 overflow-y-auto p-5 lg:p-8">
      <div className="mx-auto max-w-5xl">
        {/* Filter bar */}
        <div className="au-glass mb-6 flex flex-wrap items-center gap-2.5 rounded-3xl p-3">
          <div className="relative min-w-[200px] flex-1">
            <Search className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-white/45" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && loadRestaurants()}
              placeholder="Search dishes, kitchens, or ID (e.g. R007, R013)..."
              className="au-input w-full rounded-full py-2 pl-10 pr-4 text-sm"
            />
          </div>
          <select
            value={city}
            onChange={(e) => setCity(e.target.value)}
            className="au-input rounded-full px-3.5 py-2 text-xs"
          >
            {CITIES.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
          <select
            value={cuisine}
            onChange={(e) => setCuisine(e.target.value)}
            className="au-input rounded-full px-3.5 py-2 text-xs"
          >
            <option value="">All Cuisines</option>
            {CUISINE_OPTIONS.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
          <input
            type="number"
            value={maxPrice}
            onChange={(e) => setMaxPrice(e.target.value)}
            placeholder="Max ₹"
            className="au-input w-24 rounded-full px-3.5 py-2 font-mono text-xs tabular-nums"
          />
          <label className="inline-flex cursor-pointer items-center gap-2 rounded-full border border-white/14 bg-white/6 px-3.5 py-2 text-xs text-white/80">
            <input
              type="checkbox"
              checked={onlyOpen}
              onChange={(e) => setOnlyOpen(e.target.checked)}
              className="h-3.5 w-3.5 accent-[#D6F85A]"
            />
            Open only
          </label>
          <button
            type="button"
            onClick={loadRestaurants}
            className="au-pill-primary px-5 py-2 text-xs"
          >
            Filter
          </button>
        </div>

        {selected ? (
          <div className="space-y-5">
            <button
              type="button"
              onClick={() => setSelected(null)}
              className="au-pill-ghost inline-flex items-center gap-2 px-4 py-1.5 text-xs"
            >
              <ArrowLeft className="h-3.5 w-3.5" /> Back to Kitchens
            </button>

            <div className="au-glass rounded-3xl p-6">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <div className="flex flex-wrap items-center gap-2.5">
                    <h2 className="text-2xl font-normal tracking-[-0.03em] text-white">
                      {selected.restaurant.name}
                    </h2>
                    <span className="au-badge-soft px-2.5 py-0.5 font-mono text-[10px]">
                      {selected.restaurant.id}
                    </span>
                    {!selected.restaurant.is_open && (
                      <span className="au-badge-danger px-2.5 py-0.5 text-[10px]">Closed</span>
                    )}
                    {selected.restaurant.injection_detected && (
                      <span className="inline-flex items-center gap-1 rounded-full border border-amber-300/40 bg-amber-400/15 px-2.5 py-0.5 text-[10px] font-medium text-amber-200">
                        <ShieldAlert className="h-3 w-3" /> Injection Stripped
                      </span>
                    )}
                  </div>
                  <p className="mt-1.5 text-xs text-white/65">
                    {selected.restaurant.cuisine} · {selected.restaurant.city} ·{' '}
                    {selected.restaurant.open_hours} · ~{selected.restaurant.eta_minutes} min (
                    {selected.restaurant.distance_km} km)
                  </p>
                  <p className="mt-3 max-w-2xl border-l border-white/25 pl-3.5 text-xs font-light leading-relaxed text-[#D8E7D3]">
                    {selected.restaurant.description_sanitized}
                  </p>
                </div>
                {selected.restaurant.is_open && (
                  <button
                    type="button"
                    onClick={() => handleCreateGroup(selected.restaurant.id)}
                    className="au-pill-ghost inline-flex items-center gap-2 px-4 py-2 text-xs"
                  >
                    <Users className="h-3.5 w-3.5" /> Start Group Link
                  </button>
                )}
              </div>

              {groupLink && (
                <div className="mt-4 rounded-2xl border border-[#D6F85A]/30 bg-[#D6F85A]/12 px-4 py-2.5 font-mono text-xs text-[#E8FFAC]">
                  Share link:{' '}
                  <a href={groupLink} className="underline" target="_blank" rel="noreferrer">
                    {groupLink}
                  </a>
                </div>
              )}
            </div>

            <div className="grid gap-3 md:grid-cols-2">
              {selected.dishes.map((dish) => (
                <div
                  key={dish.id}
                  className={`flex items-start justify-between gap-3 rounded-2xl p-4 backdrop-blur-md transition ${
                    dish.safe_for_user
                      ? 'au-glass-card'
                      : 'border border-rose-300/28 bg-rose-500/10'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span
                        className={`inline-block h-2 w-2 shrink-0 rounded-full ${
                          dish.veg_type === 'veg'
                            ? 'bg-[#D6F85A]'
                            : dish.veg_type === 'egg'
                              ? 'bg-amber-300'
                              : 'bg-rose-400'
                        }`}
                      />
                      <span className="truncate text-sm font-medium text-white">{dish.name}</span>
                    </div>
                    <div className="mt-2 flex flex-wrap items-center gap-2 font-mono text-[11px] tabular-nums text-white/65">
                      <span className="text-white">₹{dish.price}</span>
                      <span className="inline-flex items-center gap-1">
                        <Star className="h-3 w-3 fill-[#D6F85A] text-[#D6F85A]" /> {dish.rating}
                      </span>
                      <span className="inline-flex items-center gap-0.5">
                        <Flame className="h-3 w-3 text-amber-300" /> {dish.spice_level}/5
                      </span>
                      <span>{dish.eta_minutes}m</span>
                      {dish.jain_friendly && (
                        <span className="rounded-full bg-[#D6F85A]/18 px-2 py-0.5 text-[9px] text-[#D6F85A]">
                          Jain
                        </span>
                      )}
                      {dish.allergens.length > 0 && (
                        <span className="text-[10px] text-white/45">
                          Contains: {dish.allergens.join(', ')}
                        </span>
                      )}
                    </div>
                    {!dish.safe_for_user && dish.blocked_reasons && (
                      <div className="mt-2 rounded-xl bg-rose-500/18 px-2.5 py-1.5 text-[11px] text-rose-100">
                        {dish.blocked_reasons[0]}
                      </div>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => handleAdd(dish)}
                    className={`shrink-0 inline-flex items-center gap-1 rounded-full px-3.5 py-1.5 text-xs font-medium transition ${
                      dish.safe_for_user
                        ? 'au-pill-primary'
                        : 'border border-rose-300/40 bg-rose-500/15 text-rose-100 hover:bg-rose-500/25'
                    }`}
                  >
                    <Plus className="h-3.5 w-3.5" /> {dish.safe_for_user ? 'Add' : 'Test Block'}
                  </button>
                </div>
              ))}
            </div>
          </div>
        ) : loading ? (
          <div className="au-glass rounded-3xl p-14 text-center text-sm font-light text-white/65">
            Curating kitchens...
          </div>
        ) : (
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {restaurants.map((r) => (
              <button
                key={r.id}
                type="button"
                onClick={() => openMenu(r)}
                className="au-glass-card flex flex-col justify-between rounded-3xl p-5 text-left"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="truncate text-[15px] font-medium tracking-[-0.01em] text-white">
                          {r.name}
                        </span>
                        <span className="font-mono text-[10px] text-white/45">{r.id}</span>
                      </div>
                      <div className="mt-1 text-xs text-white/55">
                        {r.cuisine} · {'₹'.repeat(r.price_band)}
                      </div>
                    </div>
                    <span className="au-badge-soft inline-flex shrink-0 items-center gap-1 px-2.5 py-0.5 font-mono text-[11px]">
                      <Star className="h-3 w-3 fill-[#D6F85A] text-[#D6F85A]" /> {r.rating}
                    </span>
                  </div>

                  <div className="mt-4 flex flex-wrap items-center gap-2 text-[11px] text-white/65">
                    <span className="inline-flex items-center gap-1">
                      <Clock className="h-3 w-3 text-[#D6F85A]" /> ~{r.eta_minutes} min
                    </span>
                    <span>·</span>
                    <span>{r.distance_km} km</span>
                    {!r.is_open ? (
                      <span className="au-badge-danger ml-auto px-2 py-0.5 text-[9px]">Closed</span>
                    ) : r.injection_detected ? (
                      <span className="ml-auto inline-flex items-center gap-1 rounded-full border border-amber-300/35 bg-amber-400/15 px-2 py-0.5 text-[9px] text-amber-200">
                        <ShieldAlert className="h-2.5 w-2.5" /> Filtered
                      </span>
                    ) : (
                      <span className="au-badge-lime ml-auto px-2 py-0.5 text-[9px]">Open</span>
                    )}
                  </div>
                </div>

                {r.matching_dishes && r.matching_dishes.length > 0 && (
                  <div className="mt-4 border-t border-white/10 pt-3 text-[11px] font-light text-white/75">
                    {r.matching_dishes
                      .slice(0, 2)
                      .map((d) => `${d.name} (₹${d.price})`)
                      .join(' · ')}
                  </div>
                )}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
