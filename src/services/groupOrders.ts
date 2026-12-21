import crypto from 'node:crypto';
import type Database from 'better-sqlite3';
import { findAllergenConflicts, generateId, isDishAllowedForDiet } from '../security.js';
import type { DishRow, RestaurantRow, UserProfile } from '../types.js';
import { addToCart } from './commerce.js';

export interface GroupOrderView {
  code: string;
  title: string;
  status: string;
  restaurant_id: string;
  restaurant_name: string;
  city: string;
  created_at: string;
  items: Array<{
    id: string;
    participant_name: string;
    dish_id: string;
    dish_name: string;
    price: number;
    quantity: number;
    line_total: number;
    veg_type: string;
    jain_friendly: boolean;
    allergens: string[];
  }>;
  total: number;
  participant_count: number;
}

export function createGroupOrder(
  db: Database.Database,
  host: UserProfile,
  input: { restaurant_id: string; title?: string }
): GroupOrderView {
  const rest = db
    .prepare(`SELECT * FROM restaurants WHERE id = ?`)
    .get(input.restaurant_id.trim().toUpperCase()) as RestaurantRow | undefined;
  if (!rest) {
    throw new Error(`Restaurant '${input.restaurant_id}' not found.`);
  }
  if (!rest.is_open) {
    throw new Error(`${rest.name} is currently closed and cannot host a group order.`);
  }
  const code = crypto.randomBytes(4).toString('hex').toUpperCase();
  const title = (input.title || '').trim() || `${host.name}'s Group Order at ${rest.name}`;
  db.prepare(`
    INSERT INTO group_orders (code, host_user_id, restaurant_id, city, title, status, created_at)
    VALUES (?, ?, ?, ?, ?, 'OPEN', ?)
  `).run(code, host.id, rest.id, rest.city, title, new Date().toISOString());

  return getGroupOrder(db, code)!;
}

export function getGroupOrder(db: Database.Database, code: string): GroupOrderView | null {
  const row = db
    .prepare(`
      SELECT g.*, r.name as restaurant_name
      FROM group_orders g
      JOIN restaurants r ON r.id = g.restaurant_id
      WHERE g.code = ?
    `)
    .get(code.trim().toUpperCase()) as
    | {
        code: string;
        title: string;
        status: string;
        restaurant_id: string;
        restaurant_name: string;
        city: string;
        created_at: string;
      }
    | undefined;
  if (!row) return null;

  const items = db
    .prepare(`SELECT * FROM group_order_items WHERE group_code = ? ORDER BY added_at ASC`)
    .all(row.code) as Array<{
    id: string;
    participant_name: string;
    dish_id: string;
    dish_name: string;
    price: number;
    quantity: number;
    veg_type: string;
    jain_friendly: number;
    allergens_json: string;
  }>;

  const mapped = items.map((i) => ({
    id: i.id,
    participant_name: i.participant_name,
    dish_id: i.dish_id,
    dish_name: i.dish_name,
    price: i.price,
    quantity: i.quantity,
    line_total: i.price * i.quantity,
    veg_type: i.veg_type,
    jain_friendly: Boolean(i.jain_friendly),
    allergens: JSON.parse(i.allergens_json || '[]') as string[],
  }));

  const participants = new Set(mapped.map((m) => m.participant_name.toLowerCase()));
  const total = mapped.reduce((sum, m) => sum + m.line_total, 0);

  return {
    code: row.code,
    title: row.title,
    status: row.status,
    restaurant_id: row.restaurant_id,
    restaurant_name: row.restaurant_name,
    city: row.city,
    created_at: row.created_at,
    items: mapped,
    total,
    participant_count: participants.size,
  };
}

export function addGroupOrderItem(
  db: Database.Database,
  code: string,
  input: { participant_name: string; dish_id: string; quantity?: number }
): GroupOrderView {
  const group = db
    .prepare(`SELECT * FROM group_orders WHERE code = ?`)
    .get(code.trim().toUpperCase()) as
    | { code: string; restaurant_id: string; status: string }
    | undefined;
  if (!group) throw new Error('Group order not found.');
  if (group.status !== 'OPEN') throw new Error('This group order is already closed.');

  const dish = db
    .prepare(`SELECT * FROM dishes WHERE id = ? AND restaurant_id = ?`)
    .get(input.dish_id.trim().toUpperCase(), group.restaurant_id) as DishRow | undefined;
  if (!dish) throw new Error('Dish not found at this group order restaurant.');

  const qty = Math.min(20, Math.max(1, Math.floor(Number(input.quantity || 1))));
  db.prepare(`
    INSERT INTO group_order_items (
      id, group_code, participant_name, dish_id, dish_name, price, quantity,
      veg_type, jain_friendly, allergens_json, added_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    generateId('gitem'),
    group.code,
    input.participant_name.trim() || 'Friend',
    dish.id,
    dish.name,
    dish.price,
    qty,
    dish.veg_type,
    dish.jain_friendly,
    dish.allergens_json,
    new Date().toISOString()
  );

  return getGroupOrder(db, group.code)!;
}

export function syncGroupOrderToHostCart(
  db: Database.Database,
  host: UserProfile,
  code: string
): { imported: number; skipped: Array<{ dish_name: string; participant: string; reason: string }> } {
  const group = getGroupOrder(db, code);
  if (!group) throw new Error('Group order not found.');

  let imported = 0;
  const skipped: Array<{ dish_name: string; participant: string; reason: string }> = [];

  for (const item of group.items) {
    const dietCheck = isDishAllowedForDiet(
      { veg_type: item.veg_type as 'veg' | 'egg' | 'nonveg', jain_friendly: item.jain_friendly },
      host.diet
    );
    const allergenConflicts = findAllergenConflicts(item.allergens, host.allergens);
    if (!dietCheck.allowed) {
      skipped.push({
        dish_name: item.dish_name,
        participant: item.participant_name,
        reason: dietCheck.reason || 'Diet conflict with host profile',
      });
      continue;
    }
    if (allergenConflicts.length > 0) {
      skipped.push({
        dish_name: item.dish_name,
        participant: item.participant_name,
        reason: `Contains host allergen: ${allergenConflicts.join(', ')}`,
      });
      continue;
    }
    const res = addToCart(db, host, {
      dish_id: item.dish_id,
      quantity: item.quantity,
      replace_cart: imported === 0,
    });
    if ('error' in res && res.error) {
      skipped.push({
        dish_name: item.dish_name,
        participant: item.participant_name,
        reason: res.message,
      });
    } else {
      imported += 1;
    }
  }

  return { imported, skipped };
}
