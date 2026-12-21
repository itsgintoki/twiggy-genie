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
  CUISINE_IMAGES,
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

  const allergenKey = user.allergens.join(',');

  useEffect(() => {
    loadRestaurants();
    if (selected) {
      api
        .menu(selected.restaurant.id)
        .then((res) => setSelected({ restaurant: res.restaurant, dishes: res.dishes }))
        .catch(() => {});
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [city, cuisine, onlyOpen, user.diet, allergenKey]);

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
          try {
            await api.addToCart(dish.id, 1, true);
            onAddedToCart();
            onToast(`Switched bag & added ${dish.name}`, 'ok');
          } catch (replaceErr) {
            onToast(
              replaceErr instanceof Error ? replaceErr.message : 'Could not add dish',
              'err'
            );
          }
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
            <Search className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#7A7771]" />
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
          <label className="inline-flex cursor-pointer items-center gap-2 rounded-full border border-[#E5E2DC] bg-[#F8F7F4] px-3.5 py-2 text-xs font-medium text-[#52504C]">
            <input
              type="checkbox"
              checked={onlyOpen}
              onChange={(e) => setOnlyOpen(e.target.checked)}
              className="h-3.5 w-3.5 accent-[#111111]"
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

        {/* One-tap cuisine photo cards */}
        {!selected && (
          <>
            <div className="mb-5 flex gap-2.5 overflow-x-auto pb-1">
              <button
                type="button"
                onClick={() => setCuisine('')}
                className={`group flex shrink-0 flex-col items-center gap-1.5 rounded-2xl border p-2 text-center transition ${
                  cuisine === ''
                    ? 'border-[#111111] bg-[#111111] text-white'
                    : 'border-[#E5E2DC] bg-white text-[#52504C] hover:border-[#D97706]/50 hover:bg-[#FFFBEB]'
                }`}
              >
                <div className="flex h-12 w-20 items-center justify-center rounded-xl bg-[#EFEDE8] font-editorial text-sm font-medium text-[#111111]">
                  All
                </div>
                <span className="text-[10px] font-semibold tracking-wide">All Cuisines</span>
              </button>
              {CUISINE_OPTIONS.map((cat) => {
                const active = cuisine === cat;
                const img = CUISINE_IMAGES[cat];
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setCuisine(active ? '' : cat)}
                    className={`group flex shrink-0 flex-col items-center gap-1.5 rounded-2xl border p-2 text-center transition ${
                      active
                        ? 'border-[#111111] bg-[#111111] text-white'
                        : 'border-[#E5E2DC] bg-white text-[#52504C] hover:border-[#D97706]/50 hover:bg-[#FFFBEB]'
                    }`}
                  >
                    {img ? (
                      <img
                        src={img}
                        alt={cat}
                        className="h-12 w-20 rounded-xl object-cover transition duration-300 group-hover:scale-[1.03]"
                      />
                    ) : (
                      <div className="flex h-12 w-20 items-center justify-center rounded-xl bg-[#F0FDFA] font-editorial text-xs font-medium text-[#0F766E]">
                        {cat}
                      </div>
                    )}
                    <span className="text-[10px] font-semibold tracking-wide">{cat}</span>
                  </button>
                );
              })}
            </div>

            {/* Subtle featured editorial banner */}
            <div className="ed-surface mb-6 grid items-center gap-4 overflow-hidden rounded-3xl p-4 sm:grid-cols-[180px_1fr] sm:p-5">
              <div className="overflow-hidden rounded-2xl bg-[#EFEDE8]">
                <img
                  src={(cuisine && CUISINE_IMAGES[cuisine]) || '/hero-dish.jpg'}
                  alt={cuisine || 'Curated kitchen dish'}
                  className="aspect-[16/10] w-full object-cover sm:aspect-[4/3]"
                />
              </div>
              <div className="px-1">
                <div className="inline-flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.16em] text-[#B45309]">
                  <span className="h-1.5 w-1.5 rounded-full bg-[#D97706]" />
                  {cuisine ? `${cuisine} in ${city}` : `Curated in ${city}`}
                </div>
                <h2 className="font-editorial mt-1.5 text-2xl font-medium tracking-[-0.025em] text-[#111111]">
                  Every dish screened for{' '}
                  <span className="font-wordmark font-normal">{user.diet}</span> safety
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-[#52504C]">
                  {user.allergens.length > 0
                    ? `Allergens blocked in code: ${user.allergens.join(', ')}. Try clicking "Test Block" on any flagged dish.`
                    : 'Zero allergen exclusions set. Update your safety profile anytime from the header.'}
                </p>
              </div>
            </div>
          </>
        )}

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
                    <h2 className="text-2xl font-semibold tracking-[-0.03em] text-[#111111]">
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
                  <p className="mt-1.5 text-xs text-[#52504C]">
                    {selected.restaurant.cuisine} · {selected.restaurant.city} ·{' '}
                    {selected.restaurant.open_hours} · ~{selected.restaurant.eta_minutes} min (
                    {selected.restaurant.distance_km} km)
                  </p>
                  <p className="mt-3 max-w-2xl border-l-2 border-[#D97706]/35 pl-3.5 text-xs leading-relaxed text-[#52504C]">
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
                <div className="mt-4 rounded-2xl border border-[#0F766E]/20 bg-[#F0FDFA] px-4 py-2.5 font-mono text-xs text-[#0F766E]">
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
                      : 'border border-[#FECDD3] bg-[#FFF5F6]'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span
                        className={`inline-flex h-2.5 w-2.5 shrink-0 items-center justify-center rounded-sm border ${
                          dish.veg_type === 'veg'
                            ? 'border-[#0F766E]'
                            : dish.veg_type === 'egg'
                              ? 'border-[#D97706]'
                              : 'border-[#BE123C]'
                        }`}
                      >
                        <span
                          className={`h-1 w-1 rounded-full ${
                            dish.veg_type === 'veg'
                              ? 'bg-[#0F766E]'
                              : dish.veg_type === 'egg'
                                ? 'bg-[#D97706]'
                                : 'bg-[#BE123C]'
                          }`}
                        />
                      </span>
                      <span className="truncate text-sm font-semibold text-[#111111]">
                        {dish.name}
                      </span>
                    </div>
                    <div className="mt-2 flex flex-wrap items-center gap-2 font-mono text-[11px] tabular-nums text-[#52504C]">
                      <span className="font-semibold text-[#111111]">₹{dish.price}</span>
                      <span className="inline-flex items-center gap-1">
                        <Star className="h-3 w-3 fill-[#D97706] text-[#D97706]" /> {dish.rating}
                      </span>
                      <span className="inline-flex items-center gap-0.5">
                        <Flame className="h-3 w-3 text-[#D97706]" /> {dish.spice_level}/5
                      </span>
                      <span>{dish.eta_minutes}m</span>
                      {dish.jain_friendly && (
                        <span className="rounded-full bg-[#F0FDFA] px-2 py-0.5 text-[9px] font-semibold text-[#0F766E]">
                          Jain
                        </span>
                      )}
                      {dish.allergens.length > 0 && (
                        <span className="text-[10px] text-[#7A7771]">
                          Contains: {dish.allergens.join(', ')}
                        </span>
                      )}
                    </div>
                    {!dish.safe_for_user && dish.blocked_reasons && (
                      <div className="mt-2 rounded-xl bg-[#FFF1F2] px-2.5 py-1.5 text-[11px] text-[#BE123C]">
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
                        : 'border border-[#FDA4AF] bg-white text-[#BE123C] hover:bg-[#FFF1F2]'
                    }`}
                  >
                    <Plus className="h-3.5 w-3.5" /> {dish.safe_for_user ? 'Add' : 'Test Block'}
                  </button>
                </div>
              ))}
            </div>
          </div>
        ) : loading ? (
          <div className="ed-surface rounded-3xl p-14 text-center text-sm text-[#7A7771]">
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
                        <span className="truncate text-[15px] font-semibold tracking-[-0.01em] text-[#111111]">
                          {r.name}
                        </span>
                        <span className="font-mono text-[10px] text-[#7A7771]">{r.id}</span>
                      </div>
                      <div className="mt-1 text-xs text-[#52504C]">
                        {r.cuisine} · {'₹'.repeat(r.price_band)}
                      </div>
                    </div>
                    <span className="ed-badge-neutral inline-flex shrink-0 items-center gap-1 px-2.5 py-0.5 font-mono text-[11px] font-semibold text-[#111111]">
                      <Star className="h-3 w-3 fill-[#D97706] text-[#D97706]" /> {r.rating}
                    </span>
                  </div>

                  <div className="mt-4 flex flex-wrap items-center gap-2 text-[11px] text-[#52504C]">
                    <span className="inline-flex items-center gap-1">
                      <Clock className="h-3 w-3 text-[#0F766E]" /> ~{r.eta_minutes} min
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
                  <div className="mt-4 border-t border-[#EFEDE8] pt-3 text-[11px] text-[#52504C]">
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
