import type Database from 'better-sqlite3';
import { config } from '../config.js';
import { ORDER_LIFECYCLE, type OrderStatus, type OrderStatusEvent } from '../types.js';
import { mapOrderRow, orderEvents } from './commerce.js';

const STATUS_NOTES: Record<OrderStatus, string> = {
  PLACED: 'Order placed',
  ACCEPTED: 'Kitchen accepted your order',
  PREPARING: 'Chef is preparing your dishes fresh',
  OUT_FOR_DELIVERY: 'Delivery partner is on the way to you',
  DELIVERED: 'Order delivered — enjoy your meal!',
  CANCELLED: 'Order cancelled',
};

let timer: NodeJS.Timeout | null = null;

export function tickOrderSimulator(db: Database.Database): number {
  const now = new Date();
  const nowIso = now.toISOString();
  const dueRows = db
    .prepare(`
      SELECT * FROM orders
      WHERE status IN ('PLACED', 'ACCEPTED', 'PREPARING', 'OUT_FOR_DELIVERY')
        AND next_transition_at IS NOT NULL
        AND next_transition_at <= ?
    `)
    .all(nowIso) as Array<Record<string, unknown> & { id: string; status: OrderStatus; status_history_json: string }>;

  let advanced = 0;
  for (const row of dueRows) {
    const idx = ORDER_LIFECYCLE.indexOf(row.status);
    if (idx === -1 || idx >= ORDER_LIFECYCLE.length - 1) continue;
    const nextStatus = ORDER_LIFECYCLE[idx + 1];
    const nextTransition =
      nextStatus === 'DELIVERED'
        ? null
        : new Date(now.getTime() + config.orderSimIntervalMs).toISOString();

    const history = JSON.parse(row.status_history_json || '[]') as OrderStatusEvent[];
    history.push({ status: nextStatus, at: nowIso, note: STATUS_NOTES[nextStatus] });

    const updateRes = db.prepare(`
      UPDATE orders
      SET status = ?, updated_at = ?, next_transition_at = ?, status_history_json = ?
      WHERE id = ? AND status = ?
    `).run(nextStatus, nowIso, nextTransition, JSON.stringify(history), row.id, row.status);

    if (updateRes.changes !== 1) continue;

    const updated = db.prepare(`SELECT * FROM orders WHERE id = ?`).get(row.id) as Parameters<typeof mapOrderRow>[0];
    orderEvents.emit('order_update', mapOrderRow(updated));
    advanced += 1;
  }
  return advanced;
}

export function startOrderSimulator(db: Database.Database, pollMs = 1500): void {
  if (timer) return;
  timer = setInterval(() => {
    try {
      tickOrderSimulator(db);
    } catch (err) {
      console.error('[simulator] tick failed:', err);
    }
  }, pollMs);
  timer.unref?.();
}

export function stopOrderSimulator(): void {
  if (timer) {
    clearInterval(timer);
    timer = null;
  }
}
