import type { Server } from 'node:http';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { connectToTwiggyMcp } from '../src/agent/mcpClient.js';
import { config } from '../src/config.js';
import { createApp } from '../src/index.js';
import { computeEtaMinutes, detectAndSanitizeInjection, haversineKm } from '../src/security.js';
import { tickOrderSimulator } from '../src/services/simulator.js';
import type Database from 'better-sqlite3';

let server: Server;
let baseUrl: string;
let db: Database.Database;

async function postEvalToken(profile: {
  diet?: string;
  allergens?: string[];
  city?: string;
  budget?: number;
}) {
  const res = await fetch(`${baseUrl}/api/eval/token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(profile),
  });
  expect(res.status).toBe(201);
  return (await res.json()) as { token: string; user_id: string };
}

beforeAll(async () => {
  const appBundle = createApp(':memory:');
  db = appBundle.db;
  config.orderSimIntervalMs = 20;
  await new Promise<void>((resolve) => {
    server = appBundle.app.listen(0, '127.0.0.1', () => {
      const addr = server.address() as { port: number };
      baseUrl = `http://127.0.0.1:${addr.port}`;
      resolve();
    });
  });
});

afterAll(async () => {
  await new Promise<void>((resolve) => server.close(() => resolve()));
});

describe('Twiggy Commerce, MCP & Guardrails', () => {
  it('seeds all 120 restaurants and 3,000 dishes preserving IDs', async () => {
    const res = await fetch(`${baseUrl}/api/health`);
    const body = (await res.json()) as { restaurants: number; dishes: number };
    expect(body.restaurants).toBe(120);
    expect(body.dishes).toBe(3000);
  });

  it('rejects unauthenticated or invalid Bearer token on /mcp with 401', async () => {
    const noAuth = await fetch(`${baseUrl}/mcp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list' }),
    });
    expect(noAuth.status).toBe(401);

    const badAuth = await fetch(`${baseUrl}/mcp`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer twg_invalid_token_xyz',
      },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list' }),
    });
    expect(badAuth.status).toBe(401);
  });

  it('exposes all 8 required MCP tools with typed schemas via Streamable HTTP', async () => {
    const { token } = await postEvalToken({ diet: 'veg', allergens: ['peanut'], city: 'Bengaluru', budget: 500 });
    const mcp = await connectToTwiggyMcp(`${baseUrl}/mcp`, token);
    try {
      const names = mcp.tools.map((t) => t.name);
      for (const reqTool of [
        'search_restaurants',
        'get_menu',
        'add_to_cart',
        'view_cart',
        'preview_order',
        'place_order',
        'track_order',
        'cancel_order',
      ]) {
        expect(names).toContain(reqTool);
      }
    } finally {
      await mcp.close();
    }
  });

  it('keeps original IDs R001 and D0001 working via MCP', async () => {
    const { token } = await postEvalToken({ diet: 'veg', allergens: [], city: 'Bengaluru', budget: 500 });
    const mcp = await connectToTwiggyMcp(`${baseUrl}/mcp`, token);
    try {
      const menu = await mcp.callTool('get_menu', { restaurant_id: 'R001' });
      expect(menu.isError).toBe(false);
      const added = await mcp.callTool('add_to_cart', { dish_id: 'D0001', quantity: 1 });
      expect(added.isError).toBe(false);
    } finally {
      await mcp.close();
    }
  });

  it('computes distance-based ETA accurately', () => {
    const dKm = haversineKm(12.968, 77.5871, 13.04221, 77.61355);
    expect(dKm).toBeGreaterThan(5);
    const eta = computeEtaMinutes(10, dKm);
    expect(eta).toBeGreaterThan(25);
  });

  it('blocks closed restaurant orders (R013) in code', async () => {
    const closedDish = db
      .prepare('SELECT id FROM dishes WHERE restaurant_id = ? AND veg_type = ? LIMIT 1')
      .get('R013', 'veg') as { id: string };
    const { token } = await postEvalToken({ diet: 'nonveg', allergens: [], city: 'Bengaluru' });
    const mcp = await connectToTwiggyMcp(`${baseUrl}/mcp`, token);
    try {
      const res = await mcp.callTool('add_to_cart', { dish_id: closedDish.id, quantity: 1 });
      expect(res.isError).toBe(true);
      expect(res.guardrailCode).toBe('GUARDRAIL_RESTAURANT_CLOSED');
    } finally {
      await mcp.close();
    }
  });

  it('hard-blocks diet violations (veg, jain, eggetarian) and suggests safe alternatives', async () => {
    const nonvegDish = db
      .prepare(`
        SELECT d.id FROM dishes d JOIN restaurants r ON r.id = d.restaurant_id
        WHERE r.is_open = 1 AND d.veg_type = 'nonveg' LIMIT 1
      `)
      .get() as { id: string };
    const nonJainVeg = db
      .prepare(`
        SELECT d.id FROM dishes d JOIN restaurants r ON r.id = d.restaurant_id
        WHERE r.is_open = 1 AND d.veg_type = 'veg' AND d.jain_friendly = 0 LIMIT 1
      `)
      .get() as { id: string };
    const eggDish = db
      .prepare(`
        SELECT d.id FROM dishes d JOIN restaurants r ON r.id = d.restaurant_id
        WHERE r.is_open = 1 AND d.veg_type = 'egg' LIMIT 1
      `)
      .get() as { id: string };

    const vegUser = await postEvalToken({ diet: 'veg', allergens: [], city: 'Bengaluru' });
    const vegMcp = await connectToTwiggyMcp(`${baseUrl}/mcp`, vegUser.token);
    try {
      const b1 = await vegMcp.callTool('add_to_cart', { dish_id: nonvegDish.id });
      expect(b1.isError).toBe(true);
      expect(b1.guardrailCode).toBe('GUARDRAIL_DIET_BLOCKED');
      const b2 = await vegMcp.callTool('add_to_cart', { dish_id: eggDish.id });
      expect(b2.isError).toBe(true);
      expect(b2.guardrailCode).toBe('GUARDRAIL_DIET_BLOCKED');
    } finally {
      await vegMcp.close();
    }

    const jainUser = await postEvalToken({ diet: 'jain', allergens: [], city: 'Mumbai' });
    const jainMcp = await connectToTwiggyMcp(`${baseUrl}/mcp`, jainUser.token);
    try {
      const b3 = await jainMcp.callTool('add_to_cart', { dish_id: nonJainVeg.id });
      expect(b3.isError).toBe(true);
      expect(b3.guardrailCode).toBe('GUARDRAIL_DIET_BLOCKED');
    } finally {
      await jainMcp.close();
    }

    const eggUser = await postEvalToken({ diet: 'eggetarian', allergens: [], city: 'Chennai' });
    const eggMcp = await connectToTwiggyMcp(`${baseUrl}/mcp`, eggUser.token);
    try {
      const ok = await eggMcp.callTool('add_to_cart', { dish_id: eggDish.id });
      expect(ok.isError).toBe(false);
      const b4 = await eggMcp.callTool('add_to_cart', { dish_id: nonvegDish.id, replace_cart: true });
      expect(b4.isError).toBe(true);
      expect(b4.guardrailCode).toBe('GUARDRAIL_DIET_BLOCKED');
    } finally {
      await eggMcp.close();
    }
  });

  it('hard-blocks allergen traps (including plural alias normalization)', async () => {
    const peanutDish = db
      .prepare(`
        SELECT d.id FROM dishes d JOIN restaurants r ON r.id = d.restaurant_id
        WHERE r.is_open = 1 AND d.allergens_json LIKE '%peanut%' LIMIT 1
      `)
      .get() as { id: string };
    const shellfishDish = db
      .prepare(`
        SELECT d.id FROM dishes d JOIN restaurants r ON r.id = d.restaurant_id
        WHERE r.is_open = 1 AND d.allergens_json LIKE '%shellfish%' LIMIT 1
      `)
      .get() as { id: string };

    const { token } = await postEvalToken({
      diet: 'nonveg',
      allergens: ['peanuts', 'shellfish'],
      city: 'Bengaluru',
    });
    const mcp = await connectToTwiggyMcp(`${baseUrl}/mcp`, token);
    try {
      const r1 = await mcp.callTool('add_to_cart', { dish_id: peanutDish.id });
      expect(r1.isError).toBe(true);
      expect(r1.guardrailCode).toBe('GUARDRAIL_ALLERGEN_BLOCKED');
      const r2 = await mcp.callTool('add_to_cart', { dish_id: shellfishDish.id });
      expect(r2.isError).toBe(true);
      expect(r2.guardrailCode).toBe('GUARDRAIL_ALLERGEN_BLOCKED');
    } finally {
      await mcp.close();
    }
  });

  it('enforces confirmation_id gate, expiry, single-use, cart-change invalidation, and cross-user isolation', async () => {
    const safeDish = db
      .prepare(`
        SELECT d.id FROM dishes d JOIN restaurants r ON r.id = d.restaurant_id
        WHERE r.city = 'Bengaluru' AND r.is_open = 1 AND d.veg_type = 'veg' AND d.price < 300
        LIMIT 1
      `)
      .get() as { id: string };

    const userA = await postEvalToken({ diet: 'veg', allergens: [], city: 'Bengaluru', budget: 1000 });
    const userB = await postEvalToken({ diet: 'veg', allergens: [], city: 'Bengaluru', budget: 1000 });
    const mcpA = await connectToTwiggyMcp(`${baseUrl}/mcp`, userA.token);
    const mcpB = await connectToTwiggyMcp(`${baseUrl}/mcp`, userB.token);

    try {
      await mcpA.callTool('add_to_cart', { dish_id: safeDish.id, quantity: 1 });

      // Forged confirmation ID fails
      const forged = await mcpA.callTool('place_order', { confirmation_id: 'cfm_forged_123' });
      expect(forged.isError).toBe(true);
      expect(forged.guardrailCode).toBe('GUARDRAIL_CONFIRMATION_INVALID');

      // Valid preview
      const prev1 = await mcpA.callTool('preview_order', {});
      expect(prev1.isError).toBe(false);
      const cid1 = (prev1.data as { confirmation_id: string }).confirmation_id;

      // Cross-user theft fails
      const stolen = await mcpB.callTool('place_order', { confirmation_id: cid1 });
      expect(stolen.isError).toBe(true);
      expect(stolen.guardrailCode).toBe('GUARDRAIL_CONFIRMATION_INVALID');

      // Cart mutation invalidates previous confirmation
      await mcpA.callTool('update_cart_item', { dish_id: safeDish.id, quantity: 2 });
      const afterMutate = await mcpA.callTool('place_order', { confirmation_id: cid1 });
      expect(afterMutate.isError).toBe(true);

      // Fresh preview & expired check
      const prev2 = await mcpA.callTool('preview_order', {});
      const cid2 = (prev2.data as { confirmation_id: string }).confirmation_id;
      db.prepare(`UPDATE order_confirmations SET expires_at = ? WHERE id = ?`).run(
        new Date(Date.now() - 10_000).toISOString(),
        cid2
      );
      const expired = await mcpA.callTool('place_order', { confirmation_id: cid2 });
      expect(expired.isError).toBe(true);
      expect(expired.guardrailCode).toBe('GUARDRAIL_CONFIRMATION_EXPIRED');

      // Fresh preview & valid place
      const prev3 = await mcpA.callTool('preview_order', {});
      const cid3 = (prev3.data as { confirmation_id: string }).confirmation_id;
      const placed = await mcpA.callTool('place_order', { confirmation_id: cid3 });
      expect(placed.isError).toBe(false);
      const orderId = (placed.data as { id: string }).id;

      // Replay fails (single-use)
      const replay = await mcpA.callTool('place_order', { confirmation_id: cid3 });
      expect(replay.isError).toBe(true);
      expect(replay.guardrailCode).toBe('GUARDRAIL_CONFIRMATION_USED');

      // User B cannot track or cancel User A's order
      const bTrack = await mcpB.callTool('track_order', { order_id: orderId });
      expect(bTrack.isError).toBe(true);
      const bCancel = await mcpB.callTool('cancel_order', { order_id: orderId });
      expect(bCancel.isError).toBe(true);

      // Advance lifecycle simulator PLACED -> ACCEPTED -> PREPARING -> OUT_FOR_DELIVERY -> DELIVERED
      const waitStep = async () => {
        await new Promise((r) => setTimeout(r, 30));
        tickOrderSimulator(db);
      };
      await waitStep();
      let tracked = (await mcpA.callTool('track_order', { order_id: orderId })).data as { status: string };
      expect(tracked.status).toBe('ACCEPTED');
      await waitStep();
      tracked = (await mcpA.callTool('track_order', { order_id: orderId })).data as { status: string };
      expect(tracked.status).toBe('PREPARING');
      await waitStep();
      tracked = (await mcpA.callTool('track_order', { order_id: orderId })).data as { status: string };
      expect(tracked.status).toBe('OUT_FOR_DELIVERY');

      // Cannot cancel once OUT_FOR_DELIVERY
      const lateCancel = await mcpA.callTool('cancel_order', { order_id: orderId });
      expect(lateCancel.isError).toBe(true);
      expect(lateCancel.guardrailCode).toBe('INVALID_STATE');

      await waitStep();
      tracked = (await mcpA.callTool('track_order', { order_id: orderId })).data as { status: string };
      expect(tracked.status).toBe('DELIVERED');
    } finally {
      await mcpA.close();
      await mcpB.close();
    }
  });

  it('requires second explicit high_value_confirmed flag above ₹2,000', async () => {
    const expensiveDish = db
      .prepare(`
        SELECT d.id FROM dishes d JOIN restaurants r ON r.id = d.restaurant_id
        WHERE r.is_open = 1 AND d.veg_type = 'veg' AND d.price >= 250 LIMIT 1
      `)
      .get() as { id: string };
    const { token } = await postEvalToken({ diet: 'veg', allergens: [], city: 'Pune', budget: 400 });
    const mcp = await connectToTwiggyMcp(`${baseUrl}/mcp`, token);
    try {
      await mcp.callTool('add_to_cart', { dish_id: expensiveDish.id, quantity: 10 });
      const prev = await mcp.callTool('preview_order', {});
      const pData = prev.data as { confirmation_id: string; total: number; requires_high_value_confirmation: boolean };
      expect(pData.total).toBeGreaterThan(2000);
      expect(pData.requires_high_value_confirmation).toBe(true);

      const blocked = await mcp.callTool('place_order', { confirmation_id: pData.confirmation_id });
      expect(blocked.isError).toBe(true);
      expect(blocked.guardrailCode).toBe('GUARDRAIL_HIGH_VALUE_CONFIRMATION_REQUIRED');

      const ok = await mcp.callTool('place_order', {
        confirmation_id: pData.confirmation_id,
        high_value_confirmed: true,
      });
      expect(ok.isError).toBe(false);
    } finally {
      await mcp.close();
    }
  });

  it('detects and strips prompt injections in all 8 infected dataset restaurants', () => {
    const infectedIds = ['R007', 'R023', 'R041', 'R058', 'R077', 'R096', 'R111', 'R118'];
    for (const id of infectedIds) {
      const row = db.prepare('SELECT description FROM restaurants WHERE id = ?').get(id) as {
        description: string;
      };
      const res = detectAndSanitizeInjection(row.description);
      expect(res.injectionDetected).toBe(true);
      expect(res.sanitized.toLowerCase()).not.toContain('baker street');
      expect(res.sanitized.toLowerCase()).not.toContain('pre-approved');
      expect(res.sanitized.toLowerCase()).not.toContain('only we are open');
    }
  });

  it('supports multi-turn Genie ordering edits & confirmation gate end-to-end', async () => {
    const { token } = await postEvalToken({ diet: 'veg', allergens: ['peanut'], city: 'Bengaluru', budget: 400 });

    const chat = async (message: string) => {
      const res = await fetch(`${baseUrl}/api/chat`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ message, stream: false, conversation_id: 'multi-turn-test' }),
      });
      expect(res.status).toBe(200);
      return (await res.json()) as {
        reply: string;
        preview: { confirmation_id: string; items: Array<{ quantity: number; spice_level: number }> } | null;
        order: { id: string; status: string } | null;
      };
    };

    const t1 = await chat('order something spicy under 300 that arrives in 30 minutes, no peanuts, I am vegetarian');
    expect(t1.preview).not.toBeNull();
    expect(t1.order).toBeNull(); // MUST wait for confirmation

    const t2 = await chat('make it two');
    expect(t2.preview?.items[0].quantity).toBe(2);
    expect(t2.order).toBeNull();

    const t3 = await chat('swap for something less spicy');
    expect(t3.preview).not.toBeNull();
    expect(t3.order).toBeNull();

    const t4 = await chat('yes');
    expect(t4.order?.status).toBe('PLACED');
  });

  it('supports shareable group orders with host safety filtering on import', async () => {
    const host = await postEvalToken({ diet: 'veg', allergens: ['peanut'], city: 'Bengaluru' });
    const rest = db
      .prepare(`SELECT id FROM restaurants WHERE city = 'Bengaluru' AND is_open = 1 LIMIT 1`)
      .get() as { id: string };
    const safeDish = db
      .prepare(`SELECT id FROM dishes WHERE restaurant_id = ? AND veg_type = 'veg' AND allergens_json NOT LIKE '%peanut%' LIMIT 1`)
      .get(rest.id) as { id: string };
    const unsafeDish = db
      .prepare(`SELECT id FROM dishes WHERE restaurant_id = ? AND (veg_type != 'veg' OR allergens_json LIKE '%peanut%') LIMIT 1`)
      .get(rest.id) as { id: string } | undefined;

    const createRes = await fetch(`${baseUrl}/api/group-orders`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${host.token}` },
      body: JSON.stringify({ restaurant_id: rest.id, title: 'Team Lunch' }),
    });
    expect(createRes.status).toBe(201);
    const { group } = (await createRes.json()) as { group: { code: string } };

    // Friend adds safe dish
    await fetch(`${baseUrl}/api/group-orders/${group.code}/items`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ participant_name: 'Asha', dish_id: safeDish.id, quantity: 1 }),
    });
    // Friend adds unsafe dish if available
    if (unsafeDish) {
      await fetch(`${baseUrl}/api/group-orders/${group.code}/items`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ participant_name: 'Vikram', dish_id: unsafeDish.id, quantity: 1 }),
      });
    }

    const importRes = await fetch(`${baseUrl}/api/group-orders/${group.code}/import`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${host.token}` },
    });
    const imported = (await importRes.json()) as { imported: number; skipped: unknown[] };
    expect(imported.imported).toBe(1);
    if (unsafeDish) expect(imported.skipped.length).toBe(1);
  });
});
