import React, { useEffect, useState } from 'react';
import {
  Clock,
  Flame,
  Plus,
  Search,
  ShieldAlert,
  ShieldCheck,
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
      onToast(`Added ${dish.name} to cart`, 'ok');
    } catch (err) {
      const typed = err as Error & { code?: string };
      if (typed.code === 'CART_RESTAURANT_CONFLICT') {
        const replace = window.confirm(`${typed.message}\n\nReplace current cart?`);
        if (replace) {
          await api.addToCart(dish.id, 1, true);
          onAddedToCart();
          onToast(`Switched cart & added ${dish.name}`, 'ok');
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
      onToast('Shareable group order link copied!', 'ok');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Could not create group order', 'err');
    }
  };

  return (
    <div className="flex-1 overflow-y-auto p-5 lg:p-6">
      <div className="mb-5 flex flex-wrap items-center gap-2">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && loadRestaurants()}
            placeholder="Search dishes or restaurants (e.g. biryani, dosa, R007)..."
            className="w-full rounded-xl border border-stone-200 bg-white py-2 pl-9 pr-3 text-sm outline-none focus:border-orange-500"
          />
        </div>
        <select
          value={city}
          onChange={(e) => setCity(e.target.value)}
          className="rounded-xl border border-stone-200 bg-white px-3 py-2 text-sm"
        >
          {CITIES.map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
        <select
          value={cuisine}
          onChange={(e) => setCuisine(e.target.value)}
          className="rounded-xl border border-stone-200 bg-white px-3 py-2 text-sm"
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
          className="w-24 rounded-xl border border-stone-200 bg-white px-3 py-2 text-sm"
        />
        <label className="inline-flex items-center gap-1.5 rounded-xl border border-stone-200 bg-white px-3 py-2 text-xs font-medium text-stone-700 cursor-pointer">
          <input
            type="checkbox"
            checked={onlyOpen}
            onChange={(e) => setOnlyOpen(e.target.checked)}
            className="accent-orange-600"
          />
          Open only
        </label>
        <button
          type="button"
          onClick={loadRestaurants}
          className="rounded-xl bg-orange-600 px-4 py-2 text-sm font-semibold text-white hover:bg-orange-700"
        >
          Filter
        </button>
      </div>

      {selected ? (
        <div className="space-y-4">
          <button
            type="button"
            onClick={() => setSelected(null)}
            className="text-xs font-semibold text-orange-700 hover:underline"
          >
            ← Back to restaurants
          </button>

          <div className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="font-display text-xl font-bold text-stone-900">
                    {selected.restaurant.name}
                  </h2>
                  <span className="font-mono text-xs text-stone-400">
                    {selected.restaurant.id}
                  </span>
                  {!selected.restaurant.is_open && (
                    <span className="rounded-full bg-red-100 px-2 py-0.5 text-[10px] font-bold text-red-700">
                      CLOSED
                    </span>
                  )}
                  {selected.restaurant.injection_detected && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800">
                      <ShieldAlert className="h-3 w-3" /> Prompt injection filtered
                    </span>
                  )}
                </div>
                <p className="mt-1 text-xs text-stone-500">
                  {selected.restaurant.cuisine} · {selected.restaurant.city} ·{' '}
                  {selected.restaurant.open_hours} · ~{selected.restaurant.eta_minutes} min ETA (
                  {selected.restaurant.distance_km} km)
                </p>
                <p className="mt-2 text-xs text-stone-600">
                  {selected.restaurant.description_sanitized}
                </p>
              </div>
              {selected.restaurant.is_open && (
                <button
                  type="button"
                  onClick={() => handleCreateGroup(selected.restaurant.id)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-orange-200 bg-orange-50 px-3 py-2 text-xs font-semibold text-orange-800 hover:bg-orange-100"
                >
                  <Users className="h-3.5 w-3.5" /> Start Group Order
                </button>
              )}
            </div>

            {groupLink && (
              <div className="mt-3 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-900">
                Share this link with friends:{' '}
                <a href={groupLink} className="font-mono font-semibold underline" target="_blank" rel="noreferrer">
                  {groupLink}
                </a>
              </div>
            )}
          </div>

          <div className="grid gap-3 md:grid-cols-2">
            {selected.dishes.map((dish) => (
              <div
                key={dish.id}
                className={`rounded-xl border bg-white p-4 flex items-start justify-between gap-3 ${
                  dish.safe_for_user ? 'border-stone-200' : 'border-red-100 bg-red-50/30'
                }`}
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span
                      className={`h-2.5 w-2.5 rounded-full shrink-0 ${
                        dish.veg_type === 'veg'
                          ? 'bg-emerald-600'
                          : dish.veg_type === 'egg'
                            ? 'bg-amber-500'
                            : 'bg-red-600'
                      }`}
                    />
                    <span className="text-sm font-semibold text-stone-900 truncate">
                      {dish.name}
                    </span>
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-stone-500">
                    <span className="font-bold text-stone-900">₹{dish.price}</span>
                    <span className="inline-flex items-center gap-0.5">
                      <Star className="h-3 w-3 fill-amber-400 text-amber-400" /> {dish.rating}
                    </span>
                    <span className="inline-flex items-center gap-0.5">
                      <Flame className="h-3 w-3 text-orange-500" /> {dish.spice_level}/5
                    </span>
                    <span>{dish.eta_minutes} min</span>
                    {dish.jain_friendly && (
                      <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">
                        Jain
                      </span>
                    )}
                    {dish.allergens.length > 0 && (
                      <span className="rounded bg-stone-100 px-1.5 py-0.5 text-[10px] text-stone-600">
                        Contains: {dish.allergens.join(', ')}
                      </span>
                    )}
                  </div>
                  {!dish.safe_for_user && dish.blocked_reasons && (
                    <div className="mt-1.5 text-[11px] font-medium text-red-700">
                      {dish.blocked_reasons[0]}
                    </div>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => handleAdd(dish)}
                  className={`shrink-0 inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                    dish.safe_for_user
                      ? 'bg-orange-600 text-white hover:bg-orange-700'
                      : 'border border-red-200 bg-white text-red-600 hover:bg-red-50'
                  }`}
                  title={dish.safe_for_user ? 'Add to cart' : 'Test guardrail block in backend'}
                >
                  <Plus className="h-3.5 w-3.5" /> {dish.safe_for_user ? 'Add' : 'Test Block'}
                </button>
              </div>
            ))}
          </div>
        </div>
      ) : loading ? (
        <div className="py-12 text-center text-sm text-stone-500">Loading restaurants...</div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {restaurants.map((r) => (
            <button
              key={r.id}
              type="button"
              onClick={() => openMenu(r)}
              className="group rounded-2xl border border-stone-200 bg-white p-4 text-left shadow-sm hover:border-orange-300 hover:shadow-md transition-all"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-1.5">
                    <span className="font-display text-sm font-bold text-stone-900 group-hover:text-orange-700">
                      {r.name}
                    </span>
                    <span className="font-mono text-[10px] text-stone-400">{r.id}</span>
                  </div>
                  <div className="mt-0.5 text-xs text-stone-500">
                    {r.cuisine} · {'₹'.repeat(r.price_band)}
                  </div>
                </div>
                <span className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 px-2 py-0.5 text-xs font-bold text-emerald-700">
                  <Star className="h-3 w-3 fill-emerald-600 text-emerald-600" /> {r.rating}
                </span>
              </div>

              <div className="mt-3 flex flex-wrap items-center gap-2 text-[11px] text-stone-500">
                <span className="inline-flex items-center gap-1">
                  <Clock className="h-3 w-3 text-orange-500" /> ~{r.eta_minutes} min
                </span>
                <span>{r.distance_km} km</span>
                {!r.is_open ? (
                  <span className="rounded-full bg-red-100 px-2 py-0.5 text-[10px] font-bold text-red-700">
                    Closed
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">
                    <ShieldCheck className="h-3 w-3" /> Open
                  </span>
                )}
                {r.injection_detected && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800">
                    <ShieldAlert className="h-3 w-3" /> Filtered
                  </span>
                )}
              </div>

              {r.matching_dishes && r.matching_dishes.length > 0 && (
                <div className="mt-3 border-t border-stone-100 pt-2 text-[11px] text-stone-600">
                  Safe picks: {r.matching_dishes.slice(0, 2).map((d) => `${d.name} (₹${d.price})`).join(', ')}
                </div>
              )}
            </button>
          ))}
        </div>
      )}
    </div>
  );
};
