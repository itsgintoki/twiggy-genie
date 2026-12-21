import React from 'react';
import { Check, Clock, Bike, ChefHat, PackageCheck, XCircle } from 'lucide-react';
import type { OrderView } from '../types';

const STEPS = [
  { key: 'PLACED', label: 'Placed', icon: PackageCheck },
  { key: 'ACCEPTED', label: 'Accepted', icon: Check },
  { key: 'PREPARING', label: 'Cooking', icon: ChefHat },
  { key: 'OUT_FOR_DELIVERY', label: 'En Route', icon: Bike },
  { key: 'DELIVERED', label: 'Done', icon: PackageCheck },
] as const;

export const OrderTracker: React.FC<{
  order: OrderView;
  onCancel?: (orderId: string) => void;
  compact?: boolean;
}> = ({ order, onCancel, compact = false }) => {
  const cancelled = order.status === 'CANCELLED';
  const delivered = order.status === 'DELIVERED';
  const activeIdx = STEPS.findIndex((s) => s.key === order.status);

  return (
    <div
      className={`border-2 border-[#111111] shadow-[4px_4px_0_#111111] ${
        cancelled ? 'bg-[#FFE4E8]' : delivered ? 'bg-[#ECFCCF]' : 'bg-white'
      } ${compact ? 'p-3' : 'p-4'}`}
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-display text-sm font-bold text-[#111111]">
              {order.restaurant_name}
            </span>
            <span
              className={`nb-stamp px-2 py-0.5 text-[10px] ${
                cancelled
                  ? 'bg-[#FF3B5C] text-white'
                  : delivered
                    ? 'bg-[#B8F255] text-[#111111]'
                    : 'bg-[#FFE14D] text-[#111111]'
              }`}
            >
              {order.status.replace(/_/g, ' ')}
            </span>
          </div>
          <p className="mt-1 flex flex-wrap items-center gap-2 font-mono text-[11px] font-medium text-neutral-700">
            <span>{order.id}</span>
            <span>·</span>
            <span className="font-bold text-[#111111]">₹{order.total}</span>
            <span>·</span>
            <span>{order.items.reduce((s, i) => s + i.quantity, 0)} item(s)</span>
            {!cancelled && !delivered && (
              <span className="inline-flex items-center gap-1 border border-[#111111] bg-[#FF5C1A] px-1.5 py-0.5 text-[10px] font-bold text-white">
                <Clock className="h-3 w-3" /> ~{order.eta_minutes}m
              </span>
            )}
          </p>
        </div>

        {order.cancellable && onCancel && (
          <button
            type="button"
            onClick={() => onCancel(order.id)}
            className="nb-btn bg-white px-2.5 py-1 font-mono text-[11px] font-bold uppercase text-[#111111] hover:bg-[#FF3B5C] hover:text-white"
          >
            Cancel
          </button>
        )}
      </div>

      {cancelled ? (
        <div className="mt-3 flex items-center gap-2 border-2 border-[#111111] bg-white px-3 py-2 text-xs font-bold text-[#FF3B5C]">
          <XCircle className="h-4 w-4 shrink-0" />
          <span>{order.cancelled_reason || 'Order was cancelled.'}</span>
        </div>
      ) : (
        <div className="mt-4 flex items-center justify-between gap-1">
          {STEPS.map((step, idx) => {
            const Icon = step.icon;
            const done = idx <= activeIdx;
            const current = idx === activeIdx && !delivered;
            return (
              <React.Fragment key={step.key}>
                <div className="flex flex-col items-center gap-1 min-w-0">
                  <div
                    className={`flex h-8 w-8 items-center justify-center border-2 border-[#111111] transition-all ${
                      done
                        ? delivered
                          ? 'bg-[#B8F255] text-[#111111]'
                          : current
                            ? 'bg-[#FF5C1A] text-white shadow-[2px_2px_0_#111111] -translate-y-0.5'
                            : 'bg-[#111111] text-[#FFE14D]'
                        : 'bg-[#FFF8EB] text-neutral-400'
                    }`}
                  >
                    <Icon className="h-4 w-4" />
                  </div>
                  <span
                    className={`font-mono text-[10px] font-bold uppercase truncate ${
                      done ? 'text-[#111111]' : 'text-neutral-400'
                    }`}
                  >
                    {step.label}
                  </span>
                </div>
                {idx < STEPS.length - 1 && (
                  <div
                    className={`mb-4 h-1.5 flex-1 border-y-2 border-[#111111] ${
                      idx < activeIdx
                        ? delivered
                          ? 'bg-[#B8F255]'
                          : 'bg-[#FF5C1A]'
                        : 'bg-white'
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
