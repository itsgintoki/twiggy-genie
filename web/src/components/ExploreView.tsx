import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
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
      onToast(`Added ${dish.name} to order ticket`, 'ok');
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
      onToast('Group order link copied!', 'ok');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Could not create group order', 'err');
    }
  };

  return (
    <div className="flex-1 overflow-y-auto p-4 lg:p-6">
      <div className="nb-card mb-5 flex flex-wrap items-center gap-2 bg-[#FFE14D] p-3">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#111111]" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && loadRestaurants()}
            placeholder="Search dish, restaurant, or ID (e.g. R007, R013)..."
            className="nb-input w-full py-2 pl-9 pr-3 text-sm font-medium"
          />
        </div>
        <select
          value={city}
          onChange={(e) => setCity(e.target.value)}
          className="nb-input px-3 py-2 font-mono text-xs font-bold uppercase"
        >
          {CITIES.map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
        <select
          value={cuisine}
          onChange={(e) => setCuisine(e.target.value)}
          className="nb-input px-3 py-2 font-mono text-xs font-bold uppercase"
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
          placeholder="MAX ₹"
          className="nb-input w-24 px-3 py-2 font-mono text-xs font-bold"
        />
        <label className="inline-flex cursor-pointer items-center gap-1.5 border-2 border-[#111111] bg-white px-3 py-2 font-mono text-[11px] font-bold uppercase">
          <input
            type="checkbox"
            checked={onlyOpen}
            onChange={(e) => setOnlyOpen(e.target.checked)}
            className="h-3.5 w-3.5 accent-[#FF5C1A]"
          />
          Open only
        </label>
        <button
          type="button"
          onClick={loadRestaurants}
          className="nb-btn bg-[#111111] px-4 py-2 font-display text-xs font-bold uppercase text-[#FFE14D]"
        >
          Filter
        </button>
      </div>

      {selected ? (
        <div className="space-y-4">
          <button
            type="button"
            onClick={() => setSelected(null)}
            className="nb-btn inline-flex items-center gap-1.5 bg-white px-3 py-1.5 font-mono text-xs font-bold uppercase text-[#111111]"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Back to List
          </button>

          <div className="nb-card-lg bg-white p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="font-display text-2xl font-bold uppercase text-[#111111]">
                    {selected.restaurant.name}
                  </h2>
                  <span className="nb-stamp bg-[#111111] px-2 py-0.5 text-[11px] text-[#FFE14D]">
                    {selected.restaurant.id}
                  </span>
                  {!selected.restaurant.is_open && (
                    <span className="nb-stamp bg-[#FF3B5C] px-2 py-0.5 text-[10px] text-white">
                      CLOSED
                    </span>
                  )}
                  {selected.restaurant.injection_detected && (
                    <span className="nb-stamp inline-flex items-center gap-1 bg-[#FFE14D] px-2 py-0.5 text-[10px] text-[#111111]">
                      <ShieldAlert className="h-3 w-3" /> INJECTION STRIPPED
                    </span>
                  )}
                </div>
                <p className="mt-1.5 font-mono text-xs font-medium text-neutral-700">
                  {selected.restaurant.cuisine} · {selected.restaurant.city} ·{' '}
                  {selected.restaurant.open_hours} · ~{selected.restaurant.eta_minutes}m ETA (
                  {selected.restaurant.distance_km}km)
                </p>
                <p className="mt-2 border-l-4 border-[#5CE1FF] pl-3 text-xs font-medium text-neutral-800">
                  {selected.restaurant.description_sanitized}
                </p>
              </div>
              {selected.restaurant.is_open && (
                <button
                  type="button"
                  onClick={() => handleCreateGroup(selected.restaurant.id)}
                  className="nb-btn inline-flex items-center gap-1.5 bg-[#5CE1FF] px-3.5 py-2 font-mono text-xs font-bold uppercase text-[#111111]"
                >
                  <Users className="h-4 w-4" /> Start Group Link
                </button>
              )}
            </div>

            {groupLink && (
              <div className="mt-3 border-2 border-[#111111] bg-[#B8F255] px-3 py-2 font-mono text-xs font-bold text-[#111111]">
                SHARE LINK:{' '}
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
                className={`nb-card p-4 flex items-start justify-between gap-3 ${
                  dish.safe_for_user ? 'bg-white' : 'bg-[#FFE4E8]'
                }`}
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span
                      className={`inline-flex h-5 w-5 shrink-0 items-center justify-center border-2 border-[#111111] font-mono text-[10px] font-bold ${
                        dish.veg_type === 'veg'
                          ? 'bg-[#B8F255] text-[#111111]'
                          : dish.veg_type === 'egg'
                            ? 'bg-[#FFE14D] text-[#111111]'
                            : 'bg-[#FF3B5C] text-white'
                      }`}
                    >
                      {dish.veg_type === 'veg' ? 'V' : dish.veg_type === 'egg' ? 'E' : 'N'}
                    </span>
                    <span className="font-display text-sm font-bold text-[#111111] truncate">
                      {dish.name}
                    </span>
                  </div>
                  <div className="mt-2 flex flex-wrap items-center gap-1.5 font-mono text-[11px] font-bold text-neutral-700">
                    <span className="border-2 border-[#111111] bg-[#FFE14D] px-1.5 py-0.5 text-[#111111]">
                      ₹{dish.price}
                    </span>
                    <span className="inline-flex items-center gap-0.5 border border-[#111111] bg-white px-1.5 py-0.5">
                      <Star className="h-3 w-3 fill-[#FF5C1A] text-[#FF5C1A]" /> {dish.rating}
                    </span>
                    <span className="inline-flex items-center gap-0.5 border border-[#111111] bg-white px-1.5 py-0.5">
                      <Flame className="h-3 w-3 text-[#FF5C1A]" /> {dish.spice_level}/5
                    </span>
                    <span>{dish.eta_minutes}m</span>
                    {dish.jain_friendly && (
                      <span className="nb-stamp bg-[#B8F255] px-1.5 py-0.5 text-[9px]">JAIN</span>
                    )}
                    {dish.allergens.length > 0 && (
                      <span className="border border-[#111111] bg-white px-1.5 py-0.5 text-[10px]">
                        CONTAINS: {dish.allergens.join(', ').toUpperCase()}
                      </span>
                    )}
                  </div>
                  {!dish.safe_for_user && dish.blocked_reasons && (
                    <div className="mt-2 border-2 border-[#111111] bg-[#FF3B5C] px-2 py-1 text-[11px] font-bold text-white">
                      {dish.blocked_reasons[0]}
                    </div>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => handleAdd(dish)}
                  className={`nb-btn shrink-0 inline-flex items-center gap-1 px-3 py-1.5 font-mono text-xs font-bold uppercase ${
                    dish.safe_for_user
                      ? 'bg-[#FF5C1A] text-white'
                      : 'bg-white text-[#FF3B5C] hover:bg-[#FF3B5C] hover:text-white'
                  }`}
                  title={dish.safe_for_user ? 'Add to cart' : 'Verify hard guardrail block'}
                >
                  <Plus className="h-3.5 w-3.5" /> {dish.safe_for_user ? 'Add' : 'Test Block'}
                </button>
              </div>
            ))}
          </div>
        </div>
      ) : loading ? (
        <div className="nb-card bg-white p-12 text-center font-mono text-sm font-bold uppercase">
          Loading catalog...
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {restaurants.map((r) => (
            <button
              key={r.id}
              type="button"
              onClick={() => openMenu(r)}
              className="nb-btn flex flex-col justify-between bg-white p-4 text-left"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-display text-base font-bold text-[#111111]">
                        {r.name}
                      </span>
                      <span className="border border-[#111111] bg-[#FFF8EB] px-1 font-mono text-[10px] font-bold">
                        {r.id}
                      </span>
                    </div>
                    <div className="mt-0.5 font-mono text-[11px] font-bold uppercase text-neutral-600">
                      {r.cuisine} · {'₹'.repeat(r.price_band)}
                    </div>
                  </div>
                  <span className="nb-stamp inline-flex items-center gap-1 bg-[#B8F255] px-2 py-0.5 text-xs">
                    <Star className="h-3 w-3 fill-[#111111] text-[#111111]" /> {r.rating}
                  </span>
                </div>

                <div className="mt-3 flex flex-wrap items-center gap-1.5 font-mono text-[10px] font-bold">
                  <span className="inline-flex items-center gap-1 border border-[#111111] bg-[#FFF8EB] px-1.5 py-0.5">
                    <Clock className="h-3 w-3 text-[#FF5C1A]" /> ~{r.eta_minutes}m
                  </span>
                  <span className="border border-[#111111] bg-[#FFF8EB] px-1.5 py-0.5">
                    {r.distance_km}km
                  </span>
                  {!r.is_open ? (
                    <span className="nb-stamp bg-[#FF3B5C] px-1.5 py-0.5 text-[9px] text-white">
                      CLOSED
                    </span>
                  ) : (
                    <span className="nb-stamp inline-flex items-center gap-1 bg-[#B8F255] px-1.5 py-0.5 text-[9px]">
                      <ShieldCheck className="h-3 w-3" /> OPEN
                    </span>
                  )}
                  {r.injection_detected && (
                    <span className="nb-stamp inline-flex items-center gap-1 bg-[#FFE14D] px-1.5 py-0.5 text-[9px]">
                      <ShieldAlert className="h-3 w-3" /> FILTERED
                    </span>
                  )}
                </div>
              </div>

              {r.matching_dishes && r.matching_dishes.length > 0 && (
                <div className="mt-3 border-t-2 border-dashed border-[#111111] pt-2 text-[11px] font-semibold text-neutral-800">
                  Safe:{' '}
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
  );
};
