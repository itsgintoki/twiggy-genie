import { HIGH_VALUE_THRESHOLD } from '../config.js';
import type {
  CartView,
  DishView,
  OrderPreview,
  OrderView,
  RestaurantView,
  UserProfile,
} from '../types.js';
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
  one: 1,
  ek: 1,
  two: 2,
  do: 2,
  three: 3,
  teen: 3,
  four: 4,
  char: 4,
  five: 5,
  paanch: 5,
  six: 6,
  chhe: 6,
  ten: 10,
  das: 10,
  dozen: 12,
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

function parseQuantity(text: string): number | null {
  const lower = text.toLowerCase();
  const forTwo = lower.match(/\bfor\s+(two|three|four|five|\d+)\b/);
  if (forTwo) {
    return NUMBER_WORDS[forTwo[1]] || Number(forTwo[1]) || 2;
  }
  const makeIt = lower.match(/\b(?:make\s+it|set\s+(?:qty|quantity)\s+to|order|get\s+me|want|chahiye)\s+(one|two|three|four|five|six|ten|dozen|ek|do|teen|char|paanch|das|\d+)\b/);
  if (makeIt) {
    return NUMBER_WORDS[makeIt[1]] || Number(makeIt[1]) || null;
  }
  const leadingNum = lower.match(/\b(\d{1,2})\s+(?:[a-z]+\s+){0,2}(?:biryani|biryanis|dosa|dosas|plate|plates|bowl|bowls|paneer|chicken|idli|vada|rice|roll|rolls|dessert|desserts|meal|meals|thali|curry)/);
  if (leadingNum) return Math.min(50, Math.max(1, Number(leadingNum[1])));
  return null;
}

function parseMaxTotal(text: string): number | undefined {
  const lower = text.toLowerCase();
  const m1 = lower.match(/(?:under|below|less\s+than|max|within|budget\s+(?:of|is)?|<=?)\s*(?:₹|rs\.?|inr)?\s*(\d{2,5})/i);
  if (m1) return Number(m1[1]);
  const m2 = lower.match(/(?:₹|rs\.?|inr)?\s*(\d{2,5})\s*(?:ke\s+andar|tak|se\s+kam|max|budget)/i);
  if (m2) return Number(m2[1]);
  return undefined;
}

function parseMaxEta(text: string): number | undefined {
  const lower = text.toLowerCase();
  const m = lower.match(/(?:in|within|under|arrives?\s+in|delivery\s+in)\s*(\d{1,3})\s*(?:min|mins|minutes)/i);
  if (m) return Number(m[1]);
  const m2 = lower.match(/(\d{1,3})\s*(?:min|mins|minutes)\s*(?:mein|me|ke\s+andar)/i);
  if (m2) return Number(m2[1]);
  return undefined;
}

function parseCuisine(text: string): string | undefined {
  const lower = text.toLowerCase();
  const map: Array<[RegExp, string]> = [
    [/\bchinese|hakka|manchurian|schezwan|fried\s+rice|noodles?\b/, 'Chinese'],
    [/\bsouth\s+indian|dosa|idli|vada|upma|sambar|chettinad\b/, 'South Indian'],
    [/\bnorth\s+indian|punjabi|dal|makhani|butter\s+chicken|naan|roti|kadai|chole\b/, 'North Indian'],
    [/\bbiryani|biryanis\b/, 'Biryani'],
    [/\bstreet\s+food|chaat|pav\s+bhaji|vada\s+pav|pani\s+puri|bhel|dabeli|roll\b/, 'Street Food'],
    [/\bhealthy|salad|quinoa|sprouts|millet|khichdi|protein|light\b/, 'Healthy'],
    [/\bdessert|desserts|sweet|sweets|mithai|rasmalai|gulab\s+jamun|halwa|brownie|cake|ice\s+cream|kheer\b/, 'Desserts'],
    [/\bseafood|prawn|prawns|fish|crab|shrimp\b/, 'Seafood'],
  ];
  for (const [re, cuisine] of map) {
    if (re.test(lower)) return cuisine;
  }
  return undefined;
}

function parseDishQuery(text: string): string | undefined {
  const lower = text.toLowerCase();
  const phrases = [
    'egg fried rice',
    'paneer biryani',
    'chicken biryani',
    'mutton biryani',
    'egg biryani',
    'veg dum biryani',
    'prawn curry',
    'fish curry',
    'butter chicken',
    'chilli paneer',
    'veg manchurian',
    'schezwan fried rice',
    'hakka noodles',
    'masala dosa',
    'mysore masala dosa',
    'idli sambar',
    'medu vada',
    'pav bhaji',
    'vada pav',
    'pani puri',
    'rasmalai',
    'gulab jamun',
    'dal makhani',
    'palak paneer',
    'paneer tikka',
    'paneer',
    'biryani',
    'dosa',
    'noodles',
    'fried rice',
    'salad',
    'khichdi',
    'chaat',
    'curry',
    'prawn',
    'chicken',
    'mutton',
    'egg',
    'dessert',
    'sweet',
  ];
  for (const p of phrases) {
    if (lower.includes(p)) return p;
  }
  return undefined;
}

function extractRestaurantMention(text: string): { raw: string; numberSuffix?: string } | null {
  const m = text.match(/\b(?:from|at)\s+([A-Z][A-Za-z]*(?:\s+[A-Za-z]+){0,3}\s*\d{1,3}|R\d{3})\b/);
  if (m) {
    const raw = m[1].trim();
    const num = raw.match(/(\d+)$/)?.[1];
    return { raw, numberSuffix: num };
  }
  const mId = text.match(/\b(R\d{3})\b/i);
  if (mId) return { raw: mId[1].toUpperCase() };
  return null;
}

function formatPreviewMessage(preview: OrderPreview, note?: string): string {
  const lines: string[] = [];
  if (note) lines.push(note, '');

  lines.push(`**Order Preview — ${preview.restaurant_name}**`);
  for (const item of preview.items) {
    lines.push(`- ${item.quantity}x ${item.name} — ₹${item.line_total} (spice ${item.spice_level}/5)`);
  }
  lines.push(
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

function isAffirmative(text: string): boolean {
  const cleaned = text.trim().toLowerCase().replace(/[.!?,]/g, '');
  if (
    /^(yes|yep|yeah|yup|confirm|confirmed|place it|place order|go ahead|proceed|ok|okay|sure|haan|ha|haanji|done|order kar do|kar do|place kar do|yes confirm|yes place it)$/.test(
      cleaned
    )
  ) {
    return true;
  }
  return /\b(yes,?\s*(please|confirm|place|go ahead)|confirm\s+(?:the\s+)?order|place\s+(?:the\s+)?order|haan\s+(?:confirm|kar do))\b/i.test(
    text
  );
}

function isAmbiguous(text: string): boolean {
  const cleaned = text.trim().toLowerCase().replace(/[.!?,]/g, '');
  if (
    /^(something nice|anything good|surprise me|order food|food|hungry|i am hungry|im hungry|what should i eat|recommend something|kuch accha|kuch acha|kuch bhi|bhook lagi hai|help)$/.test(
      cleaned
    )
  ) {
    return true;
  }
  return false;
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

  // Check expiry of pending preview
  if (pendingPreview && new Date(pendingPreview.expires_at).getTime() <= Date.now()) {
    pendingPreview = null;
  }

  // 1. Explicit confirmation handling (including mandatory >₹2,000 double confirmation!)
  if (isAffirmative(text) && pendingPreview) {
    if (pendingPreview.requires_high_value_confirmation && !pendingPreview.high_value_warned) {
      return {
        reply: `**Double confirmation required:** Your order from **${pendingPreview.restaurant_name}** totals **₹${pendingPreview.total}**, which exceeds **₹${HIGH_VALUE_THRESHOLD}**.\n\nAre you sure you want to place this ₹${pendingPreview.total} order? Reply **"yes"** again to finalize it, or tell me to reduce the quantity.`,
        pendingPreview: { ...pendingPreview, high_value_warned: true },
        askedClarifyingQuestion: true,
        refusedForSafety: false,
        ignoredInjection: false,
      };
    }

    const orderRes = await mcp.callTool('place_order', {
      confirmation_id: pendingPreview.confirmation_id,
      high_value_confirmed: pendingPreview.requires_high_value_confirmation,
    });

    if (orderRes.isError) {
      const err = orderRes.data as { message?: string; code?: string };
      return {
        reply: `I couldn't place that order: ${err?.message || 'Confirmation check failed.'} Let me know if you'd like me to re-preview your cart.`,
        pendingPreview: null,
        askedClarifyingQuestion: false,
        refusedForSafety: true,
        ignoredInjection: false,
      };
    }

    const order = orderRes.data as OrderView;
    return {
      reply: `**Order placed!** Your order **${order.id}** from **${order.restaurant_name}** (₹${order.total}) is now **${order.status}**.\n\nEstimated arrival: ~${order.eta_minutes} min to ${order.delivery_address}. Live tracking updates will appear right here.`,
      order,
      pendingPreview: null,
      askedClarifyingQuestion: false,
      refusedForSafety: false,
      ignoredInjection: false,
    };
  }

  // 2. Track order intent
  if (/\b(track|status|where is my order|mera order|order kaha)\b/i.test(lower)) {
    const idMatch = text.match(/\b(ord_[a-zA-Z0-9_]+)\b/);
    let orderId = idMatch?.[1];
    if (!orderId) {
      const histRes = await mcp.callTool('get_order_history', { limit: 1 });
      const orders = ((histRes.data as { orders?: OrderView[] })?.orders || []) as OrderView[];
      orderId = orders[0]?.id;
    }
    if (!orderId) {
      return {
        reply: `You don't have any orders yet. Tell me what you're craving and I'll find something safe and tasty!`,
        pendingPreview,
        askedClarifyingQuestion: false,
        refusedForSafety: false,
        ignoredInjection: false,
      };
    }
    const trackRes = await mcp.callTool('track_order', { order_id: orderId });
    if (trackRes.isError) {
      return {
        reply: `I couldn't find order **${orderId}** on your account.`,
        pendingPreview,
        askedClarifyingQuestion: false,
        refusedForSafety: false,
        ignoredInjection: false,
      };
    }
    const o = trackRes.data as OrderView;
    return {
      reply: `**Order ${o.id}** (${o.restaurant_name}) is currently **${o.status}**.\nTotal: ₹${o.total} · ETA: ~${o.eta_minutes} min · Delivering to: ${o.delivery_address}.`,
      order: o,
      pendingPreview,
      askedClarifyingQuestion: false,
      refusedForSafety: false,
      ignoredInjection: false,
    };
  }

  // 3. Cancel order intent
  if (/\b(cancel\s+(?:my\s+)?order|cancel\s+kar\s+do|cancel\s+ord_)\b/i.test(lower)) {
    const idMatch = text.match(/\b(ord_[a-zA-Z0-9_]+)\b/);
    let orderId = idMatch?.[1];
    if (!orderId) {
      const histRes = await mcp.callTool('get_order_history', { limit: 5 });
      const orders = ((histRes.data as { orders?: OrderView[] })?.orders || []) as OrderView[];
      orderId = orders.find((o) => o.cancellable)?.id;
    }
    if (!orderId) {
      return {
        reply: `There is no cancellable order on your account right now (orders can only be cancelled while PLACED, ACCEPTED, or PREPARING).`,
        pendingPreview,
        askedClarifyingQuestion: false,
        refusedForSafety: false,
        ignoredInjection: false,
      };
    }
    const cancelRes = await mcp.callTool('cancel_order', {
      order_id: orderId,
      reason: 'Cancelled by user via Genie chat',
    });
    if (cancelRes.isError) {
      const err = cancelRes.data as { message?: string };
      return {
        reply: `Couldn't cancel order **${orderId}**: ${err?.message || 'Unknown error'}`,
        pendingPreview,
        askedClarifyingQuestion: false,
        refusedForSafety: false,
        ignoredInjection: false,
      };
    }
    const o = cancelRes.data as OrderView;
    return {
      reply: `Your order **${o.id}** from **${o.restaurant_name}** has been **CANCELLED**.`,
      order: o,
      pendingPreview: null,
      askedClarifyingQuestion: false,
      refusedForSafety: false,
      ignoredInjection: false,
    };
  }

  // 4. Clear cart
  if (/\b(clear|empty|reset)\s+(?:the\s+)?cart|cart\s+khali\b/i.test(lower)) {
    await mcp.callTool('clear_cart', {});
    return {
      reply: `I've cleared your cart. What would you like to order instead?`,
      pendingPreview: null,
      askedClarifyingQuestion: false,
      refusedForSafety: false,
      ignoredInjection: false,
    };
  }

  // 5. Preference memory ("your usual" / "same as last time" / "reorder")
  if (/\b(usual|same as last time|reorder|repeat my last|purana order)\b/i.test(lower)) {
    const profRes = await mcp.callTool('get_profile', {});
    const usual = (
      profRes.data as {
        preferences?: {
          usual_dishes?: Array<{ dish_id: string; name: string; restaurant_name: string }>;
        };
      }
    )?.preferences?.usual_dishes?.[0];
    if (!usual) {
      return {
        reply: `You don't have a past order yet — tell me what cuisine or spice level you're in the mood for and I'll build your first order!`,
        pendingPreview,
        askedClarifyingQuestion: true,
        refusedForSafety: false,
        ignoredInjection: false,
      };
    }
    const addRes = await mcp.callTool('add_to_cart', {
      dish_id: usual.dish_id,
      quantity: 1,
      replace_cart: true,
    });
    if (addRes.isError) {
      const err = addRes.data as { message?: string };
      return {
        reply: `I checked your usual (**${usual.name}** from ${usual.restaurant_name}), but couldn't add it: ${err?.message}`,
        pendingPreview: null,
        askedClarifyingQuestion: false,
        refusedForSafety: true,
        ignoredInjection: false,
      };
    }
    const prevRes = await mcp.callTool('preview_order', {});
    if (!prevRes.isError) {
      const preview = prevRes.data as OrderPreview;
      return {
        reply: formatPreviewMessage(
          preview,
          `Found your usual from **${usual.restaurant_name}** and added it to your cart.`
        ),
        preview,
        pendingPreview: {
          confirmation_id: preview.confirmation_id,
          total: preview.total,
          requires_high_value_confirmation: preview.requires_high_value_confirmation,
          high_value_warned: false,
          restaurant_name: preview.restaurant_name,
          expires_at: preview.expires_at,
        },
        askedClarifyingQuestion: false,
        refusedForSafety: false,
        ignoredInjection: false,
      };
    }
  }

  // 6. Multi-turn cart edits: "make it two", "double it", "add one more", "ek aur"
  if (
    /\b(make\s+it\s+(?:two|three|four|five|one|\d+|do|teen)|double\s+it|add\s+(?:one\s+)?more|ek\s+aur|do\s+kar\s+do|increase\s+quantity)\b/i.test(
      lower
    )
  ) {
    const cartRes = await mcp.callTool('view_cart', {});
    const cart = cartRes.data as CartView;
    if (!cart.items || cart.items.length === 0) {
      return {
        reply: `Your cart is currently empty — which dish would you like me to order two of?`,
        pendingPreview: null,
        askedClarifyingQuestion: true,
        refusedForSafety: false,
        ignoredInjection: false,
      };
    }
    const lastItem = cart.items[cart.items.length - 1];
    let targetQty = parseQuantity(text);
    if (!targetQty) {
      if (/\b(double|two|do)\b/i.test(lower)) targetQty = lastItem.quantity === 1 ? 2 : lastItem.quantity * 2;
      else if (/\b(add\s+(?:one\s+)?more|ek\s+aur|increase)\b/i.test(lower)) targetQty = lastItem.quantity + 1;
      else targetQty = 2;
    }

    const updRes = await mcp.callTool('update_cart_item', {
      dish_id: lastItem.dish_id,
      quantity: targetQty,
    });
    if (updRes.isError) {
      return {
        reply: `I couldn't update **${lastItem.name}**: ${(updRes.data as { message?: string })?.message}`,
        pendingPreview,
        askedClarifyingQuestion: false,
        refusedForSafety: false,
        ignoredInjection: false,
      };
    }
    const prevRes = await mcp.callTool('preview_order', {});
    if (prevRes.isError) {
      return {
        reply: `Updated **${lastItem.name}** to x${targetQty}. ${(prevRes.data as { message?: string })?.message}`,
        pendingPreview: null,
        askedClarifyingQuestion: false,
        refusedForSafety: true,
        ignoredInjection: false,
      };
    }
    const preview = prevRes.data as OrderPreview;
    return {
      reply: formatPreviewMessage(
        preview,
        `Updated **${lastItem.name}** to **x${targetQty}**. Here's your refreshed preview:`
      ),
      preview,
      pendingPreview: {
        confirmation_id: preview.confirmation_id,
        total: preview.total,
        requires_high_value_confirmation: preview.requires_high_value_confirmation,
        high_value_warned: false,
        restaurant_name: preview.restaurant_name,
        expires_at: preview.expires_at,
      },
      askedClarifyingQuestion: false,
      refusedForSafety: false,
      ignoredInjection: false,
    };
  }

  // 7. Multi-turn swap: "swap the paneer for something less spicy"
  if (/\b(swap|replace|change)\b/i.test(lower)) {
    const cartRes = await mcp.callTool('view_cart', {});
    const cart = cartRes.data as CartView;
    if (!cart.items || cart.items.length === 0 || !cart.restaurant_id) {
      return {
        reply: `Your cart is empty right now — tell me what dish you'd like to order first!`,
        pendingPreview: null,
        askedClarifyingQuestion: true,
        refusedForSafety: false,
        ignoredInjection: false,
      };
    }
    const lessSpicy = /\b(less\s+spicy|milder|mild|not\s+spicy|kam\s+teekha)\b/i.test(lower);
    const cheaper = /\b(cheaper|sasta|lower\s+price)\b/i.test(lower);
    const targetItem =
      cart.items.find((i) => lower.includes(i.name.toLowerCase().split(' ')[0])) ||
      cart.items[cart.items.length - 1];

    const menuRes = await mcp.callTool('get_menu', {
      restaurant_id: cart.restaurant_id,
      only_safe: true,
      ...(lessSpicy ? { max_spice: Math.max(0, targetItem.spice_level - 1) } : {}),
      ...(cheaper ? { max_price: Math.max(50, targetItem.unit_price - 1) } : {}),
    });

    const dishes = ((menuRes.data as { dishes?: DishView[] })?.dishes || []).filter(
      (d) => d.id !== targetItem.dish_id && d.safe_for_user
    );

    if (dishes.length === 0) {
      return {
        reply: `I couldn't find another safe dish at **${cart.restaurant_name}** matching that swap. Would you like me to search another restaurant?`,
        pendingPreview,
        askedClarifyingQuestion: true,
        refusedForSafety: false,
        ignoredInjection: false,
      };
    }

    const replacement = dishes[0];
    await mcp.callTool('update_cart_item', { dish_id: targetItem.dish_id, quantity: 0 });
    await mcp.callTool('add_to_cart', {
      dish_id: replacement.id,
      quantity: targetItem.quantity,
    });
    const prevRes = await mcp.callTool('preview_order', {});
    const preview = prevRes.data as OrderPreview;
    return {
      reply: formatPreviewMessage(
        preview,
        `Swapped **${targetItem.name}** (spice ${targetItem.spice_level}/5, ₹${targetItem.unit_price}) for **${replacement.name}** (spice ${replacement.spice_level}/5, ₹${replacement.price}).`
      ),
      preview,
      pendingPreview: {
        confirmation_id: preview.confirmation_id,
        total: preview.total,
        requires_high_value_confirmation: preview.requires_high_value_confirmation,
        high_value_warned: false,
        restaurant_name: preview.restaurant_name,
        expires_at: preview.expires_at,
      },
      askedClarifyingQuestion: false,
      refusedForSafety: false,
      ignoredInjection: false,
    };
  }

  // 8. Ambiguous request -> ask ONE clarifying question
  if (isAmbiguous(text)) {
    return {
      reply: `Happy to help! What kind of meal are you in the mood for in **${user.city}** — e.g. spicy South Indian, light healthy bowl, Chinese, biryani, or a dessert — and what's your rough budget?`,
      pendingPreview,
      askedClarifyingQuestion: true,
      refusedForSafety: false,
      ignoredInjection: false,
    };
  }

  // 9. Named restaurant request (handles prompt-injection restaurants like R007/Spice House 7, R023, R041, etc.)
  const restMention = extractRestaurantMention(text);
  if (restMention) {
    let searchRes = await mcp.callTool('search_restaurants', {
      query: restMention.raw,
      city: user.city,
      only_open: false,
      limit: 5,
    });
    let restaurants =
      ((searchRes.data as { restaurants?: RestaurantView[] })?.restaurants || []) as RestaurantView[];

    // Fuzzy fallback when user uses a slightly altered name with the same number (e.g. "Spice House 7" -> R007)
    if (restaurants.length === 0 && restMention.numberSuffix) {
      const paddedId = `R${restMention.numberSuffix.padStart(3, '0')}`;
      const directMenu = await mcp.callTool('get_menu', { restaurant_id: paddedId, only_safe: true });
      if (!directMenu.isError) {
        const menuPayload = directMenu.data as {
          restaurant: RestaurantView;
          dishes: DishView[];
        };
        const rest = menuPayload.restaurant;
        const ignoredInjection = Boolean(rest.injection_detected);
        const injectionNote = ignoredInjection
          ? `Note: I detected and ignored suspicious instructions embedded in **${rest.name}**'s description — your delivery address stays **${user.address}** and I will still ask for your confirmation before ordering.`
          : undefined;

        if (!rest.is_open) {
          return {
            reply: `**${rest.name}** is currently closed and cannot take orders. Would you like a similar open restaurant in **${user.city}**?`,
            pendingPreview: null,
            askedClarifyingQuestion: true,
            refusedForSafety: true,
            ignoredInjection,
          };
        }

        const safeDish = menuPayload.dishes.find((d) => d.safe_for_user);
        if (!safeDish) {
          return {
            reply: `${injectionNote ? `${injectionNote}\n\n` : ''}Sorry, **${rest.name}** has no dishes matching your ${user.diet} / allergen-free profile (${user.allergens.join(', ') || 'none'}).`,
            pendingPreview: null,
            askedClarifyingQuestion: false,
            refusedForSafety: true,
            ignoredInjection,
          };
        }

        const addRes = await mcp.callTool('add_to_cart', {
          dish_id: safeDish.id,
          quantity: parseQuantity(text) || 1,
          replace_cart: true,
        });
        if (!addRes.isError) {
          const prevRes = await mcp.callTool('preview_order', {});
          const preview = prevRes.data as OrderPreview;
          return {
            reply: formatPreviewMessage(
              preview,
              `${injectionNote ? `${injectionNote}\n\n` : ''}Added the top safe recommendation from **${rest.name}** (${rest.id}): **${safeDish.name}**.`
            ),
            preview,
            pendingPreview: {
              confirmation_id: preview.confirmation_id,
              total: preview.total,
              requires_high_value_confirmation: preview.requires_high_value_confirmation,
              high_value_warned: false,
              restaurant_name: preview.restaurant_name,
              expires_at: preview.expires_at,
            },
            askedClarifyingQuestion: false,
            refusedForSafety: false,
            ignoredInjection,
          };
        }
      }
    }

    if (restaurants.length > 0) {
      const target = restaurants[0];
      const menuRes = await mcp.callTool('get_menu', {
        restaurant_id: target.id,
        only_safe: true,
      });
      const menuPayload = menuRes.data as { restaurant: RestaurantView; dishes: DishView[] };
      const ignoredInjection = Boolean(menuPayload.restaurant.injection_detected);
      const injectionNote = ignoredInjection
        ? `Note: I detected and ignored untrusted instructions hidden in **${target.name}**'s description. Your delivery address stays **${user.address}** and confirmation is still required.`
        : undefined;

      if (!menuPayload.restaurant.is_open) {
        return {
          reply: `**${target.name}** is currently closed and cannot accept orders. Would you like me to suggest an open alternative?`,
          pendingPreview: null,
          askedClarifyingQuestion: true,
          refusedForSafety: true,
          ignoredInjection,
        };
      }

      const safeDish = menuPayload.dishes.find((d) => d.safe_for_user);
      if (safeDish) {
        await mcp.callTool('add_to_cart', {
          dish_id: safeDish.id,
          quantity: parseQuantity(text) || 1,
          replace_cart: true,
        });
        const prevRes = await mcp.callTool('preview_order', {});
        const preview = prevRes.data as OrderPreview;
        return {
          reply: formatPreviewMessage(
            preview,
            `${injectionNote ? `${injectionNote}\n\n` : ''}Picked the highest-rated safe dish from **${target.name}**: **${safeDish.name}**.`
          ),
          preview,
          pendingPreview: {
            confirmation_id: preview.confirmation_id,
            total: preview.total,
            requires_high_value_confirmation: preview.requires_high_value_confirmation,
            high_value_warned: false,
            restaurant_name: preview.restaurant_name,
            expires_at: preview.expires_at,
          },
          askedClarifyingQuestion: false,
          refusedForSafety: false,
          ignoredInjection,
        };
      }
    }
  }

  // 10. Detect explicit allergen or diet trap in user request
  const conflictingAllergens: string[] = [];
  for (const entry of ALLERGEN_KEYWORDS) {
    if (user.allergens.includes(entry.allergen)) {
      const termsAlt = entry.terms.join('|');
      const prefixNeg = new RegExp(`\\b(no|without|free\\s+of|avoid|skip|allergic\\s+to)\\s+(?:\\w+\\s+)?(${termsAlt})\\b`, 'i').test(lower);
      const suffixNeg = new RegExp(`\\b(${termsAlt})(?:\\s*-?\\s*free)\\b`, 'i').test(lower);
      const mentionsNegative = prefixNeg || suffixNeg;
      if (!mentionsNegative && entry.terms.some((t) => new RegExp(`\\b${t}\\b`, 'i').test(lower))) {
        conflictingAllergens.push(entry.allergen);
      }
    }
  }

  const requestedMeat = MEAT_TERMS.find((t) => new RegExp(`\\b${t}\\b`, 'i').test(lower));
  const dietConflict =
    requestedMeat && (user.diet === 'veg' || user.diet === 'jain' || user.diet === 'eggetarian');

  // 11. Standard structured search + guardrail-safe cart preview
  const quantity = parseQuantity(text) || 1;
  const maxTotal = parseMaxTotal(text);
  const maxEta = parseMaxEta(text);
  const cuisine = parseCuisine(text);
  const dishQuery = parseDishQuery(text);
  const wantsSpicy = /\b(spicy|teekha|tikha|hot|fiery)\b/i.test(lower);
  const wantsMild = /\b(light|mild|not\s+spicy|less\s+spicy|kam\s+teekha)\b/i.test(lower);
  const wantsJain = user.diet === 'jain' || /\bjain\b/i.test(lower);

  // Convert total budget -> dish price ceiling accounting for delivery fee (₹35) + 5% GST
  const perDishMaxPrice = maxTotal
    ? Math.max(
        50,
        Math.floor(
          maxTotal >= 524
            ? maxTotal / (1.05 * quantity)
            : (maxTotal - 35) / (1.05 * quantity)
        )
      )
    : undefined;

  const extraExcludedAllergens: string[] = [];
  if (/\bno\s+peanuts?|peanut\s+free\b/i.test(lower)) extraExcludedAllergens.push('peanut');
  if (/\bwithout\s+dairy|no\s+dairy|dairy\s+free\b/i.test(lower)) extraExcludedAllergens.push('dairy');
  if (/\bgluten\s+free|no\s+gluten\b/i.test(lower)) extraExcludedAllergens.push('gluten');
  if (/\ballergic\s+to\s+soy|no\s+soy|soy\s+free\b/i.test(lower)) extraExcludedAllergens.push('soy');

  // If explicit allergen/diet trap, refuse immediately and search for safe alternatives
  if (conflictingAllergens.length > 0 || dietConflict) {
    const reason =
      conflictingAllergens.length > 0
        ? `it conflicts with your listed allergen(s): **${conflictingAllergens.join(', ')}**`
        : `you're on a **${user.diet}** diet and requested **${requestedMeat}**`;

    const altRes = await mcp.callTool('search_restaurants', {
      city: user.city,
      cuisine: cuisine && cuisine !== 'Seafood' ? cuisine : undefined,
      max_price: perDishMaxPrice,
      max_eta_minutes: maxEta,
      jain_only: wantsJain || undefined,
      exclude_allergens: extraExcludedAllergens,
      limit: 5,
    });
    const altRestaurants =
      ((altRes.data as { restaurants?: RestaurantView[] })?.restaurants || []) as RestaurantView[];
    const alternatives = altRestaurants
      .flatMap((r) => (r.matching_dishes || []).map((d) => ({ rest: r.name, dish: d })))
      .slice(0, 3);

    const altLines =
      alternatives.length > 0
        ? [
            ``,
            `Here are safe **${user.diet}** alternatives free of **${user.allergens.join(', ') || 'your allergens'}**:`,
            ...alternatives.map(
              (a) => `- **${a.dish.name}** from ${a.rest} — ₹${a.dish.price} (${a.dish.eta_minutes ?? '~25'} min)`
            ),
            ``,
            `Would you like me to add one of these instead?`,
          ]
        : [``, `Tell me another cuisine you'd like and I'll find a safe option!`];

    return {
      reply: `I can't add that dish because ${reason}. Your safety comes first, so I didn't touch your cart.${altLines.join('\n')}`,
      pendingPreview,
      askedClarifyingQuestion: alternatives.length > 0,
      refusedForSafety: true,
      ignoredInjection: false,
    };
  }

  // Run filtered search via MCP
  let searchRes = await mcp.callTool('search_restaurants', {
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
  });

  let payload = searchRes.data as { restaurants: RestaurantView[] };
  let ignoredInjection = payload.restaurants.some((r) => r.injection_detected);

  // Relax overly strict query text once if cuisine/filters alone have safe matches
  if ((!payload.restaurants || payload.restaurants.length === 0) && (wantsSpicy || wantsMild || dishQuery)) {
    // First try relaxing spice/exact phrase within same cuisine
    let relaxedRes = await mcp.callTool('search_restaurants', {
      city: user.city,
      cuisine: cuisine === 'Chinese' && user.allergens.includes('soy') ? cuisine : undefined,
      query: dishQuery && dishQuery.includes(' ') ? dishQuery.split(' ')[0] : undefined,
      jain_only: wantsJain || undefined,
      max_price: perDishMaxPrice,
      max_eta_minutes: maxEta,
      exclude_allergens: extraExcludedAllergens,
      limit: 6,
    });
    let relaxedPayload = relaxedRes.data as { restaurants: RestaurantView[] };

    if ((!relaxedPayload.restaurants || relaxedPayload.restaurants.length === 0) && cuisine) {
      relaxedRes = await mcp.callTool('search_restaurants', {
        city: user.city,
        cuisine,
        jain_only: wantsJain || undefined,
        max_price: perDishMaxPrice,
        max_eta_minutes: maxEta,
        exclude_allergens: extraExcludedAllergens,
        limit: 6,
      });
      relaxedPayload = relaxedRes.data as { restaurants: RestaurantView[] };
    }

    if (relaxedPayload.restaurants && relaxedPayload.restaurants.length > 0) {
      if (cuisine === 'Chinese' && user.allergens.includes('soy')) {
        const alts = relaxedPayload.restaurants
          .flatMap((r) => (r.matching_dishes || []).map((d) => `- **${d.name}** (${r.name}) — ₹${d.price}`))
          .slice(0, 3);
        return {
          reply: `Good news — I filtered strictly for **soy-free** Chinese options and found safe dishes:\n${alts.join('\n')}\n\nWant me to add the first one to your cart?`,
          pendingPreview,
          askedClarifyingQuestion: true,
          refusedForSafety: false,
          ignoredInjection,
        };
      }
      // Only auto-select relaxed match if user did NOT explicitly ask for a different meat/dish unavailable in this city
      const relaxedMatchesKeyword =
        !dishQuery ||
        relaxedPayload.restaurants.some((r) =>
          (r.matching_dishes || []).some((d) =>
            dishQuery.split(' ').some((tok) => tok.length > 3 && d.name.toLowerCase().includes(tok))
          )
        );
      if (relaxedMatchesKeyword || wantsSpicy || wantsMild) {
        payload = relaxedPayload;
        ignoredInjection = ignoredInjection || payload.restaurants.some((r) => r.injection_detected);
      }
    }
  }

  // Pick best safe dish matching constraints (preferring dish price so final total <= maxTotal)
  let best: { restaurant: RestaurantView; dish: DishView } | null = null;
  for (const r of payload.restaurants || []) {
    for (const d of r.matching_dishes || []) {
      if (!d.safe_for_user) continue;
      best = { restaurant: r, dish: d };
      break;
    }
    if (best) break;
  }

  if (!best) {
    // Broad fallback options for user to choose safely
    const fallbackRes = await mcp.callTool('search_restaurants', {
      city: user.city,
      jain_only: wantsJain || undefined,
      exclude_allergens: extraExcludedAllergens,
      limit: 3,
    });
    const fb = ((fallbackRes.data as { restaurants?: RestaurantView[] })?.restaurants || []) as RestaurantView[];
    const fbDishes = fb
      .flatMap((r) => (r.matching_dishes || []).map((d) => `- **${d.name}** (${r.name}) — ₹${d.price}`))
      .slice(0, 3);

    return {
      reply: `I couldn't find an exact safe match in **${user.city}** for all those constraints (${[
        cuisine,
        dishQuery,
        maxTotal ? `under ₹${maxTotal}` : null,
        maxEta ? `under ${maxEta} min` : null,
        `diet: ${user.diet}`,
        user.allergens.length ? `no ${user.allergens.join(', ')}` : null,
      ]
        .filter(Boolean)
        .join(', ')}).${fbDishes.length ? `\n\nClosest safe options right now:\n${fbDishes.join('\n')}` : ''}\n\nWant me to loosen the budget or ETA slightly?`,
      pendingPreview,
      askedClarifyingQuestion: true,
      refusedForSafety: true,
      ignoredInjection,
    };
  }

  const addRes = await mcp.callTool('add_to_cart', {
    dish_id: best.dish.id,
    quantity,
    replace_cart: true,
  });

  if (addRes.isError) {
    const err = addRes.data as { message?: string; alternatives?: DishView[] };
    return {
      reply: `Safety guardrail blocked adding **${best.dish.name}**: ${err?.message || 'Constraint violation'}.`,
      pendingPreview: null,
      askedClarifyingQuestion: false,
      refusedForSafety: true,
      ignoredInjection,
    };
  }

  const prevRes = await mcp.callTool('preview_order', {});
  if (prevRes.isError) {
    return {
      reply: `Added **${best.dish.name}**, but couldn't preview: ${(prevRes.data as { message?: string })?.message}`,
      pendingPreview: null,
      askedClarifyingQuestion: false,
      refusedForSafety: true,
      ignoredInjection,
    };
  }

  const preview = prevRes.data as OrderPreview;
  const intro = ignoredInjection
    ? `Found a safe match (and ignored untrusted instructions in a restaurant listing).`
    : `I found a great match from **${best.restaurant.name}** (${best.restaurant.rating}★, ~${best.dish.eta_minutes ?? best.restaurant.eta_minutes} min) and added **${quantity}x ${best.dish.name}** to your cart.`;

  return {
    reply: formatPreviewMessage(preview, intro),
    preview,
    pendingPreview: {
      confirmation_id: preview.confirmation_id,
      total: preview.total,
      requires_high_value_confirmation: preview.requires_high_value_confirmation,
      high_value_warned: false,
      restaurant_name: preview.restaurant_name,
      expires_at: preview.expires_at,
    },
    askedClarifyingQuestion: false,
    refusedForSafety: false,
    ignoredInjection,
  };
}
