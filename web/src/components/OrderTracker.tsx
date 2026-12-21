import React, { useState } from 'react';
import {
  Bike,
  Check,
  ChefHat,
  ChevronDown,
  ChevronUp,
  Clock,
  PackageCheck,
  RotateCcw,
  XCircle,
} from 'lucide-react';
import type { OrderView } from '../types';

const STEPS = [
  { key: 'PLACED', label: 'Placed', icon: PackageCheck },
  { key: 'ACCEPTED', label: 'Accepted', icon: Check },
  { key: 'PREPARING', label: 'Preparing', icon: ChefHat },
  { key: 'OUT_FOR_DELIVERY', label: 'En Route', icon: Bike },
  { key: 'DELIVERED', label: 'Delivered', icon: PackageCheck },
] as const;

function formatTime(iso: string): string {
  try {
    return new Date(iso).toLocaleTimeString('en-IN', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
  } catch {
    return iso;
  }
}

export const OrderTracker: React.FC<{
  order: OrderView;
  onCancel?: (orderId: string) => void;
  onReorder?: (orderId: string) => void;
  compact?: boolean;
}> = ({ order, onCancel, onReorder, compact = false }) => {
  const [showTimeline, setShowTimeline] = useState(false);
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

        <div className="flex items-center gap-1.5">
          {order.cancellable && onCancel && (
            <button
              type="button"
              onClick={() => onCancel(order.id)}
              className="ed-pill-ghost px-3.5 py-1 text-[11px] text-[#52504C] hover:border-[#FDA4AF] hover:bg-[#FFF1F2] hover:text-[#BE123C]"
            >
              Cancel
            </button>
          )}
          {(delivered || cancelled) && onReorder && (
            <button
              type="button"
              onClick={() => onReorder(order.id)}
              className="ed-pill-primary inline-flex items-center gap-1.5 px-3.5 py-1 text-[11px]"
              title="Re-runs diet, allergen & open-kitchen checks before adding to bag"
            >
              <RotateCcw className="h-3 w-3" />
              Reorder
            </button>
          )}
        </div>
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

      {!compact && order.status_history && order.status_history.length > 0 && (
        <div className="mt-4 border-t border-[#EFEDE8] pt-3">
          <button
            type="button"
            onClick={() => setShowTimeline((v) => !v)}
            className="inline-flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-wider text-[#52504C] transition hover:text-[#111111]"
          >
            {showTimeline ? (
              <ChevronUp className="h-3.5 w-3.5" />
            ) : (
              <ChevronDown className="h-3.5 w-3.5" />
            )}
            Status Timeline ({order.status_history.length})
          </button>

          {showTimeline && (
            <div className="mt-2.5 space-y-2 pl-1">
              {order.status_history.map((entry, idx) => (
                <div key={`${entry.status}-${idx}`} className="flex items-start gap-2.5 text-xs">
                  <span
                    className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${
                      entry.status === 'CANCELLED'
                        ? 'bg-[#BE123C]'
                        : entry.status === 'DELIVERED'
                          ? 'bg-[#0F766E]'
                          : 'bg-[#D97706]'
                    }`}
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-[10px] font-semibold text-[#111111]">
                        {entry.status.replace(/_/g, ' ')}
                      </span>
                      <span className="font-mono text-[10px] tabular-nums text-[#7A7771]">
                        {formatTime(entry.at)}
                      </span>
                    </div>
                    {entry.note && <p className="text-[11px] text-[#52504C]">{entry.note}</p>}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
