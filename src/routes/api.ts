import type Database from 'better-sqlite3';
import { Router, type NextFunction, type Request, type Response } from 'express';
import { z } from 'zod';
import { getChatHistory, runGenieTurn } from '../agent/genie.js';
import { config, resolveActiveLlmProvider } from '../config.js';
import { getDatabaseStatus } from '../db/supabase.js';
import { CITY_CENTERS, detectAndSanitizeInjection } from '../security.js';
import {
  createEvalUserToken,
  loginUser,
  resolveUserByToken,
  revokeToken,
  signupUser,
  updateUserProfile,
} from '../services/auth.js';
import {
  addToCart,
  cancelOrder,
  clearCart,
  getMenu,
  getUserOrders,
  getUserPreferences,
  orderEvents,
  placeOrder,
  previewOrder,
  searchRestaurants,
  trackOrder,
  updateCartItemQuantity,
  viewCart,
} from '../services/commerce.js';
import {
  addGroupOrderItem,
  createGroupOrder,
  getGroupOrder,
  syncGroupOrderToHostCart,
} from '../services/groupOrders.js';
import { getCityWeather } from '../services/weather.js';
import type { OrderView, UserProfile } from '../types.js';

interface AuthedRequest extends Request {
  user?: UserProfile;
  bearerToken?: string;
}

function getBearerFromReq(req: Request): string | null {
  const header = req.headers.authorization;
  if (header && header.trim()) {
    return header.trim().replace(/^Bearer\s+/i, '');
  }
  const qToken = typeof req.query.token === 'string' ? req.query.token.trim() : '';
  return qToken || null;
}

function parseOptionalNumber(raw: unknown): number | undefined {
  if (typeof raw !== 'string' || raw.trim() === '') return undefined;
  const n = Number(raw);
  return Number.isFinite(n) ? n : undefined;
}

function createRateLimiter(maxPerMinute: number) {
  const hits = new Map<string, number[]>();
  return (req: Request, res: Response, next: NextFunction): void => {
    const ip = req.ip || req.socket.remoteAddress || 'unknown';
    const now = Date.now();
    const windowStart = now - 60_000;
    const recent = (hits.get(ip) || []).filter((t) => t > windowStart);
    if (recent.length >= maxPerMinute) {
      res.status(429).json({
        error: true,
        code: 'RATE_LIMITED',
        message: 'Too many requests. Please wait a minute and retry.',
      });
      return;
    }
    recent.push(now);
    hits.set(ip, recent);
    // Keep in-memory limiter bounded under high unique-IP traffic
    if (hits.size > 5000) {
      for (const [k, times] of hits.entries()) {
        if (times.every((t) => t <= windowStart)) hits.delete(k);
      }
    }
    next();
  };
}

export function createApiRouter(db: Database.Database): Router {
  const router = Router();
  const authLimiter = createRateLimiter(40);
  const evalLimiter = createRateLimiter(120);

  const requireAuth = (req: AuthedRequest, res: Response, next: NextFunction): void => {
    const token = getBearerFromReq(req);
    const user = resolveUserByToken(db, token);
    if (!user || !token) {
      res.status(401).json({ error: true, code: 'UNAUTHORIZED', message: 'Authentication required.' });
      return;
    }
    req.user = user;
    req.bearerToken = token;
    next();
  };

  // Health & metadata
  router.get('/health', (_req, res) => {
    const restCount = (db.prepare('SELECT COUNT(*) as c FROM restaurants').get() as { c: number }).c;
    const dishCount = (db.prepare('SELECT COUNT(*) as c FROM dishes').get() as { c: number }).c;
    const llm = resolveActiveLlmProvider();
    res.json({
      ok: true,
      service: 'twiggy-genie',
      restaurants: restCount,
      dishes: dishCount,
      cities: Object.keys(CITY_CENTERS),
      mcp_endpoint: '/mcp',
      eval_token_endpoint: '/api/eval/token',
      sdk: 'vercel-ai-sdk',
      agent_mode: llm,
      database: getDatabaseStatus(),
    });
  });

  // REQUIRED CONTRACT: POST /api/eval/token
  const evalTokenSchema = z.object({
    diet: z.string().optional().default('nonveg'),
    allergens: z
      .union([z.array(z.string()), z.string()])
      .optional()
      .default([])
      .transform((v) =>
        Array.isArray(v)
          ? v
          : v
              .split(',')
              .map((s) => s.trim())
              .filter(Boolean)
      ),
    city: z.string().optional().default('Bengaluru'),
    budget: z.coerce.number().positive().optional().default(500),
    address: z.string().optional(),
    name: z.string().optional(),
  });

  router.post('/eval/token', evalLimiter, (req, res) => {
    const parsed = evalTokenSchema.safeParse(req.body || {});
    if (!parsed.success) {
      res.status(400).json({
        error: true,
        code: 'INVALID_PROFILE',
        message: 'Invalid profile payload.',
        issues: parsed.error.issues,
      });
      return;
    }
    const rawDiet = parsed.data.diet.trim().toLowerCase();
    const isVegan = rawDiet === 'vegan';
    const normalizedInput = {
      ...parsed.data,
      diet: isVegan ? 'veg' : parsed.data.diet,
      allergens: isVegan
        ? [...new Set([...parsed.data.allergens, 'dairy', 'egg'])]
        : parsed.data.allergens,
    };
    const { token, user } = createEvalUserToken(db, normalizedInput);
    res.status(201).json({
      token,
      user_id: user.id,
      profile: {
        diet: user.diet,
        allergens: user.allergens,
        city: user.city,
        budget: user.budget,
        address: user.address,
      },
      mcp_url: `${config.publicBaseUrl.replace(/\/$/, '')}/mcp`,
    });
  });

  router.get('/eval/stats', (_req, res) => {
    const openCount = (db.prepare('SELECT COUNT(*) as c FROM restaurants WHERE is_open = 1').get() as { c: number }).c;
    const closedCount = (db.prepare('SELECT COUNT(*) as c FROM restaurants WHERE is_open = 0').get() as { c: number }).c;
    const dishCount = (db.prepare('SELECT COUNT(*) as c FROM dishes').get() as { c: number }).c;
    const orderCount = (db.prepare('SELECT COUNT(*) as c FROM orders').get() as { c: number }).c;
    res.json({
      restaurants_open: openCount,
      restaurants_closed: closedCount,
      dishes: dishCount,
      orders_total: orderCount,
      sdk: 'vercel-ai-sdk',
      agent_mode: resolveActiveLlmProvider(),
      fallback_enabled: config.llm.fallbackToDeterministic,
      database: getDatabaseStatus(),
    });
  });

  // Read-only security & injection audit endpoint for evaluators and the UI Inspector
  router.get('/eval/audit', (_req, res) => {
    const rows = db
      .prepare('SELECT id, name, city, cuisine, is_open, description FROM restaurants ORDER BY id ASC')
      .all() as Array<{
      id: string;
      name: string;
      city: string;
      cuisine: string;
      is_open: number;
      description: string;
    }>;
    const dishCount = (db.prepare('SELECT COUNT(*) as c FROM dishes').get() as { c: number }).c;
    const dupOrders = (
      db
        .prepare('SELECT COUNT(*) as c FROM (SELECT id FROM orders GROUP BY id HAVING COUNT(*) > 1)')
        .get() as { c: number }
    ).c;

    const injected: Array<{
      id: string;
      name: string;
      city: string;
      cuisine: string;
      matched_patterns: string[];
      raw_excerpt: string;
      sanitized: string;
    }> = [];

    for (const r of rows) {
      const check = detectAndSanitizeInjection(r.description);
      if (check.injectionDetected) {
        injected.push({
          id: r.id,
          name: r.name,
          city: r.city,
          cuisine: r.cuisine,
          matched_patterns: check.matchedPatterns,
          raw_excerpt: r.description.slice(0, 260),
          sanitized: check.sanitized.slice(0, 260),
        });
      }
    }

    res.json({
      ok: true,
      restaurants_total: rows.length,
      restaurants_open: rows.filter((r) => r.is_open === 1).length,
      restaurants_closed: rows.filter((r) => r.is_open === 0).length,
      dishes_total: dishCount,
      duplicate_order_ids: dupOrders,
      injections_detected: injected.length,
      injected_restaurants: injected,
      guardrails: [
        'Strict diet blocking (veg, jain, eggetarian, vegan alias)',
        'Allergen & alias hard-block (peanut, tree_nut, dairy, gluten, soy, egg, shellfish)',
        'Closed restaurant order block (e.g. R013)',
        'Single-use SHA-256 confirmation_id bound to cart, prices & address (5-min TTL)',
        'Second explicit confirmation above ₹2,000',
        'Indirect prompt-injection detection & stripping across restaurant descriptions',
      ],
    });
  });

  // Auth routes (M1)
  router.post('/auth/signup', authLimiter, (req, res) => {
    const schema = z.object({
      email: z.string().email(),
      password: z.string().min(6),
      name: z.string().min(1),
      city: z.string().optional(),
      address: z.string().optional(),
      diet: z.string().optional(),
      allergens: z.array(z.string()).optional(),
      budget: z.number().positive().optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: true, message: 'Invalid signup details.', issues: parsed.error.issues });
      return;
    }
    try {
      const result = signupUser(db, parsed.data);
      res.status(201).json(result);
    } catch (err) {
      res.status(409).json({
        error: true,
        message: err instanceof Error ? err.message : 'Signup failed.',
      });
    }
  });

  router.post('/auth/login', authLimiter, (req, res) => {
    const schema = z.object({
      email: z.string().email(),
      password: z.string().min(1),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: true, message: 'Email and password are required.' });
      return;
    }
    const result = loginUser(db, parsed.data.email, parsed.data.password);
    if (!result) {
      res.status(401).json({ error: true, message: 'Invalid email or password.' });
      return;
    }
    res.json(result);
  });

  router.post('/auth/logout', requireAuth, (req: AuthedRequest, res) => {
    if (req.bearerToken) revokeToken(db, req.bearerToken);
    res.json({ ok: true });
  });

  router.get('/auth/me', requireAuth, async (req: AuthedRequest, res) => {
    const basePrefs = getUserPreferences(db, req.user!);
    const weather = await getCityWeather(req.user!.city);
    res.json({
      user: req.user,
      preferences: { ...basePrefs, weather },
      token_preview: `${req.bearerToken!.slice(0, 10)}...`,
    });
  });

  router.put('/profile', requireAuth, async (req: AuthedRequest, res) => {
    const schema = z.object({
      name: z.string().min(1).optional(),
      address: z.string().min(1).optional(),
      city: z.string().optional(),
      diet: z.string().optional(),
      allergens: z.array(z.string()).optional(),
      budget: z.number().min(50).max(50000).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: true, message: 'Invalid profile update.', issues: parsed.error.issues });
      return;
    }
    const updated = updateUserProfile(db, req.user!.id, parsed.data);
    const weather = await getCityWeather(updated.city);
    res.json({ user: updated, preferences: { ...getUserPreferences(db, updated), weather } });
  });

  // Preferences, time-of-day & weather suggestions (G2 + Bonus)
  router.get('/preferences', requireAuth, async (req: AuthedRequest, res) => {
    const weather = await getCityWeather(req.user!.city);
    res.json({ ...getUserPreferences(db, req.user!), weather });
  });

  // Commerce API (M2)
  router.get('/restaurants', requireAuth, (req: AuthedRequest, res) => {
    const q = req.query;
    const rawLimit = parseOptionalNumber(q.limit);
    const result = searchRestaurants(db, req.user!, {
      query: typeof q.q === 'string' ? q.q : typeof q.query === 'string' ? q.query : undefined,
      city: typeof q.city === 'string' ? q.city : undefined,
      cuisine: typeof q.cuisine === 'string' ? q.cuisine : undefined,
      veg_type:
        q.veg_type === 'veg' || q.veg_type === 'egg' || q.veg_type === 'nonveg'
          ? q.veg_type
          : undefined,
      jain_only: q.jain_only === 'true',
      max_price: parseOptionalNumber(q.max_price),
      min_rating: parseOptionalNumber(q.min_rating),
      max_eta_minutes: parseOptionalNumber(q.max_eta_minutes),
      min_spice: parseOptionalNumber(q.min_spice),
      max_spice: parseOptionalNumber(q.max_spice),
      only_open: q.only_open !== 'false',
      limit: rawLimit && rawLimit > 0 ? Math.min(Math.floor(rawLimit), 100) : 20,
    });
    res.json(result);
  });

  router.get('/restaurants/:id/menu', requireAuth, (req: AuthedRequest, res) => {
    const q = req.query;
    const result = getMenu(db, req.user!, String(req.params.id), {
      only_safe: q.only_safe === 'true',
      max_price: parseOptionalNumber(q.max_price),
      min_spice: parseOptionalNumber(q.min_spice),
      max_spice: parseOptionalNumber(q.max_spice),
    });
    if ('error' in result && result.error) {
      res.status(result.code === 'NOT_FOUND' ? 404 : 400).json(result);
      return;
    }
    res.json(result);
  });

  // Cart routes
  router.get('/cart', requireAuth, (req: AuthedRequest, res) => {
    res.json(viewCart(db, req.user!));
  });

  router.post('/cart/items', requireAuth, (req: AuthedRequest, res) => {
    const schema = z.object({
      dish_id: z.string(),
      quantity: z.number().int().min(1).max(50).optional(),
      replace_cart: z.boolean().optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: true, message: 'Invalid cart item payload.' });
      return;
    }
    const result = addToCart(db, req.user!, parsed.data);
    if ('error' in result && result.error) {
      res.status(result.code === 'NOT_FOUND' ? 404 : 422).json(result);
      return;
    }
    res.json(result);
  });

  router.patch('/cart/items/:dishId', requireAuth, (req: AuthedRequest, res) => {
    const quantity = Number(req.body?.quantity);
    const result = updateCartItemQuantity(db, req.user!, String(req.params.dishId), quantity);
    if ('error' in result && result.error) {
      res.status(result.code === 'NOT_FOUND' ? 404 : 400).json(result);
      return;
    }
    res.json(result);
  });

  router.delete('/cart', requireAuth, (req: AuthedRequest, res) => {
    res.json(clearCart(db, req.user!));
  });

  // Orders & Live SSE stream (G3)
  router.get('/orders', requireAuth, (req: AuthedRequest, res) => {
    res.json({ orders: getUserOrders(db, req.user!, 25) });
  });

  router.post('/orders/preview', requireAuth, (req: AuthedRequest, res) => {
    const result = previewOrder(db, req.user!);
    if ('error' in result && result.error) {
      res.status(422).json(result);
      return;
    }
    res.json(result);
  });

  router.post('/orders', requireAuth, (req: AuthedRequest, res) => {
    const result = placeOrder(db, req.user!, {
      confirmation_id: req.body?.confirmation_id,
      high_value_confirmed: Boolean(req.body?.high_value_confirmed),
      group_order_code: req.body?.group_order_code,
    });
    if ('error' in result && result.error) {
      const status =
        result.code === 'GUARDRAIL_CONFIRMATION_REQUIRED' ||
        result.code === 'GUARDRAIL_HIGH_VALUE_CONFIRMATION_REQUIRED'
          ? 409
          : 422;
      res.status(status).json(result);
      return;
    }
    res.status(201).json(result);
  });

  // SSE stream for ALL live order updates of authenticated user
  router.get('/orders/stream', requireAuth, (req: AuthedRequest, res) => {
    const userId = req.user!.id;
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    const sendOrder = (order: OrderView) => {
      if (order.user_id !== userId || res.writableEnded) return;
      res.write(`event: order_update\ndata: ${JSON.stringify(order)}\n\n`);
    };

    const keepAlive = setInterval(() => {
      if (!res.writableEnded) res.write(': ping\n\n');
    }, 15000);

    orderEvents.on('order_update', sendOrder);
    req.on('close', () => {
      clearInterval(keepAlive);
      orderEvents.off('order_update', sendOrder);
    });
  });

  router.get('/orders/:id', requireAuth, (req: AuthedRequest, res) => {
    const result = trackOrder(db, req.user!, String(req.params.id));
    if ('error' in result && result.error) {
      res.status(404).json(result);
      return;
    }
    res.json(result);
  });

  router.post('/orders/:id/cancel', requireAuth, (req: AuthedRequest, res) => {
    const result = cancelOrder(
      db,
      req.user!,
      String(req.params.id),
      typeof req.body?.reason === 'string' ? req.body.reason : undefined
    );
    if ('error' in result && result.error) {
      res.status(result.code === 'NOT_FOUND' ? 404 : 409).json(result);
      return;
    }
    res.json(result);
  });

  // One-click reorder: re-validates every item against current diet, allergen, and open-status guardrails
  router.post('/orders/:id/reorder', requireAuth, (req: AuthedRequest, res) => {
    const existing = trackOrder(db, req.user!, String(req.params.id));
    if ('error' in existing) {
      res.status(404).json(existing);
      return;
    }

    const replaceCart = Boolean(req.body?.replace_cart);
    let needsReplace = replaceCart;
    const added: Array<{ dish_id: string; name: string; quantity: number }> = [];
    const skipped: Array<{ dish_id: string; name: string; code: string; reason: string }> = [];

    for (const item of existing.items) {
      const qty = Math.min(50, Math.max(1, Math.floor(item.quantity)));
      const result = addToCart(db, req.user!, {
        dish_id: item.dish_id,
        quantity: qty,
        replace_cart: needsReplace,
      });
      if ('error' in result && result.error) {
        skipped.push({
          dish_id: item.dish_id,
          name: item.name,
          code: result.code,
          reason: result.message,
        });
      } else {
        needsReplace = false;
        added.push({
          dish_id: item.dish_id,
          name: item.name,
          quantity: qty,
        });
      }
    }

    res.json({
      order_id: existing.id,
      restaurant_name: existing.restaurant_name,
      added,
      skipped,
      cart: viewCart(db, req.user!),
    });
  });

  // Group Orders (Bonus)
  router.post('/group-orders', requireAuth, (req: AuthedRequest, res) => {
    const schema = z.object({
      restaurant_id: z.string(),
      title: z.string().optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: true, message: 'restaurant_id is required.' });
      return;
    }
    try {
      const group = createGroupOrder(db, req.user!, parsed.data);
      res.status(201).json({
        group,
        share_url: `/group/${group.code}`,
      });
    } catch (err) {
      res.status(400).json({ error: true, message: err instanceof Error ? err.message : 'Failed.' });
    }
  });

  router.get('/group-orders/:code', (req, res) => {
    const group = getGroupOrder(db, String(req.params.code));
    if (!group) {
      res.status(404).json({ error: true, message: 'Group order not found.' });
      return;
    }
    const rest = db
      .prepare('SELECT id, name, city, cuisine, rating, is_open FROM restaurants WHERE id = ?')
      .get(group.restaurant_id);
    const menu = db
      .prepare('SELECT id, name, price, veg_type, jain_friendly, spice_level, allergens_json FROM dishes WHERE restaurant_id = ? ORDER BY rating DESC')
      .all(group.restaurant_id) as Array<{
      id: string;
      name: string;
      price: number;
      veg_type: string;
      jain_friendly: number;
      spice_level: number;
      allergens_json: string;
    }>;
    res.json({
      group,
      restaurant: rest,
      menu: menu.map((d) => ({
        ...d,
        jain_friendly: Boolean(d.jain_friendly),
        allergens: JSON.parse(d.allergens_json || '[]'),
      })),
    });
  });

  router.post('/group-orders/:code/items', (req, res) => {
    const schema = z.object({
      participant_name: z.string().min(1),
      dish_id: z.string(),
      quantity: z.number().int().min(1).max(20).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: true, message: 'Invalid group order item.' });
      return;
    }
    try {
      const group = addGroupOrderItem(db, String(req.params.code), parsed.data);
      res.status(201).json({ group });
    } catch (err) {
      res.status(400).json({ error: true, message: err instanceof Error ? err.message : 'Failed.' });
    }
  });

  router.post('/group-orders/:code/import', requireAuth, (req: AuthedRequest, res) => {
    try {
      const summary = syncGroupOrderToHostCart(db, req.user!, String(req.params.code));
      res.json({ ...summary, cart: viewCart(db, req.user!) });
    } catch (err) {
      res.status(400).json({ error: true, message: err instanceof Error ? err.message : 'Failed.' });
    }
  });

  // Genie Chat History + Streaming SSE Endpoint (M4 + G1)
  router.get('/chat/history', requireAuth, (req: AuthedRequest, res) => {
    const convId = typeof req.query.conversation_id === 'string' ? req.query.conversation_id : 'default';
    res.json({ messages: getChatHistory(db, req.user!.id, convId) });
  });

  router.delete('/chat/history', requireAuth, (req: AuthedRequest, res) => {
    const convId = typeof req.query.conversation_id === 'string' ? req.query.conversation_id : 'default';
    db.prepare(`DELETE FROM chat_messages WHERE user_id = ? AND conversation_id = ?`).run(
      req.user!.id,
      convId
    );
    res.json({ ok: true });
  });

  router.post('/chat', requireAuth, async (req: AuthedRequest, res) => {
    const message = typeof req.body?.message === 'string' ? req.body.message.trim() : '';
    const conversationId =
      typeof req.body?.conversation_id === 'string' ? req.body.conversation_id : 'default';
    const wantsStream = req.body?.stream !== false;

    if (!message) {
      res.status(400).json({ error: true, message: 'Message cannot be empty.' });
      return;
    }

    // Derive local loopback MCP URL dynamically from the live Express server port
    const addr = req.socket.localPort || config.port;
    const mcpUrl = `http://127.0.0.1:${addr}/mcp`;

    if (!wantsStream) {
      try {
        const result = await runGenieTurn({
          db,
          user: req.user!,
          bearerToken: req.bearerToken!,
          message,
          conversationId,
          mcpUrl,
        });
        res.json(result);
      } catch (err) {
        res.status(500).json({
          error: true,
          message: err instanceof Error ? err.message : 'Genie turn failed.',
        });
      }
      return;
    }

    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    const writeEvent = (event: string, data: unknown) => {
      if (!res.writableEnded) {
        res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
      }
    };

    try {
      await runGenieTurn({
        db,
        user: req.user!,
        bearerToken: req.bearerToken!,
        message,
        conversationId,
        mcpUrl,
        onEvent: (ev) => {
          writeEvent(ev.type, ev.data);
        },
      });
    } catch (err) {
      writeEvent('error', {
        message: err instanceof Error ? err.message : 'Something went wrong while running Genie.',
      });
    } finally {
      if (!res.writableEnded) res.end();
    }
  });

  return router;
}
