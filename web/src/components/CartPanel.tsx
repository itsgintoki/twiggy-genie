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
      ? 'border-emerald-600 text-emerald-600'
      : type === 'egg'
        ? 'border-amber-600 text-amber-600'
        : 'border-red-600 text-red-600';
  const fill =
    type === 'veg' ? 'bg-emerald-600' : type === 'egg' ? 'bg-amber-600' : 'bg-red-600';
  return (
    <span className={`inline-flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-[3px] border ${color}`}>
      <span className={`h-1.5 w-1.5 rounded-full ${fill}`} />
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
    <aside className="flex h-full flex-col border-l border-stone-200/80 bg-white">
      <div className="flex items-center justify-between border-b border-stone-100 px-5 py-4">
        <div className="flex items-center gap-2">
          <ShoppingBag className="h-4 w-4 text-orange-600" />
          <h2 className="font-display text-sm font-bold text-stone-900">Your Cart</h2>
          {!isEmpty && (
            <span className="rounded-full bg-orange-100 px-2 py-0.5 text-[11px] font-bold text-orange-700">
              {cart.item_count}
            </span>
          )}
        </div>
        {!isEmpty && (
          <button
            type="button"
            onClick={onClear}
            disabled={busy}
            className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-stone-500 hover:bg-red-50 hover:text-red-600 transition-colors"
          >
            <Trash2 className="h-3.5 w-3.5" /> Clear
          </button>
        )}
      </div>

      {isEmpty ? (
        <div className="flex flex-1 flex-col items-center justify-center px-6 text-center">
          <div className="mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-orange-50 text-orange-500">
            <ShoppingBag className="h-6 w-6" />
          </div>
          <p className="font-display text-sm font-semibold text-stone-800">Cart is empty</p>
          <p className="mt-1 text-xs leading-relaxed text-stone-500">
            Ask Genie for something tasty or browse the menu. Every item is checked against your diet and allergens in code.
          </p>
        </div>
      ) : (
        <>
          <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
            <div className="rounded-xl bg-[#FAF8F5] p-3 border border-stone-100">
              <div className="text-xs font-bold text-stone-900">{cart.restaurant_name}</div>
              <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-stone-500">
                {cart.eta_minutes !== null && (
                  <span className="inline-flex items-center gap-1">
                    <Clock className="h-3 w-3 text-orange-500" /> ~{cart.eta_minutes} min
                  </span>
                )}
                <span className="inline-flex items-center gap-1 truncate">
                  <MapPin className="h-3 w-3 text-stone-400" /> {cart.delivery_address}
                </span>
              </div>
            </div>

            <div className="flex flex-wrap gap-1.5">
              <span
                className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                  cart.safety_checks.diet_ok
                    ? 'bg-emerald-50 text-emerald-700'
                    : 'bg-red-50 text-red-700'
                }`}
              >
                <ShieldCheck className="h-3 w-3" /> Diet {cart.safety_checks.diet_ok ? 'OK' : 'Issue'}
              </span>
              <span
                className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                  cart.safety_checks.allergens_ok
                    ? 'bg-emerald-50 text-emerald-700'
                    : 'bg-red-50 text-red-700'
                }`}
              >
                <ShieldCheck className="h-3 w-3" /> Allergens{' '}
                {cart.safety_checks.allergens_ok ? 'Clear' : 'Alert'}
              </span>
              {cart.requires_high_value_confirmation && (
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-800">
                  <AlertTriangle className="h-3 w-3" /> Over ₹2,000
                </span>
              )}
            </div>

            <div className="divide-y divide-stone-100">
              {cart.items.map((item) => (
                <div key={item.dish_id} className="py-3 flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <VegDot type={item.veg_type} />
                      <span className="text-xs font-semibold text-stone-900 truncate">
                        {item.name}
                      </span>
                    </div>
                    <div className="mt-1 flex items-center gap-2 text-[11px] text-stone-500">
                      <span>₹{item.unit_price} each</span>
                      {item.jain_friendly && (
                        <span className="rounded bg-amber-50 px-1 text-[10px] font-medium text-amber-700">
                          Jain
                        </span>
                      )}
                      {item.spice_level > 0 && <span>Spice {item.spice_level}/5</span>}
                    </div>
                  </div>
                  <div className="flex flex-col items-end gap-1.5 shrink-0">
                    <div className="flex items-center rounded-lg border border-stone-200 bg-white">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => onUpdateQty(item.dish_id, item.quantity - 1)}
                        className="p-1 text-stone-500 hover:text-orange-600"
                        aria-label="Decrease quantity"
                      >
                        <Minus className="h-3 w-3" />
                      </button>
                      <span className="w-6 text-center text-xs font-bold text-stone-900">
                        {item.quantity}
                      </span>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => onUpdateQty(item.dish_id, item.quantity + 1)}
                        className="p-1 text-stone-500 hover:text-orange-600"
                        aria-label="Increase quantity"
                      >
                        <Plus className="h-3 w-3" />
                      </button>
                    </div>
                    <span className="text-xs font-semibold text-stone-800">₹{item.line_total}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="border-t border-stone-200 bg-[#FAF8F5] px-5 py-4 space-y-3">
            <div className="space-y-1 text-xs text-stone-600">
              <div className="flex justify-between">
                <span>Subtotal</span>
                <span>₹{cart.subtotal}</span>
              </div>
              <div className="flex justify-between">
                <span>Delivery fee</span>
                <span>{cart.delivery_fee === 0 ? 'FREE' : `₹${cart.delivery_fee}`}</span>
              </div>
              <div className="flex justify-between">
                <span>GST (5%)</span>
                <span>₹{cart.taxes}</span>
              </div>
              <div className="flex justify-between border-t border-stone-200 pt-2 text-sm font-bold text-stone-900">
                <span>Total</span>
                <span>₹{cart.total}</span>
              </div>
            </div>

            {!preview ? (
              <button
                type="button"
                disabled={busy}
                onClick={onPreview}
                className="w-full rounded-xl bg-orange-600 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-orange-700 disabled:opacity-50 transition-colors"
              >
                Preview Order &amp; Get Confirmation ID
              </button>
            ) : preview.requires_high_value_confirmation && !highValueAcknowledged ? (
              <div className="space-y-2">
                <div className="rounded-xl border border-amber-300 bg-amber-50 p-2.5 text-xs text-amber-900">
                  <div className="flex items-center gap-1.5 font-bold">
                    <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0" />
                    High-value order (₹{preview.total})
                  </div>
                  <p className="mt-1">
                    Orders above ₹2,000 require a second explicit confirmation before placing.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onAcknowledgeHighValue}
                  className="w-full rounded-xl bg-amber-600 py-2.5 text-xs font-bold text-white hover:bg-amber-700 transition-colors"
                >
                  Yes, I want to review ₹{preview.total} order
                </button>
              </div>
            ) : (
              <div className="space-y-2">
                <div className="rounded-lg bg-emerald-50 px-2.5 py-1.5 text-[11px] text-emerald-800 border border-emerald-200">
                  Confirmation ready:{' '}
                  <span className="font-mono font-semibold">{preview.confirmation_id}</span>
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
                  className="w-full rounded-xl bg-emerald-600 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-emerald-700 disabled:opacity-50 transition-colors"
                >
                  Confirm &amp; Place Order · ₹{preview.total}
                </button>
              </div>
            )}
          </div>
        </>
      )}
    </aside>
  );
};
