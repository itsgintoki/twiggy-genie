import React from 'react';
import { Bike, Check, ChefHat, Clock, PackageCheck, XCircle } from 'lucide-react';
import type { OrderView } from '../types';

const STEPS = [
  { key: 'PLACED', label: 'Placed', icon: PackageCheck },
  { key: 'ACCEPTED', label: 'Accepted', icon: Check },
  { key: 'PREPARING', label: 'Preparing', icon: ChefHat },
  { key: 'OUT_FOR_DELIVERY', label: 'En Route', icon: Bike },
  { key: 'DELIVERED', label: 'Delivered', icon: PackageCheck },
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
    <div className={`au-glass rounded-3xl ${compact ? 'p-3.5' : 'p-5'}`}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="text-sm font-medium tracking-[-0.01em] text-white">
              {order.restaurant_name}
            </span>
            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[10px] ${
                cancelled
                  ? 'au-badge-danger'
                  : delivered
                    ? 'au-badge-lime'
                    : 'au-badge-soft'
              }`}
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  cancelled ? 'bg-rose-300' : delivered ? 'bg-[#0b2d09]' : 'bg-[#D6F85A]'
                }`}
              />
              {order.status.replace(/_/g, ' ')}
            </span>
          </div>
          <p className="mt-1 flex flex-wrap items-center gap-2 font-mono text-[11px] tabular-nums text-white/60">
            <span>{order.id}</span>
            <span>·</span>
            <span className="text-white/90">₹{order.total}</span>
            <span>·</span>
            <span>{order.items.reduce((s, i) => s + i.quantity, 0)} item(s)</span>
            {!cancelled && !delivered && (
              <span className="inline-flex items-center gap-1 text-[#D6F85A]">
                <Clock className="h-3 w-3" /> ~{order.eta_minutes} min
              </span>
            )}
          </p>
        </div>

        {order.cancellable && onCancel && (
          <button
            type="button"
            onClick={() => onCancel(order.id)}
            className="au-pill-ghost px-3.5 py-1 text-[11px] hover:border-rose-300/50 hover:bg-rose-500/15 hover:text-rose-100"
          >
            Cancel
          </button>
        )}
      </div>

      {cancelled ? (
        <div className="mt-3 flex items-center gap-2 rounded-2xl border border-rose-300/30 bg-rose-500/15 px-3.5 py-2.5 text-xs text-rose-100">
          <XCircle className="h-4 w-4 shrink-0" />
          <span>{order.cancelled_reason || 'Order was cancelled.'}</span>
        </div>
      ) : (
        <div className="mt-4 flex items-center justify-between gap-1.5">
          {STEPS.map((step, idx) => {
            const Icon = step.icon;
            const done = idx <= activeIdx;
            const current = idx === activeIdx && !delivered;
            return (
              <React.Fragment key={step.key}>
                <div className="flex min-w-0 flex-col items-center gap-1.5">
                  <div
                    className={`flex h-8 w-8 items-center justify-center rounded-full border transition-all ${
                      done
                        ? delivered
                          ? 'border-[#D6F85A] bg-[#D6F85A] text-[#0b2d09]'
                          : current
                            ? 'border-white bg-white text-[#0b2d09] shadow-[0_0_20px_rgba(214,248,90,0.28)]'
                            : 'border-white/35 bg-white/18 text-white'
                        : 'border-white/14 bg-white/4 text-white/35'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                  </div>
                  <span
                    className={`truncate text-[10px] tracking-wide ${
                      done ? 'text-white/90' : 'text-white/40'
                    }`}
                  >
                    {step.label}
                  </span>
                </div>
                {idx < STEPS.length - 1 && (
                  <div
                    className={`mb-5 h-px flex-1 ${
                      idx < activeIdx
                        ? delivered
                          ? 'bg-[#D6F85A]'
                          : 'bg-white/60'
                        : 'bg-white/14'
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
