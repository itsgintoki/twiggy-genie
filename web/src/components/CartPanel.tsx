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

const VegBadge: React.FC<{ type: 'veg' | 'egg' | 'nonveg' }> = ({ type }) => {
  const styles =
    type === 'veg'
      ? 'bg-[#B8F255] text-[#111111]'
      : type === 'egg'
        ? 'bg-[#FFE14D] text-[#111111]'
        : 'bg-[#FF3B5C] text-white';
  const label = type === 'veg' ? 'V' : type === 'egg' ? 'E' : 'N';
  return (
    <span
      className={`inline-flex h-5 w-5 shrink-0 items-center justify-center border-2 border-[#111111] font-mono text-[10px] font-bold ${styles}`}
    >
      {label}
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
    <aside className="flex h-full flex-col border-l-[3px] border-[#111111] bg-[#FFF8EB]">
      {/* Receipt Header */}
      <div className="flex items-center justify-between border-b-[3px] border-[#111111] bg-[#FFE14D] px-4 py-3.5">
        <div className="flex items-center gap-2">
          <div className="flex h-7 w-7 items-center justify-center border-2 border-[#111111] bg-white">
            <ShoppingBag className="h-4 w-4 text-[#111111]" />
          </div>
          <h2 className="font-display text-sm font-bold uppercase tracking-tight text-[#111111]">
            Order Ticket
          </h2>
          {!isEmpty && (
            <span className="nb-stamp bg-[#111111] px-2 py-0.5 text-[11px] text-[#FFE14D]">
              {cart.item_count}
            </span>
          )}
        </div>
        {!isEmpty && (
          <button
            type="button"
            onClick={onClear}
            disabled={busy}
            className="nb-btn inline-flex items-center gap-1 bg-white px-2 py-1 font-mono text-[10px] font-bold uppercase text-[#111111] hover:bg-[#FF3B5C] hover:text-white"
          >
            <Trash2 className="h-3 w-3" /> Clear
          </button>
        )}
      </div>

      {isEmpty ? (
        <div className="flex flex-1 flex-col items-center justify-center p-6 text-center">
          <div className="nb-card mb-4 flex h-16 w-16 items-center justify-center bg-white -rotate-3">
            <ShoppingBag className="h-7 w-7 text-[#FF5C1A]" />
          </div>
          <p className="font-display text-base font-bold uppercase text-[#111111]">
            Bag is Empty
          </p>
          <p className="mt-2 max-w-[210px] text-xs font-medium leading-relaxed text-neutral-700">
            Prompt Genie or pick from the Menu tab. Every item is hard-checked against your diet &amp; allergens.
          </p>
        </div>
      ) : (
        <>
          <div className="flex-1 overflow-y-auto p-4 space-y-4">
            <div className="nb-card bg-white p-3">
              <div className="font-display text-sm font-bold text-[#111111]">
                {cart.restaurant_name}
              </div>
              <div className="mt-1.5 space-y-1 font-mono text-[11px] text-neutral-700">
                {cart.eta_minutes !== null && (
                  <div className="inline-flex items-center gap-1.5 font-bold text-[#111111]">
                    <Clock className="h-3.5 w-3.5 text-[#FF5C1A]" /> ETA ~{cart.eta_minutes} MIN
                  </div>
                )}
                <div className="flex items-start gap-1.5">
                  <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#111111]" />
                  <span className="line-clamp-2">{cart.delivery_address}</span>
                </div>
              </div>
            </div>

            {/* Safety Stamps */}
            <div className="flex flex-wrap gap-1.5">
              <span
                className={`nb-stamp inline-flex items-center gap-1 px-2 py-0.5 text-[10px] ${
                  cart.safety_checks.diet_ok
                    ? 'bg-[#B8F255] text-[#111111]'
                    : 'bg-[#FF3B5C] text-white'
                }`}
              >
                <ShieldCheck className="h-3 w-3" /> DIET {cart.safety_checks.diet_ok ? 'OK' : 'FAIL'}
              </span>
              <span
                className={`nb-stamp inline-flex items-center gap-1 px-2 py-0.5 text-[10px] ${
                  cart.safety_checks.allergens_ok
                    ? 'bg-[#B8F255] text-[#111111]'
                    : 'bg-[#FF3B5C] text-white'
                }`}
              >
                <ShieldCheck className="h-3 w-3" /> ALLERGEN{' '}
                {cart.safety_checks.allergens_ok ? 'CLEAR' : 'ALERT'}
              </span>
              {cart.requires_high_value_confirmation && (
                <span className="nb-stamp inline-flex items-center gap-1 bg-[#FFE14D] px-2 py-0.5 text-[10px] text-[#111111]">
                  <AlertTriangle className="h-3 w-3" /> &gt;₹2,000 GATE
                </span>
              )}
            </div>

            {/* Item Rows */}
            <div className="nb-card bg-white divide-y-2 divide-[#111111]">
              {cart.items.map((item) => (
                <div key={item.dish_id} className="p-3 flex items-start justify-between gap-2.5">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <VegBadge type={item.veg_type} />
                      <span className="text-xs font-bold text-[#111111] truncate">
                        {item.name}
                      </span>
                    </div>
                    <div className="mt-1.5 flex flex-wrap items-center gap-1.5 font-mono text-[10px] font-bold text-neutral-600">
                      <span>₹{item.unit_price}</span>
                      {item.jain_friendly && (
                        <span className="border border-[#111111] bg-[#FFE14D] px-1 text-[#111111]">
                          JAIN
                        </span>
                      )}
                      {item.spice_level > 0 && (
                        <span className="border border-[#111111] bg-[#FFF8EB] px-1 text-[#111111]">
                          SPICE {item.spice_level}/5
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="flex flex-col items-end gap-1.5 shrink-0">
                    <div className="flex items-center border-2 border-[#111111] bg-[#FFF8EB]">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => onUpdateQty(item.dish_id, item.quantity - 1)}
                        className="p-1 hover:bg-[#FFE14D] transition-colors"
                        aria-label="Decrease quantity"
                      >
                        <Minus className="h-3 w-3" />
                      </button>
                      <span className="w-6 border-x-2 border-[#111111] bg-white text-center font-mono text-xs font-bold">
                        {item.quantity}
                      </span>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => onUpdateQty(item.dish_id, item.quantity + 1)}
                        className="p-1 hover:bg-[#B8F255] transition-colors"
                        aria-label="Increase quantity"
                      >
                        <Plus className="h-3 w-3" />
                      </button>
                    </div>
                    <span className="font-mono text-xs font-bold text-[#111111]">
                      ₹{item.line_total}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Receipt Footer */}
          <div className="border-t-[3px] border-[#111111] bg-white p-4 space-y-3">
            <div className="space-y-1 font-mono text-xs font-medium text-neutral-700">
              <div className="flex justify-between">
                <span>SUBTOTAL</span>
                <span>₹{cart.subtotal}</span>
              </div>
              <div className="flex justify-between">
                <span>DELIVERY</span>
                <span className={cart.delivery_fee === 0 ? 'font-bold text-[#111111] bg-[#B8F255] px-1' : ''}>
                  {cart.delivery_fee === 0 ? 'FREE' : `₹${cart.delivery_fee}`}
                </span>
              </div>
              <div className="flex justify-between">
                <span>GST (5%)</span>
                <span>₹{cart.taxes}</span>
              </div>
              <div className="nb-receipt-dash mt-2 pt-2 flex justify-between text-base font-bold text-[#111111]">
                <span>TOTAL</span>
                <span>₹{cart.total}</span>
              </div>
            </div>

            {!preview ? (
              <button
                type="button"
                disabled={busy}
                onClick={onPreview}
                className="nb-btn w-full bg-[#FF5C1A] py-2.5 font-display text-sm font-bold uppercase tracking-wide text-white"
              >
                Preview &amp; Issue Confirm ID →
              </button>
            ) : preview.requires_high_value_confirmation && !highValueAcknowledged ? (
              <div className="space-y-2">
                <div className="border-2 border-[#111111] bg-[#FFE14D] p-2.5 text-xs font-medium text-[#111111] shadow-[2px_2px_0_#111111]">
                  <div className="flex items-center gap-1.5 font-bold uppercase">
                    <AlertTriangle className="h-4 w-4 shrink-0" />
                    High-Value Gate: ₹{preview.total}
                  </div>
                  <p className="mt-1">
                    Exceeds ₹2,000. Explicit second confirmation required before placing.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onAcknowledgeHighValue}
                  className="nb-btn w-full bg-[#111111] py-2.5 font-mono text-xs font-bold uppercase text-[#FFE14D]"
                >
                  Re-confirm ₹{preview.total} Order
                </button>
              </div>
            ) : (
              <div className="space-y-2">
                <div className="border-2 border-[#111111] bg-[#5CE1FF]/40 px-2.5 py-1.5 font-mono text-[10px] font-bold text-[#111111]">
                  ID: {preview.confirmation_id}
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
                  className="nb-btn w-full bg-[#B8F255] py-2.5 font-display text-sm font-bold uppercase tracking-wide text-[#111111]"
                >
                  Place Order · ₹{preview.total} ✓
                </button>
              </div>
            )}
          </div>
        </>
      )}
    </aside>
  );
};
