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
        <div className="ed-surface mb-6 flex flex-wrap items-center gap-2.5 rounded-3xl p-3">
          <div className="relative min-w-[200px] flex-1">
            <Search className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8A837A]" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && loadRestaurants()}
              placeholder="Search dishes, kitchens, or ID (e.g. R007, R013)..."
              className="ed-input w-full rounded-full py-2 pl-10 pr-4 text-sm"
            />
          </div>
          <select
            value={city}
            onChange={(e) => setCity(e.target.value)}
            className="ed-input rounded-full px-3.5 py-2 text-xs font-medium"
          >
            {CITIES.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
          <select
            value={cuisine}
            onChange={(e) => setCuisine(e.target.value)}
            className="ed-input rounded-full px-3.5 py-2 text-xs font-medium"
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
            className="ed-input w-24 rounded-full px-3.5 py-2 font-mono text-xs tabular-nums"
          />
          <label className="inline-flex cursor-pointer items-center gap-2 rounded-full border border-[#E6DFD4] bg-[#FAF8F4] px-3.5 py-2 text-xs font-medium text-[#5C564F]">
            <input
              type="checkbox"
              checked={onlyOpen}
              onChange={(e) => setOnlyOpen(e.target.checked)}
              className="h-3.5 w-3.5 accent-[#181614]"
            />
            Open only
          </label>
          <button
            type="button"
            onClick={loadRestaurants}
            className="ed-pill-primary px-5 py-2 text-xs"
          >
            Filter
          </button>
        </div>

        {selected ? (
          <div className="space-y-5">
            <button
              type="button"
              onClick={() => setSelected(null)}
              className="ed-pill-ghost inline-flex items-center gap-2 px-4 py-1.5 text-xs"
            >
              <ArrowLeft className="h-3.5 w-3.5" /> Back to Kitchens
            </button>

            <div className="ed-surface rounded-3xl p-6">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <div className="flex flex-wrap items-center gap-2.5">
                    <h2 className="text-2xl font-semibold tracking-[-0.03em] text-[#181614]">
                      {selected.restaurant.name}
                    </h2>
                    <span className="ed-badge-neutral px-2.5 py-0.5 font-mono text-[10px]">
                      {selected.restaurant.id}
                    </span>
                    {!selected.restaurant.is_open && (
                      <span className="ed-badge-danger px-2.5 py-0.5 text-[10px]">Closed</span>
                    )}
                    {selected.restaurant.injection_detected && (
                      <span className="ed-badge-amber inline-flex items-center gap-1 px-2.5 py-0.5 text-[10px]">
                        <ShieldAlert className="h-3 w-3" /> Injection Stripped
                      </span>
                    )}
                  </div>
                  <p className="mt-1.5 text-xs text-[#5C564F]">
                    {selected.restaurant.cuisine} · {selected.restaurant.city} ·{' '}
                    {selected.restaurant.open_hours} · ~{selected.restaurant.eta_minutes} min (
                    {selected.restaurant.distance_km} km)
                  </p>
                  <p className="mt-3 max-w-2xl border-l-2 border-[#C84B31]/35 pl-3.5 text-xs leading-relaxed text-[#5C564F]">
                    {selected.restaurant.description_sanitized}
                  </p>
                </div>
                {selected.restaurant.is_open && (
                  <button
                    type="button"
                    onClick={() => handleCreateGroup(selected.restaurant.id)}
                    className="ed-pill-ghost inline-flex items-center gap-2 px-4 py-2 text-xs"
                  >
                    <Users className="h-3.5 w-3.5" /> Start Group Link
                  </button>
                )}
              </div>

              {groupLink && (
                <div className="mt-4 rounded-2xl border border-[#1B6B4A]/20 bg-[#E6F2EC] px-4 py-2.5 font-mono text-xs text-[#1B6B4A]">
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
                  className={`flex items-start justify-between gap-3 rounded-2xl p-4 transition ${
                    dish.safe_for_user
                      ? 'ed-surface-hover'
                      : 'border border-[#F5C9C9] bg-[#FDF6F6]'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span
                        className={`inline-flex h-2.5 w-2.5 shrink-0 items-center justify-center rounded-sm border ${
                          dish.veg_type === 'veg'
                            ? 'border-[#1B6B4A]'
                            : dish.veg_type === 'egg'
                              ? 'border-[#C58A16]'
                              : 'border-[#A62B2B]'
                        }`}
                      >
                        <span
                          className={`h-1 w-1 rounded-full ${
                            dish.veg_type === 'veg'
                              ? 'bg-[#1B6B4A]'
                              : dish.veg_type === 'egg'
                                ? 'bg-[#C58A16]'
                                : 'bg-[#A62B2B]'
                          }`}
                        />
                      </span>
                      <span className="truncate text-sm font-semibold text-[#181614]">
                        {dish.name}
                      </span>
                    </div>
                    <div className="mt-2 flex flex-wrap items-center gap-2 font-mono text-[11px] tabular-nums text-[#5C564F]">
                      <span className="font-semibold text-[#181614]">₹{dish.price}</span>
                      <span className="inline-flex items-center gap-1">
                        <Star className="h-3 w-3 fill-[#C84B31] text-[#C84B31]" /> {dish.rating}
                      </span>
                      <span className="inline-flex items-center gap-0.5">
                        <Flame className="h-3 w-3 text-[#C58A16]" /> {dish.spice_level}/5
                      </span>
                      <span>{dish.eta_minutes}m</span>
                      {dish.jain_friendly && (
                        <span className="rounded-full bg-[#E6F2EC] px-2 py-0.5 text-[9px] font-semibold text-[#1B6B4A]">
                          Jain
                        </span>
                      )}
                      {dish.allergens.length > 0 && (
                        <span className="text-[10px] text-[#8A837A]">
                          Contains: {dish.allergens.join(', ')}
                        </span>
                      )}
                    </div>
                    {!dish.safe_for_user && dish.blocked_reasons && (
                      <div className="mt-2 rounded-xl bg-[#FDEEEE] px-2.5 py-1.5 text-[11px] text-[#A62B2B]">
                        {dish.blocked_reasons[0]}
                      </div>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => handleAdd(dish)}
                    className={`shrink-0 inline-flex items-center gap-1 rounded-full px-3.5 py-1.5 text-xs font-medium transition ${
                      dish.safe_for_user
                        ? 'ed-pill-primary'
                        : 'border border-[#E5B8B8] bg-white text-[#A62B2B] hover:bg-[#FDEEEE]'
                    }`}
                  >
                    <Plus className="h-3.5 w-3.5" /> {dish.safe_for_user ? 'Add' : 'Test Block'}
                  </button>
                </div>
              ))}
            </div>
          </div>
        ) : loading ? (
          <div className="ed-surface rounded-3xl p-14 text-center text-sm text-[#8A837A]">
            Curating kitchens...
          </div>
        ) : (
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {restaurants.map((r) => (
              <button
                key={r.id}
                type="button"
                onClick={() => openMenu(r)}
                className="ed-surface-hover flex flex-col justify-between rounded-3xl p-5 text-left"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="truncate text-[15px] font-semibold tracking-[-0.01em] text-[#181614]">
                          {r.name}
                        </span>
                        <span className="font-mono text-[10px] text-[#8A837A]">{r.id}</span>
                      </div>
                      <div className="mt-1 text-xs text-[#5C564F]">
                        {r.cuisine} · {'₹'.repeat(r.price_band)}
                      </div>
                    </div>
                    <span className="ed-badge-neutral inline-flex shrink-0 items-center gap-1 px-2.5 py-0.5 font-mono text-[11px] font-semibold text-[#181614]">
                      <Star className="h-3 w-3 fill-[#C84B31] text-[#C84B31]" /> {r.rating}
                    </span>
                  </div>

                  <div className="mt-4 flex flex-wrap items-center gap-2 text-[11px] text-[#5C564F]">
                    <span className="inline-flex items-center gap-1">
                      <Clock className="h-3 w-3 text-[#1B6B4A]" /> ~{r.eta_minutes} min
                    </span>
                    <span>·</span>
                    <span>{r.distance_km} km</span>
                    {!r.is_open ? (
                      <span className="ed-badge-danger ml-auto px-2 py-0.5 text-[9px]">Closed</span>
                    ) : r.injection_detected ? (
                      <span className="ed-badge-amber ml-auto inline-flex items-center gap-1 px-2 py-0.5 text-[9px]">
                        <ShieldAlert className="h-2.5 w-2.5" /> Filtered
                      </span>
                    ) : (
                      <span className="ed-badge-emerald ml-auto px-2 py-0.5 text-[9px]">Open</span>
                    )}
                  </div>
                </div>

                {r.matching_dishes && r.matching_dishes.length > 0 && (
                  <div className="mt-4 border-t border-[#EFEAE1] pt-3 text-[11px] text-[#5C564F]">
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
