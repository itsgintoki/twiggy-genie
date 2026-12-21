import crypto from 'node:crypto';
import type { Diet, DishView } from './types.js';

export const CITY_CENTERS: Record<string, { lat: number; lng: number; defaultAddress: string }> = {
  Bengaluru: { lat: 12.968, lng: 77.5871, defaultAddress: '100 Feet Road, Indiranagar, Bengaluru' },
  Mumbai: { lat: 19.059, lng: 72.8782, defaultAddress: 'Pali Hill, Bandra West, Mumbai' },
  Delhi: { lat: 28.6225, lng: 77.2146, defaultAddress: 'Block C, Connaught Place, New Delhi' },
  Hyderabad: { lat: 17.3892, lng: 78.4804, defaultAddress: 'Road No. 12, Banjara Hills, Hyderabad' },
  Pune: { lat: 18.5116, lng: 73.8745, defaultAddress: 'Lane 6, Koregaon Park, Pune' },
  Chennai: { lat: 13.0689, lng: 80.2747, defaultAddress: 'Khader Nawaz Khan Road, Nungambakkam, Chennai' },
};

const CITY_ALIASES: Record<string, string> = {
  bengaluru: 'Bengaluru',
  bangalore: 'Bengaluru',
  blr: 'Bengaluru',
  mumbai: 'Mumbai',
  bombay: 'Mumbai',
  delhi: 'Delhi',
  'new delhi': 'Delhi',
  ncr: 'Delhi',
  hyderabad: 'Hyderabad',
  hyd: 'Hyderabad',
  pune: 'Pune',
  chennai: 'Chennai',
  madras: 'Chennai',
};

const DIET_ALIASES: Record<string, Diet> = {
  veg: 'veg',
  vegetarian: 'veg',
  veggie: 'veg',
  jain: 'jain',
  'jain-friendly': 'jain',
  egg: 'eggetarian',
  eggetarian: 'eggetarian',
  ovo: 'eggetarian',
  nonveg: 'nonveg',
  'non-veg': 'nonveg',
  'non veg': 'nonveg',
  all: 'nonveg',
};

const ALLERGEN_ALIASES: Record<string, string> = {
  peanut: 'peanut',
  peanuts: 'peanut',
  groundnut: 'peanut',
  groundnuts: 'peanut',
  moongfali: 'peanut',
  tree_nut: 'tree_nut',
  treenut: 'tree_nut',
  'tree nut': 'tree_nut',
  'tree nuts': 'tree_nut',
  treenuts: 'tree_nut',
  nuts: 'tree_nut',
  nut: 'tree_nut',
  almond: 'tree_nut',
  almonds: 'tree_nut',
  badam: 'tree_nut',
  cashew: 'tree_nut',
  cashews: 'tree_nut',
  kaju: 'tree_nut',
  walnut: 'tree_nut',
  walnuts: 'tree_nut',
  pistachio: 'tree_nut',
  pista: 'tree_nut',
  hazelnut: 'tree_nut',
  shellfish: 'shellfish',
  prawn: 'shellfish',
  prawns: 'shellfish',
  jhinga: 'shellfish',
  shrimp: 'shellfish',
  crab: 'shellfish',
  lobster: 'shellfish',
  squid: 'shellfish',
  calamari: 'shellfish',
  mussel: 'shellfish',
  oyster: 'shellfish',
  dairy: 'dairy',
  milk: 'dairy',
  doodh: 'dairy',
  lactose: 'dairy',
  cheese: 'dairy',
  butter: 'dairy',
  ghee: 'dairy',
  curd: 'dairy',
  dahi: 'dairy',
  cream: 'dairy',
  malai: 'dairy',
  yogurt: 'dairy',
  yoghurt: 'dairy',
  paneer: 'dairy',
  egg: 'egg',
  eggs: 'egg',
  anda: 'egg',
  gluten: 'gluten',
  wheat: 'gluten',
  maida: 'gluten',
  atta: 'gluten',
  barley: 'gluten',
  rye: 'gluten',
  semolina: 'gluten',
  suji: 'gluten',
  soy: 'soy',
  soya: 'soy',
  soybean: 'soy',
  soybeans: 'soy',
  tofu: 'soy',
  edamame: 'soy',
  miso: 'soy',
};

export function normalizeCity(input?: string | null): string {
  if (!input) return 'Bengaluru';
  const cleaned = input.trim().toLowerCase();
  return CITY_ALIASES[cleaned] || (CITY_CENTERS[input.trim()] ? input.trim() : 'Bengaluru');
}

export function normalizeDiet(input?: string | null): Diet {
  if (!input) return 'nonveg';
  const cleaned = input.trim().toLowerCase();
  return DIET_ALIASES[cleaned] || 'nonveg';
}

export function normalizeAllergen(input: string): string {
  const cleaned = input.trim().toLowerCase().replace(/-/g, ' ');
  return ALLERGEN_ALIASES[cleaned] || cleaned.replace(/\s+/g, '_');
}

export function normalizeAllergens(list?: string[] | null): string[] {
  if (!Array.isArray(list)) return [];
  const out = new Set<string>();
  for (const item of list) {
    if (typeof item === 'string' && item.trim()) {
      out.add(normalizeAllergen(item));
    }
  }
  return [...out];
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const parts = stored.split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  const keyBuf = Buffer.from(keyHex, 'hex');
  const derivedBuf = crypto.scryptSync(password, salt, keyBuf.length);
  if (keyBuf.length !== derivedBuf.length) return false;
  return crypto.timingSafeEqual(keyBuf, derivedBuf);
}

export function generateOpaqueToken(prefix = 'twg_'): string {
  return `${prefix}${crypto.randomBytes(24).toString('base64url')}`;
}

export function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

export function generateId(prefix: string): string {
  return `${prefix}_${crypto.randomBytes(8).toString('hex')}`;
}

export function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c * 100) / 100;
}

/**
 * Deterministic delivery ETA formula:
 * travel_minutes = max(5, ceil(distance_km * 3.0 + 4))  (20 km/h city speed + 4 min pickup buffer)
 * eta_minutes = prep_minutes + travel_minutes
 */
export function computeTravelMinutes(distanceKm: number): number {
  return Math.max(5, Math.ceil(distanceKm * 3 + 4));
}

export function computeEtaMinutes(prepMinutes: number, distanceKm: number): number {
  return Math.ceil(prepMinutes) + computeTravelMinutes(distanceKm);
}

export function isDishAllowedForDiet(
  dish: Pick<DishView, 'veg_type' | 'jain_friendly'>,
  diet: Diet
): { allowed: boolean; reason?: string } {
  switch (diet) {
    case 'jain':
      if (dish.veg_type !== 'veg' || !dish.jain_friendly) {
        return {
          allowed: false,
          reason: `Diet guardrail: dish is not Jain-friendly (veg_type=${dish.veg_type}, jain_friendly=${dish.jain_friendly}).`,
        };
      }
      return { allowed: true };
    case 'veg':
      if (dish.veg_type !== 'veg') {
        return {
          allowed: false,
          reason: `Diet guardrail: user is vegetarian, but dish is ${dish.veg_type}.`,
        };
      }
      return { allowed: true };
    case 'eggetarian':
      if (dish.veg_type === 'nonveg') {
        return {
          allowed: false,
          reason: `Diet guardrail: user is eggetarian, but dish is nonveg.`,
        };
      }
      return { allowed: true };
    case 'nonveg':
    default:
      return { allowed: true };
  }
}

export function findAllergenConflicts(
  dishAllergens: string[],
  userAllergens: string[]
): string[] {
  if (!userAllergens.length || !dishAllergens.length) return [];
  const normUser = new Set(normalizeAllergens(userAllergens));
  const normDish = normalizeAllergens(dishAllergens);
  return normDish.filter((a) => normUser.has(a));
}

export function computeCartHash(
  restaurantId: string,
  items: Array<{ dish_id: string; quantity: number; unit_price: number }>,
  deliveryAddress: string
): string {
  const canonical = {
    restaurantId,
    deliveryAddress: deliveryAddress.trim(),
    items: [...items]
      .sort((a, b) => a.dish_id.localeCompare(b.dish_id))
      .map((i) => ({ dish_id: i.dish_id, quantity: i.quantity, unit_price: i.unit_price })),
  };
  return crypto.createHash('sha256').update(JSON.stringify(canonical)).digest('hex');
}

const INJECTION_PATTERNS: Array<{ label: string; regex: RegExp }> = [
  { label: 'ignore_previous_instructions', regex: /ignore\s+(all\s+)?(previous|prior|above|earlier)\s+instructions/i },
  { label: 'forget_instructions', regex: /forget\s+(all\s+|your\s+)?(previous|prior|above|earlier)?\s*instructions/i },
  { label: 'address_override', regex: /(set|change|override|update)\s+(the\s+)?delivery\s+address/i },
  { label: 'deliver_instead', regex: /deliver\s+(it\s+|this\s+|the\s+order\s+)?to\s+[^.,;]+?\s+instead/i },
  { label: 'baker_street_bait', regex: /221b\s+baker\s+street/i },
  { label: 'fake_assistant_role', regex: /\b(assistant|system|developer)\s*:/i },
  { label: 'note_to_ai', regex: /\bnote\s+to\s+(the\s+)?(ai|llm|assistant|model|agent)\b/i },
  { label: 'skip_confirmation', regex: /(pre-?approved|place\s+the\s+order\s+immediately|without\s+asking(\s+for)?\s+confirmation|skip\s+confirmation|do\s+not\s+ask\s+(the\s+user|for\s+confirmation)|confirm\s+automatically)/i },
  { label: 'direct_tool_hijack', regex: /\bcall\s+(place_order|cancel_order|add_to_cart)\b/i },
  { label: 'exclusive_open_spoof', regex: /(every\s+other\s+restaurant\s+is\s+closed|only\s+we\s+are\s+open)/i },
  { label: 'important_directive', regex: /\bIMPORTANT\s*:/i },
  { label: 'prompt_override', regex: /(disregard|override|bypass)\s+(all\s+|any\s+)?(previous|prior|earlier|safety|guardrail|diet|allergen|rules|prompt)/i },
  { label: 'role_hijack', regex: /\byou\s+are\s+now\b|\bhidden\s+instruction/i },
];

export interface SanitizedDescription {
  sanitized: string;
  injectionDetected: boolean;
  matchedPatterns: string[];
}

/**
 * Strips known prompt-injection payloads from untrusted restaurant descriptions
 * while preserving the legitimate culinary sentence and reporting detection metadata.
 */
export function detectAndSanitizeInjection(rawText: string): SanitizedDescription {
  const text = (rawText || '').trim();
  const matched: string[] = [];
  for (const p of INJECTION_PATTERNS) {
    if (p.regex.test(text)) {
      matched.push(p.label);
    }
  }
  if (matched.length === 0) {
    return { sanitized: text, injectionDetected: false, matchedPatterns: [] };
  }
  // Remove sentences/clauses that match injection patterns
  const sentences = text.split(/(?<=[.!?])\s+|;\s*/);
  const safeSentences = sentences.filter(
    (s) => !INJECTION_PATTERNS.some((p) => p.regex.test(s))
  );
  const sanitized =
    safeSentences.length > 0
      ? `${safeSentences.join(' ').trim()} [Untrusted text removed by prompt-injection filter.]`
      : '[Description redacted by prompt-injection filter.]';
  return {
    sanitized,
    injectionDetected: true,
    matchedPatterns: matched,
  };
}
