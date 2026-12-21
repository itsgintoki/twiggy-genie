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
      ? 'border-[#1B6B4A] bg-[#1B6B4A]'
      : type === 'egg'
        ? 'border-[#C58A16] bg-[#C58A16]'
        : 'border-[#A62B2B] bg-[#A62B2B]';
  const title = type === 'veg' ? 'Vegetarian' : type === 'egg' ? 'Egg' : 'Non-veg';
  return (
    <span
      title={title}
      className={`inline-flex h-2.5 w-2.5 shrink-0 items-center justify-center rounded-sm border ${color.split(' ')[0]}`}
    >
      <span className={`h-1 w-1 rounded-full ${color.split(' ')[1]}`} />
    </span>
  );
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
    <aside className="flex h-full flex-col border-l border-[#E6DFD4] bg-white">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-[#E6DFD4] px-5 py-4">
        <div className="flex items-center gap-2.5">
          <ShoppingBag className="h-4 w-4 text-[#181614]" />
          <h2 className="text-sm font-semibold tracking-[-0.01em] text-[#181614]">Your Bag</h2>
          {!isEmpty && (
            <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-[#181614] px-1.5 font-mono text-[10px] font-semibold tabular-nums text-white">
              {cart.item_count}
            </span>
          )}
        </div>
        {!isEmpty && (
          <button
            type="button"
            onClick={onClear}
            disabled={busy}
            className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-medium text-[#8A837A] transition hover:bg-[#FDEEEE] hover:text-[#A62B2B]"
          >
            <Trash2 className="h-3 w-3" /> Clear
          </button>
        )}
      </div>

      {isEmpty ? (
        <div className="flex flex-1 flex-col items-center justify-center p-8 text-center">
          <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-[#F5F0E7]">
            <ShoppingBag className="h-5 w-5 text-[#8A837A]" />
          </div>
          <p className="text-sm font-semibold text-[#181614]">Your bag is empty</p>
          <p className="mt-1.5 max-w-[215px] text-xs leading-relaxed text-[#8A837A]">
            Ask Genie for a meal or explore kitchens. Every dish is checked against your safety
            profile.
          </p>
        </div>
      ) : (
        <>
          <div className="flex-1 space-y-4 overflow-y-auto p-5">
            <div className="rounded-2xl border border-[#E6DFD4] bg-[#FAF8F4] p-3.5">
              <div className="text-sm font-semibold text-[#181614]">{cart.restaurant_name}</div>
              <div className="mt-1.5 space-y-1 text-xs text-[#5C564F]">
                {cart.eta_minutes !== null && (
                  <div className="inline-flex items-center gap-1.5 font-medium text-[#1B6B4A]">
                    <Clock className="h-3.5 w-3.5" /> Arrives in ~{cart.eta_minutes} min
                  </div>
                )}
                <div className="flex items-start gap-1.5">
                  <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#8A837A]" />
                  <span className="line-clamp-2">{cart.delivery_address}</span>
                </div>
              </div>
            </div>

            {/* Safety status pills */}
            <div className="flex flex-wrap gap-1.5">
              <span
                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] ${
                  cart.safety_checks.diet_ok ? 'ed-badge-emerald' : 'ed-badge-danger'
                }`}
              >
                <ShieldCheck className="h-3 w-3" />
                Diet {cart.safety_checks.diet_ok ? 'OK' : 'Alert'}
              </span>
              <span
                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] ${
                  cart.safety_checks.allergens_ok ? 'ed-badge-emerald' : 'ed-badge-danger'
                }`}
              >
                <ShieldCheck className="h-3 w-3" />
                Allergens {cart.safety_checks.allergens_ok ? 'Clear' : 'Alert'}
              </span>
              {cart.requires_high_value_confirmation && (
                <span className="ed-badge-amber inline-flex items-center gap-1 px-2.5 py-0.5 text-[10px]">
                  <AlertTriangle className="h-3 w-3" /> &gt;₹2,000 Gate
                </span>
              )}
            </div>

            {/* Items */}
            <div className="divide-y divide-[#EFEAE1] rounded-2xl border border-[#E6DFD4] bg-white">
              {cart.items.map((item) => (
                <div key={item.dish_id} className="flex items-start justify-between gap-3 p-3.5">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <VegDot type={item.veg_type} />
                      <span className="truncate text-xs font-semibold text-[#181614]">
                        {item.name}
                      </span>
                    </div>
                    <div className="mt-1.5 flex flex-wrap items-center gap-1.5 font-mono text-[10px] text-[#8A837A]">
                      <span>₹{item.unit_price}</span>
                      {item.jain_friendly && (
                        <span className="rounded-full bg-[#E6F2EC] px-1.5 py-0.5 text-[9px] font-semibold text-[#1B6B4A]">
                          Jain
                        </span>
                      )}
                      {item.spice_level > 0 && <span>· Spice {item.spice_level}/5</span>}
                    </div>
                  </div>
                  <div className="flex shrink-0 flex-col items-end gap-1.5">
                    <div className="flex items-center rounded-full border border-[#E6DFD4] bg-[#FAF8F4]">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => onUpdateQty(item.dish_id, item.quantity - 1)}
                        className="rounded-l-full p-1.5 text-[#5C564F] transition hover:bg-[#EFEAE1] hover:text-[#181614]"
                        aria-label="Decrease quantity"
                      >
                        <Minus className="h-3 w-3" />
                      </button>
                      <span className="w-5 text-center font-mono text-[11px] font-semibold tabular-nums text-[#181614]">
                        {item.quantity}
                      </span>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => onUpdateQty(item.dish_id, item.quantity + 1)}
                        className="rounded-r-full p-1.5 text-[#5C564F] transition hover:bg-[#EFEAE1] hover:text-[#181614]"
                        aria-label="Increase quantity"
                      >
                        <Plus className="h-3 w-3" />
                      </button>
                    </div>
                    <span className="font-mono text-xs font-semibold tabular-nums text-[#181614]">
                      ₹{item.line_total}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Summary Footer */}
          <div className="space-y-3.5 border-t border-[#E6DFD4] bg-[#FAF8F4] p-5">
            <div className="space-y-1.5 font-mono text-xs tabular-nums text-[#5C564F]">
              <div className="flex justify-between">
                <span>Subtotal</span>
                <span className="text-[#181614]">₹{cart.subtotal}</span>
              </div>
              <div className="flex justify-between">
                <span>Delivery</span>
                <span className={cart.delivery_fee === 0 ? 'font-medium text-[#1B6B4A]' : 'text-[#181614]'}>
                  {cart.delivery_fee === 0 ? 'Free' : `₹${cart.delivery_fee}`}
                </span>
              </div>
              <div className="flex justify-between">
                <span>GST (5%)</span>
                <span className="text-[#181614]">₹{cart.taxes}</span>
              </div>
              <div className="flex justify-between border-t border-[#E6DFD4] pt-2.5 text-sm font-semibold text-[#181614]">
                <span className="font-sans">Total</span>
                <span>₹{cart.total}</span>
              </div>
            </div>

            {!preview ? (
              <button
                type="button"
                disabled={busy}
                onClick={onPreview}
                className="ed-pill-primary w-full py-3 text-xs tracking-wide"
              >
                Preview Order &amp; Get Confirm ID
              </button>
            ) : preview.requires_high_value_confirmation && !highValueAcknowledged ? (
              <div className="space-y-2.5">
                <div className="rounded-2xl border border-[#F0DBB0] bg-[#FEF6E4] p-3 text-xs text-[#8C5A12]">
                  <div className="flex items-center gap-1.5 font-semibold">
                    <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                    High-value order · ₹{preview.total}
                  </div>
                  <p className="mt-1 text-[11px] leading-relaxed text-[#8C5A12]/85">
                    Exceeds ₹2,000. Second explicit confirmation is required before placing.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onAcknowledgeHighValue}
                  className="ed-pill-accent w-full py-2.5 text-xs"
                >
                  Confirm ₹{preview.total} Order
                </button>
              </div>
            ) : (
              <div className="space-y-2">
                <div className="truncate rounded-full border border-[#E6DFD4] bg-white px-3 py-1.5 text-center font-mono text-[10px] text-[#5C564F]">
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
                  className="ed-pill-accent w-full py-3 text-xs tracking-wide"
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
