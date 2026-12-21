import React from 'react';
import {
  AlertTriangle,
  Clock,
  MapPin,
  Minus,
  Plus,
  ShieldCheck,
  ShoppingBag,
  Trash2,
} from 'lucide-react';
import type { CartView, OrderPreview } from '../types';

interface CartPanelProps {
  cart: CartView | null;
  preview: OrderPreview | null;
  highValueAcknowledged: boolean;
  busy: boolean;
  onUpdateQty: (dishId: string, qty: number) => void;
  onClear: () => void;
  onPreview: () => void;
  onConfirmOrder: (confirmationId: string, highValueConfirmed: boolean) => void;
  onAcknowledgeHighValue: () => void;
}

const VegDot: React.FC<{ type: 'veg' | 'egg' | 'nonveg' }> = ({ type }) => {
  const color =
    type === 'veg'
      ? 'bg-[#D6F85A]'
      : type === 'egg'
        ? 'bg-amber-300'
        : 'bg-rose-400';
  const title = type === 'veg' ? 'Vegetarian' : type === 'egg' ? 'Egg' : 'Non-veg';
  return <span title={title} className={`inline-block h-2 w-2 shrink-0 rounded-full ${color}`} />;
};

export const CartPanel: React.FC<CartPanelProps> = ({
  cart,
  preview,
  highValueAcknowledged,
  busy,
  onUpdateQty,
  onClear,
  onPreview,
  onConfirmOrder,
  onAcknowledgeHighValue,
}) => {
  const isEmpty = !cart || cart.items.length === 0;

  return (
    <aside className="flex h-full flex-col border-l border-white/12 bg-black/15 backdrop-blur-xl">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-white/12 px-5 py-4">
        <div className="flex items-center gap-2.5">
          <ShoppingBag className="h-4 w-4 text-white/80" />
          <h2 className="text-sm font-medium tracking-[-0.01em] text-white">Your Bag</h2>
          {!isEmpty && (
            <span className="au-badge-lime px-2 py-0.5 font-mono text-[10px] tabular-nums">
              {cart.item_count}
            </span>
          )}
        </div>
        {!isEmpty && (
          <button
            type="button"
            onClick={onClear}
            disabled={busy}
            className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] text-white/60 transition hover:bg-white/10 hover:text-rose-200"
          >
            <Trash2 className="h-3 w-3" /> Clear
          </button>
        )}
      </div>

      {isEmpty ? (
        <div className="flex flex-1 flex-col items-center justify-center p-8 text-center">
          <div className="au-glass mb-4 flex h-14 w-14 items-center justify-center rounded-full">
            <ShoppingBag className="h-5 w-5 text-white/65" />
          </div>
          <p className="text-sm font-medium text-white">Your bag is empty</p>
          <p className="mt-1.5 max-w-[210px] text-xs font-light leading-relaxed text-white/55">
            Ask Genie for a meal or browse the catalog. Every dish is checked against your safety
            profile.
          </p>
        </div>
      ) : (
        <>
          <div className="flex-1 space-y-4 overflow-y-auto p-5">
            <div className="au-glass-subtle rounded-2xl p-3.5">
              <div className="text-sm font-medium text-white">{cart.restaurant_name}</div>
              <div className="mt-1.5 space-y-1 text-xs text-white/60">
                {cart.eta_minutes !== null && (
                  <div className="inline-flex items-center gap-1.5 text-[#D6F85A]">
                    <Clock className="h-3.5 w-3.5" /> Arrives in ~{cart.eta_minutes} min
                  </div>
                )}
                <div className="flex items-start gap-1.5">
                  <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-white/45" />
                  <span className="line-clamp-2 font-light">{cart.delivery_address}</span>
                </div>
              </div>
            </div>

            {/* Safety status pills */}
            <div className="flex flex-wrap gap-1.5">
              <span
                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] ${
                  cart.safety_checks.diet_ok ? 'au-badge-lime' : 'au-badge-danger'
                }`}
              >
                <ShieldCheck className="h-3 w-3" />
                Diet {cart.safety_checks.diet_ok ? 'OK' : 'Alert'}
              </span>
              <span
                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] ${
                  cart.safety_checks.allergens_ok ? 'au-badge-lime' : 'au-badge-danger'
                }`}
              >
                <ShieldCheck className="h-3 w-3" />
                Allergens {cart.safety_checks.allergens_ok ? 'Clear' : 'Alert'}
              </span>
              {cart.requires_high_value_confirmation && (
                <span className="inline-flex items-center gap-1 rounded-full border border-amber-300/40 bg-amber-400/15 px-2.5 py-0.5 text-[10px] font-medium text-amber-200">
                  <AlertTriangle className="h-3 w-3" /> &gt;₹2,000 Gate
                </span>
              )}
            </div>

            {/* Items */}
            <div className="au-glass-subtle divide-y divide-white/10 rounded-2xl">
              {cart.items.map((item) => (
                <div key={item.dish_id} className="flex items-start justify-between gap-3 p-3.5">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <VegDot type={item.veg_type} />
                      <span className="truncate text-xs font-medium text-white">{item.name}</span>
                    </div>
                    <div className="mt-1.5 flex flex-wrap items-center gap-1.5 font-mono text-[10px] text-white/55">
                      <span>₹{item.unit_price}</span>
                      {item.jain_friendly && (
                        <span className="rounded-full bg-white/10 px-1.5 py-0.5 text-[9px] text-[#D6F85A]">
                          Jain
                        </span>
                      )}
                      {item.spice_level > 0 && <span>· Spice {item.spice_level}/5</span>}
                    </div>
                  </div>
                  <div className="flex shrink-0 flex-col items-end gap-1.5">
                    <div className="flex items-center rounded-full border border-white/16 bg-white/6">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => onUpdateQty(item.dish_id, item.quantity - 1)}
                        className="rounded-l-full p-1.5 text-white/75 transition hover:bg-white/12 hover:text-white"
                        aria-label="Decrease quantity"
                      >
                        <Minus className="h-3 w-3" />
                      </button>
                      <span className="w-5 text-center font-mono text-[11px] tabular-nums text-white">
                        {item.quantity}
                      </span>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => onUpdateQty(item.dish_id, item.quantity + 1)}
                        className="rounded-r-full p-1.5 text-white/75 transition hover:bg-white/12 hover:text-white"
                        aria-label="Increase quantity"
                      >
                        <Plus className="h-3 w-3" />
                      </button>
                    </div>
                    <span className="font-mono text-xs tabular-nums text-white/90">
                      ₹{item.line_total}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Summary Footer */}
          <div className="space-y-3.5 border-t border-white/12 bg-black/15 p-5">
            <div className="space-y-1.5 font-mono text-xs tabular-nums text-white/65">
              <div className="flex justify-between">
                <span>Subtotal</span>
                <span className="text-white/90">₹{cart.subtotal}</span>
              </div>
              <div className="flex justify-between">
                <span>Delivery</span>
                <span className={cart.delivery_fee === 0 ? 'text-[#D6F85A]' : 'text-white/90'}>
                  {cart.delivery_fee === 0 ? 'Complimentary' : `₹${cart.delivery_fee}`}
                </span>
              </div>
              <div className="flex justify-between">
                <span>GST (5%)</span>
                <span className="text-white/90">₹{cart.taxes}</span>
              </div>
              <div className="flex justify-between border-t border-white/12 pt-2.5 text-sm font-medium text-white">
                <span className="font-sans">Total</span>
                <span>₹{cart.total}</span>
              </div>
            </div>

            {!preview ? (
              <button
                type="button"
                disabled={busy}
                onClick={onPreview}
                className="au-pill-primary w-full py-3 text-xs tracking-wide"
              >
                Preview Order &amp; Get Confirm ID
              </button>
            ) : preview.requires_high_value_confirmation && !highValueAcknowledged ? (
              <div className="space-y-2.5">
                <div className="rounded-2xl border border-amber-300/35 bg-amber-400/12 p-3 text-xs text-amber-100">
                  <div className="flex items-center gap-1.5 font-medium">
                    <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                    High-value order · ₹{preview.total}
                  </div>
                  <p className="mt-1 text-[11px] font-light text-amber-100/80">
                    Exceeds ₹2,000. Second explicit confirmation is required before placing.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onAcknowledgeHighValue}
                  className="au-pill-ghost w-full border-amber-300/50 py-2.5 text-xs text-amber-100 hover:bg-amber-400/20"
                >
                  Confirm ₹{preview.total} Order
                </button>
              </div>
            ) : (
              <div className="space-y-2">
                <div className="truncate rounded-full border border-white/14 bg-white/6 px-3 py-1.5 text-center font-mono text-[10px] text-white/70">
                  {preview.confirmation_id}
                </div>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    onConfirmOrder(
                      preview.confirmation_id,
                      preview.requires_high_value_confirmation
                    )
                  }
                  className="au-pill-primary w-full py-3 text-xs tracking-wide"
                >
                  Place Order · ₹{preview.total}
                </button>
              </div>
            )}
          </div>
        </>
      )}
    </aside>
  );
};
