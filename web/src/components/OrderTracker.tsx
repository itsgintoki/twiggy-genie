import React from 'react';
import { Check, Clock, Bike, ChefHat, PackageCheck, XCircle } from 'lucide-react';
import type { OrderView } from '../types';

const STEPS = [
  { key: 'PLACED', label: 'Placed', icon: PackageCheck },
  { key: 'ACCEPTED', label: 'Accepted', icon: Check },
  { key: 'PREPARING', label: 'Preparing', icon: ChefHat },
  { key: 'OUT_FOR_DELIVERY', label: 'On the way', icon: Bike },
  { key: 'DELIVERED', label: 'Delivered', icon: PackageCheck },
] as const;

export const OrderTracker: React.FC<{
  order: OrderView;
  onCancel?: (orderId: string) => void;
  compact?: boolean;
}> = ({ order, onCancel, compact = false }) => {
  const cancelled = order.status === 'CANCELLED';
  const activeIdx = STEPS.findIndex((s) => s.key === order.status);

  return (
    <div
      className={`rounded-2xl border ${
        cancelled
          ? 'border-red-200 bg-red-50/70'
          : order.status === 'DELIVERED'
            ? 'border-emerald-200 bg-emerald-50/60'
            : 'border-orange-200 bg-white'
      } ${compact ? 'p-3' : 'p-4'} shadow-sm`}
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <div className="flex items-center gap-2">
            <span className="font-display text-sm font-bold text-stone-900">
              {order.restaurant_name}
            </span>
            <span
              className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide ${
                cancelled
                  ? 'bg-red-100 text-red-700'
                  : order.status === 'DELIVERED'
                    ? 'bg-emerald-100 text-emerald-700'
                    : 'bg-orange-100 text-orange-700'
              }`}
            >
              {order.status.replace(/_/g, ' ')}
            </span>
          </div>
          <p className="mt-0.5 text-xs text-stone-500">
            <span className="font-mono">{order.id}</span> · ₹{order.total} ·{' '}
            {order.items.reduce((s, i) => s + i.quantity, 0)} item(s)
            {!cancelled && order.status !== 'DELIVERED' && (
              <span className="ml-1.5 inline-flex items-center gap-0.5 font-medium text-orange-700">
                <Clock className="h-3 w-3" /> ~{order.eta_minutes} min ETA
              </span>
            )}
          </p>
        </div>

        {order.cancellable && onCancel && (
          <button
            type="button"
            onClick={() => onCancel(order.id)}
            className="rounded-lg border border-stone-200 bg-white px-2.5 py-1 text-xs font-medium text-stone-600 hover:border-red-300 hover:bg-red-50 hover:text-red-700 transition-colors"
          >
            Cancel
          </button>
        )}
      </div>

      {cancelled ? (
        <div className="mt-3 flex items-center gap-2 text-xs text-red-700">
          <XCircle className="h-4 w-4 shrink-0" />
          <span>{order.cancelled_reason || 'Order was cancelled.'}</span>
        </div>
      ) : (
        <div className="mt-4 flex items-center justify-between gap-1">
          {STEPS.map((step, idx) => {
            const Icon = step.icon;
            const done = idx <= activeIdx;
            const current = idx === activeIdx && order.status !== 'DELIVERED';
            return (
              <React.Fragment key={step.key}>
                <div className="flex flex-col items-center gap-1 min-w-0">
                  <div
                    className={`flex h-7 w-7 items-center justify-center rounded-full border transition-all ${
                      done
                        ? order.status === 'DELIVERED'
                          ? 'border-emerald-600 bg-emerald-600 text-white'
                          : 'border-orange-600 bg-orange-600 text-white'
                        : 'border-stone-200 bg-stone-100 text-stone-400'
                    } ${current ? 'ring-4 ring-orange-100' : ''}`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                  </div>
                  <span
                    className={`text-[10px] font-medium truncate ${
                      done ? 'text-stone-900' : 'text-stone-400'
                    }`}
                  >
                    {step.label}
                  </span>
                </div>
                {idx < STEPS.length - 1 && (
                  <div
                    className={`mb-4 h-0.5 flex-1 rounded-full transition-colors ${
                      idx < activeIdx
                        ? order.status === 'DELIVERED'
                          ? 'bg-emerald-500'
                          : 'bg-orange-500'
                        : 'bg-stone-200'
                    }`}
                  />
                )}
              </React.Fragment>
            );
          })}
        </div>
      )}
    </div>
  );
};
