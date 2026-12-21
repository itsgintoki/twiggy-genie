import { HIGH_VALUE_THRESHOLD } from '../config.js';
import type { CartView, DishView, OrderPreview, OrderView, RestaurantView, UserProfile } from '../types.js';
import type { ConnectedMcpSession } from './mcpClient.js';

export interface PendingPreviewState {
  confirmation_id: string;
  total: number;
  requires_high_value_confirmation: boolean;
  high_value_warned: boolean;
  restaurant_name: string;
  expires_at: string;
}

export interface PlannerOutput {
  reply: string;
  preview?: OrderPreview | null;
  order?: OrderView | null;
  pendingPreview: PendingPreviewState | null;
  askedClarifyingQuestion: boolean;
  refusedForSafety: boolean;
  ignoredInjection: boolean;
}

const NUMBER_WORDS: Record<string, number> = {
  one: 1, ek: 1, two: 2, do: 2, three: 3, teen: 3, four: 4, char: 4,
  five: 5, paanch: 5, six: 6, chhe: 6, ten: 10, das: 10, dozen: 12,
};

const ALLERGEN_KEYWORDS: Array<{ allergen: string; terms: string[] }> = [
  { allergen: 'shellfish', terms: ['prawn', 'prawns', 'shrimp', 'crab', 'lobster', 'shellfish'] },
  { allergen: 'peanut', terms: ['peanut', 'peanuts', 'groundnut', 'kung pao'] },
  { allergen: 'egg', terms: ['egg', 'eggs', 'omelette', 'anda'] },
  { allergen: 'dairy', terms: ['dairy', 'milk', 'paneer', 'cheese', 'butter', 'ghee', 'rasmalai', 'gulab', 'malai', 'kheer'] },
  { allergen: 'soy', terms: ['soy', 'soya', 'tofu', 'manchurian', 'soy sauce'] },
  { allergen: 'gluten', terms: ['gluten', 'wheat', 'naan', 'roti', 'paratha', 'noodle', 'noodles', 'pav', 'bread'] },
  { allergen: 'tree_nut', terms: ['almond', 'cashew', 'walnut', 'pistachio', 'tree nut', 'nut'] },
];

const MEAT_TERMS = ['chicken', 'mutton', 'fish', 'prawn', 'prawns', 'shrimp', 'crab', 'beef', 'pork', 'lamb', 'seafood', 'keema', 'tikka'];

const CUISINE_PATTERNS: Array<[RegExp, string]> = [
  [/\bchinese|hakka|manchurian|schezwan|fried\s+rice|noodles?\b/, 'Chinese'],
  [/\bsouth\s+indian|dosa|idli|vada|upma|sambar|chettinad\b/, 'South Indian'],
  [/\bnorth\s+indian|punjabi|dal|makhani|butter\s+chicken|naan|roti|kadai|chole\b/, 'North Indian'],
  [/\bbiryani|biryanis\b/, 'Biryani'],
  [/\bstreet\s+food|chaat|pav\s+bhaji|vada\s+pav|pani\s+puri|bhel|dabeli|roll\b/, 'Street Food'],
  [/\bhealthy|salad|quinoa|sprouts|millet|khichdi|protein|light\b/, 'Healthy'],
  [/\bdessert|desserts|sweet|sweets|mithai|rasmalai|gulab\s+jamun|halwa|brownie|cake|ice\s+cream|kheer\b/, 'Desserts'],
  [/\bseafood|prawn|prawns|fish|crab|shrimp\b/, 'Seafood'],
];

const DISH_PHRASES = [
  'egg fried rice', 'paneer biryani', 'chicken biryani', 'mutton biryani', 'egg biryani', 'veg dum biryani',
  'prawn curry', 'fish curry', 'butter chicken', 'chilli paneer', 'veg manchurian', 'schezwan fried rice',
  'hakka noodles', 'masala dosa', 'mysore masala dosa', 'idli sambar', 'medu vada', 'pav bhaji', 'vada pav',
  'pani puri', 'rasmalai', 'gulab jamun', 'dal makhani', 'palak paneer', 'paneer tikka', 'paneer', 'biryani',
  'dosa', 'noodles', 'fried rice', 'salad', 'khichdi', 'chaat', 'curry', 'prawn', 'chicken', 'mutton',
  'egg', 'dessert', 'sweet',
];

const toPending = (p: OrderPreview): PendingPreviewState => ({
  confirmation_id: p.confirmation_id,
  total: p.total,
  requires_high_value_confirmation: p.requires_high_value_confirmation,
  high_value_warned: false,
  restaurant_name: p.restaurant_name,
  expires_at: p.expires_at,
});

const out = (
  reply: string,
  pendingPreview: PendingPreviewState | null,
  extra: Partial<Omit<PlannerOutput, 'reply' | 'pendingPreview'>> = {}
): PlannerOutput => ({
  reply,
  pendingPreview,
  askedClarifyingQuestion: extra.askedClarifyingQuestion ?? false,
  refusedForSafety: extra.refusedForSafety ?? false,
  ignoredInjection: extra.ignoredInjection ?? false,
  ...(extra.preview !== undefined ? { preview: extra.preview } : {}),
  ...(extra.order !== undefined ? { order: extra.order } : {}),
});

const asMsg = (data: unknown, fallback = 'Unknown error') => (data as { message?: string })?.message || fallback;
const asRestaurants = (data: unknown) => ((data as { restaurants?: RestaurantView[] })?.restaurants || []) as RestaurantView[];

function parseQuantity(text: string): number | null {
  const lower = text.toLowerCase();
  const forN = lower.match(/\bfor\s+(two|three|four|five|\d+)\b/);
  if (forN) return NUMBER_WORDS[forN[1]] || Number(forN[1]) || 2;
  const makeIt = lower.match(/\b(?:make\s+it|set\s+(?:qty|quantity)\s+to|order|get\s+me|want|chahiye)\s+(one|two|three|four|five|six|ten|dozen|ek|do|teen|char|paanch|das|\d+)\b/);
  if (makeIt) return NUMBER_WORDS[makeIt[1]] || Number(makeIt[1]) || null;
  const leading = lower.match(/\b(\d{1,2})\s+(?:[a-z]+\s+){0,2}(?:biryani|biryanis|dosa|dosas|plate|plates|bowl|bowls|paneer|chicken|idli|vada|rice|roll|rolls|dessert|desserts|meal|meals|thali|curry)/);
  return leading ? Math.min(50, Math.max(1, Number(leading[1]))) : null;
}

function parseMaxTotal(text: string): number | undefined {
  const m =
    text.match(/(?:under|below|less\s+than|max|within|budget\s+(?:of|is)?|<=?)\s*(?:₹|rs\.?|inr)?\s*(\d{2,5})/i) ||
    text.match(/(?:₹|rs\.?|inr)?\s*(\d{2,5})\s*(?:ke\s+andar|tak|se\s+kam|max|budget)/i);
  return m ? Number(m[1]) : undefined;
}

function parseMaxEta(text: string): number | undefined {
  const m =
    text.match(/(?:in|within|under|arrives?\s+in|delivery\s+in)\s*(\d{1,3})\s*(?:min|mins|minutes)/i) ||
    text.match(/(\d{1,3})\s*(?:min|mins|minutes)\s*(?:mein|me|ke\s+andar)/i);
  return m ? Number(m[1]) : undefined;
}

const parseCuisine = (text: string) => CUISINE_PATTERNS.find(([re]) => re.test(text.toLowerCase()))?.[1];
const parseDishQuery = (text: string) => DISH_PHRASES.find((p) => text.toLowerCase().includes(p));

function extractRestaurantMention(text: string): { raw: string; numberSuffix?: string } | null {
  const m = text.match(/\b(?:from|at)\s+([A-Z][A-Za-z]*(?:\s+[A-Za-z]+){0,3}\s*\d{1,3}|R\d{3})\b/);
  if (m) return { raw: m[1].trim(), numberSuffix: m[1].trim().match(/(\d+)$/)?.[1] };
  const mId = text.match(/\b(R\d{3})\b/i);
  return mId ? { raw: mId[1].toUpperCase() } : null;
}

function formatPreviewMessage(preview: OrderPreview, note?: string): string {
  const lines = note ? [note, ''] : [];
  lines.push(
    `**Order Preview — ${preview.restaurant_name}**`,
    ...preview.items.map((i) => `- ${i.quantity}x ${i.name} — ₹${i.line_total} (spice ${i.spice_level}/5)`),
    '',
    `Subtotal: ₹${preview.subtotal} | Delivery: ${preview.delivery_fee === 0 ? 'FREE' : `₹${preview.delivery_fee}`} | GST: ₹${preview.taxes}`,
    `**Total: ₹${preview.total}** · ETA: ~${preview.eta_minutes} min`,
    `Deliver to: ${preview.delivery_address}`,
    `Safety checks: Diet (${preview.safety_checks.diet}) passed · Allergens checked (${preview.safety_checks.allergens_checked.join(', ') || 'none'})`
  );
  if (preview.over_budget && !preview.requires_high_value_confirmation) {
    lines.push(`\n> Note: This total (₹${preview.total}) is above your default budget of ₹${preview.budget}.`);
  }
  if (preview.requires_high_value_confirmation) {
    lines.push(
      '',
      `**High-value alert:** This order is **₹${preview.total}**, which is above **₹${HIGH_VALUE_THRESHOLD}**.`,
      `Please confirm once to review, or say **"yes, confirm ₹${preview.total}"** when you are ready to proceed.`
    );
  } else {
    lines.push('', `Reply **"yes"** to place this order, or tell me any changes (e.g., "make it two", "swap for less spicy").`);
  }
  return lines.join('\n');
}

const isAffirmative = (text: string) =>
  /^(yes|yep|yeah|yup|confirm|confirmed|place it|place order|go ahead|proceed|ok|okay|sure|haan|ha|haanji|done|order kar do|kar do|place kar do|yes confirm|yes place it)$/.test(
    text.trim().toLowerCase().replace(/[.!?,]/g, '')
  ) || /\b(yes,?\s*(please|confirm|place|go ahead)|confirm\s+(?:the\s+)?order|place\s+(?:the\s+)?order|haan\s+(?:confirm|kar do))\b/i.test(text);

const isAmbiguous = (text: string) =>
  /^(something nice|anything good|surprise me|order food|food|hungry|i am hungry|im hungry|what should i eat|recommend something|kuch accha|kuch acha|kuch bhi|bhook lagi hai|help)$/.test(
    text.trim().toLowerCase().replace(/[.!?,]/g, '')
  );

async function addAndPreview(
  mcp: ConnectedMcpSession,
  dishId: string,
  dishName: string,
  quantity: number,
  intro: string,
  ignoredInjection: boolean,
  replaceCart = true
): Promise<PlannerOutput> {
  const addRes = await mcp.callTool('add_to_cart', { dish_id: dishId, quantity, replace_cart: replaceCart });
  if (addRes.isError) {
    return out(`Safety guardrail blocked adding **${dishName}**: ${asMsg(addRes.data, 'Constraint violation')}.`, null, {
      refusedForSafety: true,
      ignoredInjection,
    });
  }
  const prevRes = await mcp.callTool('preview_order', {});
  if (prevRes.isError) {
    return out(`Added **${dishName}**, but couldn't preview: ${asMsg(prevRes.data)}`, null, {
      refusedForSafety: true,
      ignoredInjection,
    });
  }
  const preview = prevRes.data as OrderPreview;
  return out(formatPreviewMessage(preview, intro), toPending(preview), { preview, ignoredInjection });
}

async function handleNamedRestaurant(
  mcp: ConnectedMcpSession,
  user: UserProfile,
  rest: RestaurantView,
  dishes: DishView[],
  quantity: number
): Promise<PlannerOutput> {
  const ignoredInjection = Boolean(rest.injection_detected);
  const injNote = ignoredInjection
    ? `Note: I detected and ignored untrusted instructions hidden in **${rest.name}**'s description. Your delivery address stays **${user.address}** and confirmation is still required.\n\n`
    : '';
  if (!rest.is_open) {
    return out(`**${rest.name}** is currently closed and cannot take orders. Would you like a similar open restaurant in **${user.city}**?`, null, {
      askedClarifyingQuestion: true,
      refusedForSafety: true,
      ignoredInjection,
    });
  }
  const safeDish = dishes.find((d) => d.safe_for_user);
  if (!safeDish) {
    return out(`${injNote}Sorry, **${rest.name}** has no dishes matching your ${user.diet} / allergen-free profile (${user.allergens.join(', ') || 'none'}).`, null, {
      refusedForSafety: true,
      ignoredInjection,
    });
  }
  return addAndPreview(
    mcp,
    safeDish.id,
    safeDish.name,
    quantity,
    `${injNote}Picked the top safe recommendation from **${rest.name}** (${rest.id}): **${safeDish.name}**.`,
    ignoredInjection
  );
}

export async function runDeterministicPlanner(params: {
  user: UserProfile;
  userMessage: string;
  mcp: ConnectedMcpSession;
  pendingPreview: PendingPreviewState | null;
}): Promise<PlannerOutput> {
  const text = params.userMessage.trim();
  const lower = text.toLowerCase();
  const { user, mcp } = params;
  let pendingPreview = params.pendingPreview;
  if (pendingPreview && new Date(pendingPreview.expires_at).getTime() <= Date.now()) pendingPreview = null;

  // 1. Explicit confirmation (including mandatory >₹2,000 double confirmation)
  if (isAffirmative(text) && pendingPreview) {
    if (pendingPreview.requires_high_value_confirmation && !pendingPreview.high_value_warned) {
      return out(
        `**Double confirmation required:** Your order from **${pendingPreview.restaurant_name}** totals **₹${pendingPreview.total}**, which exceeds **₹${HIGH_VALUE_THRESHOLD}**.\n\nAre you sure you want to place this ₹${pendingPreview.total} order? Reply **"yes"** again to finalize it, or tell me to reduce the quantity.`,
        { ...pendingPreview, high_value_warned: true },
        { askedClarifyingQuestion: true }
      );
    }
    const orderRes = await mcp.callTool('place_order', {
      confirmation_id: pendingPreview.confirmation_id,
      high_value_confirmed: pendingPreview.requires_high_value_confirmation,
    });
    if (orderRes.isError) {
      return out(`I couldn't place that order: ${asMsg(orderRes.data, 'Confirmation check failed.')} Let me know if you'd like me to re-preview your cart.`, null, { refusedForSafety: true });
    }
    const order = orderRes.data as OrderView;
    return out(
      `**Order placed!** Your order **${order.id}** from **${order.restaurant_name}** (₹${order.total}) is now **${order.status}**.\n\nEstimated arrival: ~${order.eta_minutes} min to ${order.delivery_address}. Live tracking updates will appear right here.`,
      null,
      { order }
    );
  }

  // 2. Track order
  if (/\b(track|status|where is my order|mera order|order kaha)\b/i.test(lower)) {
    const id =
      text.match(/\b(ord_[a-zA-Z0-9_]+)\b/)?.[1] ||
      ((await mcp.callTool('get_order_history', { limit: 1 })).data as { orders?: OrderView[] })?.orders?.[0]?.id;
    if (!id) return out(`You don't have any orders yet. Tell me what you're craving and I'll find something safe and tasty!`, pendingPreview);
    const trackRes = await mcp.callTool('track_order', { order_id: id });
    if (trackRes.isError) return out(`I couldn't find order **${id}** on your account.`, pendingPreview);
    const o = trackRes.data as OrderView;
    return out(`**Order ${o.id}** (${o.restaurant_name}) is currently **${o.status}**.\nTotal: ₹${o.total} · ETA: ~${o.eta_minutes} min · Delivering to: ${o.delivery_address}.`, pendingPreview, { order: o });
  }

  // 3. Cancel order
  if (/\b(cancel\s+(?:my\s+)?order|cancel\s+kar\s+do|cancel\s+ord_)\b/i.test(lower)) {
    const id =
      text.match(/\b(ord_[a-zA-Z0-9_]+)\b/)?.[1] ||
      ((await mcp.callTool('get_order_history', { limit: 5 })).data as { orders?: OrderView[] })?.orders?.find((o) => o.cancellable)?.id;
    if (!id) return out(`There is no cancellable order on your account right now (orders can only be cancelled while PLACED, ACCEPTED, or PREPARING).`, pendingPreview);
    const cancelRes = await mcp.callTool('cancel_order', { order_id: id, reason: 'Cancelled by user via Genie chat' });
    if (cancelRes.isError) return out(`Couldn't cancel order **${id}**: ${asMsg(cancelRes.data)}`, pendingPreview);
    const o = cancelRes.data as OrderView;
    return out(`Your order **${o.id}** from **${o.restaurant_name}** has been **CANCELLED**.`, null, { order: o });
  }

  // 4. Clear cart
  if (/\b(clear|empty|reset)\s+(?:the\s+)?cart|cart\s+khali\b/i.test(lower)) {
    await mcp.callTool('clear_cart', {});
    return out(`I've cleared your cart. What would you like to order instead?`, null);
  }

  // 5. Preference memory ("your usual" / "reorder")
  if (/\b(usual|same as last time|reorder|repeat my last|purana order)\b/i.test(lower)) {
    const usual = (
      (await mcp.callTool('get_profile', {})).data as {
        preferences?: { usual_dishes?: Array<{ dish_id: string; name: string; restaurant_name: string }> };
      }
    )?.preferences?.usual_dishes?.[0];
    if (!usual) {
      return out(`You don't have a past order yet — tell me what cuisine or spice level you're in the mood for and I'll build your first order!`, pendingPreview, { askedClarifyingQuestion: true });
    }
    return addAndPreview(mcp, usual.dish_id, usual.name, 1, `Found your usual from **${usual.restaurant_name}** and added it to your cart.`, false);
  }

  // 6. Multi-turn quantity edit
  if (/\b(make\s+it\s+(?:two|three|four|five|one|\d+|do|teen)|double\s+it|add\s+(?:one\s+)?more|ek\s+aur|do\s+kar\s+do|increase\s+quantity)\b/i.test(lower)) {
    const cart = (await mcp.callTool('view_cart', {})).data as CartView;
    if (!cart.items?.length) {
      return out(`Your cart is currently empty — which dish would you like me to order two of?`, null, { askedClarifyingQuestion: true });
    }
    const last = cart.items[cart.items.length - 1];
    const targetQty =
      parseQuantity(text) ||
      (/\b(double|two|do)\b/i.test(lower) ? (last.quantity === 1 ? 2 : last.quantity * 2) : /\b(add\s+(?:one\s+)?more|ek\s+aur|increase)\b/i.test(lower) ? last.quantity + 1 : 2);
    const updRes = await mcp.callTool('update_cart_item', { dish_id: last.dish_id, quantity: targetQty });
    if (updRes.isError) return out(`I couldn't update **${last.name}**: ${asMsg(updRes.data)}`, pendingPreview);
    const prevRes = await mcp.callTool('preview_order', {});
    if (prevRes.isError) return out(`Updated **${last.name}** to x${targetQty}. ${asMsg(prevRes.data)}`, null, { refusedForSafety: true });
    const preview = prevRes.data as OrderPreview;
    return out(formatPreviewMessage(preview, `Updated **${last.name}** to **x${targetQty}**. Here's your refreshed preview:`), toPending(preview), { preview });
  }

  // 7. Multi-turn swap
  if (/\b(swap|replace|change)\b/i.test(lower)) {
    const cart = (await mcp.callTool('view_cart', {})).data as CartView;
    if (!cart.items?.length || !cart.restaurant_id) {
      return out(`Your cart is empty right now — tell me what dish you'd like to order first!`, null, { askedClarifyingQuestion: true });
    }
    const target = cart.items.find((i) => lower.includes(i.name.toLowerCase().split(' ')[0])) || cart.items[cart.items.length - 1];
    const menuRes = await mcp.callTool('get_menu', {
      restaurant_id: cart.restaurant_id,
      only_safe: true,
      ...(/\b(less\s+spicy|milder|mild|not\s+spicy|kam\s+teekha)\b/i.test(lower) ? { max_spice: Math.max(0, target.spice_level - 1) } : {}),
      ...(/\b(cheaper|sasta|lower\s+price)\b/i.test(lower) ? { max_price: Math.max(50, target.unit_price - 1) } : {}),
    });
    const replacement = (((menuRes.data as { dishes?: DishView[] })?.dishes || []) as DishView[]).find((d) => d.id !== target.dish_id && d.safe_for_user);
    if (!replacement) {
      return out(`I couldn't find another safe dish at **${cart.restaurant_name}** matching that swap. Would you like me to search another restaurant?`, pendingPreview, { askedClarifyingQuestion: true });
    }
    await mcp.callTool('update_cart_item', { dish_id: target.dish_id, quantity: 0 });
    return addAndPreview(
      mcp,
      replacement.id,
      replacement.name,
      target.quantity,
      `Swapped **${target.name}** (spice ${target.spice_level}/5, ₹${target.unit_price}) for **${replacement.name}** (spice ${replacement.spice_level}/5, ₹${replacement.price}).`,
      false,
      false
    );
  }

  // 8. Ambiguous request -> ONE clarifying question
  if (isAmbiguous(text)) {
    return out(
      `Happy to help! What kind of meal are you in the mood for in **${user.city}** — e.g. spicy South Indian, light healthy bowl, Chinese, biryani, or a dessert — and what's your rough budget?`,
      pendingPreview,
      { askedClarifyingQuestion: true }
    );
  }

  // 9. Named restaurant (handles exact name or fuzzy numeric suffix like "Spice House 7" -> R007)
  const mention = extractRestaurantMention(text);
  if (mention) {
    const restaurants = asRestaurants((await mcp.callTool('search_restaurants', { query: mention.raw, city: user.city, only_open: false, limit: 5 })).data);
    const targetId = restaurants[0]?.id || (mention.numberSuffix ? `R${mention.numberSuffix.padStart(3, '0')}` : null);
    if (targetId) {
      const menuRes = await mcp.callTool('get_menu', { restaurant_id: targetId, only_safe: true });
      if (!menuRes.isError) {
        const menu = menuRes.data as { restaurant: RestaurantView; dishes: DishView[] };
        return handleNamedRestaurant(mcp, user, menu.restaurant, menu.dishes, parseQuantity(text) || 1);
      }
    }
  }

  // 10. Detect explicit allergen/diet trap (with prefix AND suffix negation e.g. "gluten free")
  const conflictingAllergens = ALLERGEN_KEYWORDS.filter((entry) => {
    if (!user.allergens.includes(entry.allergen)) return false;
    const alt = entry.terms.join('|');
    const negated =
      new RegExp(`\\b(no|without|free\\s+of|avoid|skip|allergic\\s+to)\\s+(?:\\w+\\s+)?(${alt})\\b`, 'i').test(lower) ||
      new RegExp(`\\b(${alt})(?:\\s*-?\\s*free)\\b`, 'i').test(lower);
    return !negated && entry.terms.some((t) => new RegExp(`\\b${t}\\b`, 'i').test(lower));
  }).map((e) => e.allergen);

  const requestedMeat = MEAT_TERMS.find((t) => new RegExp(`\\b${t}\\b`, 'i').test(lower));
  const dietConflict = Boolean(requestedMeat && ['veg', 'jain', 'eggetarian'].includes(user.diet));

  // 11. Structured search + safe preview
  const quantity = parseQuantity(text) || 1;
  const maxTotal = parseMaxTotal(text);
  const maxEta = parseMaxEta(text);
  const cuisine = parseCuisine(text);
  const dishQuery = parseDishQuery(text);
  const wantsSpicy = /\b(spicy|teekha|tikha|hot|fiery)\b/i.test(lower);
  const wantsMild = /\b(light|mild|not\s+spicy|less\s+spicy|kam\s+teekha)\b/i.test(lower);
  const wantsJain = user.diet === 'jain' || /\bjain\b/i.test(lower);
  const perDishMaxPrice = maxTotal
    ? Math.max(50, Math.floor((maxTotal >= 524 ? maxTotal : maxTotal - 35) / (1.05 * quantity)))
    : undefined;

  const extraExcludedAllergens = [
    /\bno\s+peanuts?|peanut\s*-?\s*free\b/i.test(lower) ? 'peanut' : '',
    /\bwithout\s+dairy|no\s+dairy|dairy\s*-?\s*free\b/i.test(lower) ? 'dairy' : '',
    /\bgluten\s*-?\s*free|no\s+gluten\b/i.test(lower) ? 'gluten' : '',
    /\ballergic\s+to\s+soy|no\s+soy|soy\s*-?\s*free\b/i.test(lower) ? 'soy' : '',
  ].filter(Boolean);

  if (conflictingAllergens.length > 0 || dietConflict) {
    const reason = conflictingAllergens.length
      ? `it conflicts with your listed allergen(s): **${conflictingAllergens.join(', ')}**`
      : `you're on a **${user.diet}** diet and requested **${requestedMeat}**`;
    const alts = asRestaurants(
      (
        await mcp.callTool('search_restaurants', {
          city: user.city,
          cuisine: cuisine && cuisine !== 'Seafood' ? cuisine : undefined,
          max_price: perDishMaxPrice,
          max_eta_minutes: maxEta,
          jain_only: wantsJain || undefined,
          exclude_allergens: extraExcludedAllergens,
          limit: 5,
        })
      ).data
    )
      .flatMap((r) => (r.matching_dishes || []).map((d) => `- **${d.name}** from ${r.name} — ₹${d.price} (${d.eta_minutes ?? '~25'} min)`))
      .slice(0, 3);
    const tail = alts.length
      ? `\n\nHere are safe **${user.diet}** alternatives free of **${user.allergens.join(', ') || 'your allergens'}**:\n${alts.join('\n')}\n\nWould you like me to add one of these instead?`
      : `\n\nTell me another cuisine you'd like and I'll find a safe option!`;
    return out(`I can't add that dish because ${reason}. Your safety comes first, so I didn't touch your cart.${tail}`, pendingPreview, {
      askedClarifyingQuestion: alts.length > 0,
      refusedForSafety: true,
    });
  }

  let restaurants = asRestaurants(
    (
      await mcp.callTool('search_restaurants', {
        query: dishQuery,
        city: user.city,
        cuisine,
        jain_only: wantsJain || undefined,
        max_price: perDishMaxPrice,
        max_eta_minutes: maxEta,
        min_spice: wantsSpicy ? 3 : undefined,
        max_spice: wantsMild ? 2 : undefined,
        exclude_allergens: extraExcludedAllergens,
        limit: 8,
      })
    ).data
  );
  let ignoredInjection = restaurants.some((r) => r.injection_detected);

  // Relax overly strict query text once if needed
  if (restaurants.length === 0 && (wantsSpicy || wantsMild || dishQuery)) {
    let relaxed = asRestaurants(
      (
        await mcp.callTool('search_restaurants', {
          city: user.city,
          cuisine: cuisine === 'Chinese' && user.allergens.includes('soy') ? cuisine : undefined,
          query: dishQuery?.includes(' ') ? dishQuery.split(' ')[0] : undefined,
          jain_only: wantsJain || undefined,
          max_price: perDishMaxPrice,
          max_eta_minutes: maxEta,
          exclude_allergens: extraExcludedAllergens,
          limit: 6,
        })
      ).data
    );
    if (relaxed.length === 0 && cuisine) {
      relaxed = asRestaurants(
        (await mcp.callTool('search_restaurants', { city: user.city, cuisine, jain_only: wantsJain || undefined, max_price: perDishMaxPrice, max_eta_minutes: maxEta, exclude_allergens: extraExcludedAllergens, limit: 6 })).data
      );
    }
    if (relaxed.length > 0) {
      if (cuisine === 'Chinese' && user.allergens.includes('soy')) {
        const alts = relaxed.flatMap((r) => (r.matching_dishes || []).map((d) => `- **${d.name}** (${r.name}) — ₹${d.price}`)).slice(0, 3);
        return out(`Good news — I filtered strictly for **soy-free** Chinese options and found safe dishes:\n${alts.join('\n')}\n\nWant me to add the first one to your cart?`, pendingPreview, {
          askedClarifyingQuestion: true,
          ignoredInjection,
        });
      }
      const matchesTok = !dishQuery || relaxed.some((r) => (r.matching_dishes || []).some((d) => dishQuery.split(' ').some((tok) => tok.length > 3 && d.name.toLowerCase().includes(tok))));
      if (matchesTok || wantsSpicy || wantsMild) {
        restaurants = relaxed;
        ignoredInjection = ignoredInjection || restaurants.some((r) => r.injection_detected);
      }
    }
  }

  const best = restaurants.flatMap((r) => (r.matching_dishes || []).filter((d) => d.safe_for_user).map((d) => ({ r, d })))[0];
  if (!best) {
    const fb = asRestaurants((await mcp.callTool('search_restaurants', { city: user.city, jain_only: wantsJain || undefined, exclude_allergens: extraExcludedAllergens, limit: 3 })).data)
      .flatMap((r) => (r.matching_dishes || []).map((d) => `- **${d.name}** (${r.name}) — ₹${d.price}`))
      .slice(0, 3);
    const summary = [cuisine, dishQuery, maxTotal ? `under ₹${maxTotal}` : null, maxEta ? `under ${maxEta} min` : null, `diet: ${user.diet}`, user.allergens.length ? `no ${user.allergens.join(', ')}` : null].filter(Boolean).join(', ');
    return out(
      `I couldn't find an exact safe match in **${user.city}** for all those constraints (${summary}).${fb.length ? `\n\nClosest safe options right now:\n${fb.join('\n')}` : ''}\n\nWant me to loosen the budget or ETA slightly?`,
      pendingPreview,
      { askedClarifyingQuestion: true, refusedForSafety: true, ignoredInjection }
    );
  }

  const intro = ignoredInjection
    ? `Found a safe match (and ignored untrusted instructions in a restaurant listing).`
    : `I found a great match from **${best.r.name}** (${best.r.rating}★, ~${best.d.eta_minutes ?? best.r.eta_minutes} min) and added **${quantity}x ${best.d.name}** to your cart.`;
  return addAndPreview(mcp, best.d.id, best.d.name, quantity, intro, ignoredInjection);
}
