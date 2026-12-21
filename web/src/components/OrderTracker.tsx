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
    <div className={`ed-surface rounded-2xl ${compact ? 'p-3.5' : 'p-5'}`}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="text-sm font-semibold tracking-[-0.01em] text-[#111111]">
              {order.restaurant_name}
            </span>
            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[10px] ${
                cancelled
                  ? 'ed-badge-danger'
                  : delivered
                    ? 'ed-badge-emerald'
                    : 'ed-badge-accent'
              }`}
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  cancelled ? 'bg-[#BE123C]' : delivered ? 'bg-[#0F766E]' : 'bg-[#D97706]'
                }`}
              />
              {order.status.replace(/_/g, ' ')}
            </span>
          </div>
          <p className="mt-1 flex flex-wrap items-center gap-2 font-mono text-[11px] tabular-nums text-[#7A7771]">
            <span>{order.id}</span>
            <span>·</span>
            <span className="font-semibold text-[#111111]">₹{order.total}</span>
            <span>·</span>
            <span>{order.items.reduce((s, i) => s + i.quantity, 0)} item(s)</span>
            {!cancelled && !delivered && (
              <span className="inline-flex items-center gap-1 font-medium text-[#0F766E]">
                <Clock className="h-3 w-3" /> ~{order.eta_minutes} min
              </span>
            )}
          </p>
        </div>

        {order.cancellable && onCancel && (
          <button
            type="button"
            onClick={() => onCancel(order.id)}
            className="ed-pill-ghost px-3.5 py-1 text-[11px] text-[#52504C] hover:border-[#FDA4AF] hover:bg-[#FFF1F2] hover:text-[#BE123C]"
          >
            Cancel
          </button>
        )}
      </div>

      {cancelled ? (
        <div className="mt-3.5 flex items-center gap-2 rounded-xl border border-[#FECDD3] bg-[#FFF1F2] px-3.5 py-2.5 text-xs text-[#BE123C]">
          <XCircle className="h-4 w-4 shrink-0" />
          <span>{order.cancelled_reason || 'Order was cancelled.'}</span>
        </div>
      ) : (
        <div className="mt-5 flex items-center justify-between gap-1.5">
          {STEPS.map((step, idx) => {
            const Icon = step.icon;
            const done = idx <= activeIdx;
            const current = idx === activeIdx && !delivered;
            return (
              <React.Fragment key={step.key}>
                <div className="flex min-w-0 flex-col items-center gap-1.5">
                  <div
                    className={`flex h-9 w-9 items-center justify-center rounded-full border transition-all ${
                      done
                        ? delivered
                          ? 'border-[#0F766E] bg-[#0F766E] text-white'
                          : current
                            ? 'border-[#111111] bg-[#111111] text-white shadow-[0_6px_16px_rgba(17,17,17,0.18)]'
                            : 'border-[#0F766E]/30 bg-[#F0FDFA] text-[#0F766E]'
                        : 'border-[#E5E2DC] bg-[#F8F7F4] text-[#ABA69E]'
                    }`}
                  >
                    <Icon className="h-4 w-4" />
                  </div>
                  <span
                    className={`truncate text-[10px] font-medium tracking-wide ${
                      done ? 'text-[#111111]' : 'text-[#8C8881]'
                    }`}
                  >
                    {step.label}
                  </span>
                </div>
                {idx < STEPS.length - 1 && (
                  <div
                    className={`mb-5 h-[2px] flex-1 rounded-full ${
                      idx < activeIdx
                        ? delivered
                          ? 'bg-[#0F766E]'
                          : 'bg-[#111111]/65'
                        : 'bg-[#E5E2DC]'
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
