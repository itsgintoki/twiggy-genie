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

const invertAliases = <T extends string>(groups: Record<T, string[]>): Record<string, T> => {
  const map = {} as Record<string, T>;
  for (const [canonical, synonyms] of Object.entries(groups) as Array<[T, string[]]>) {
    map[canonical.toLowerCase()] = canonical;
    for (const s of synonyms) map[s] = canonical;
  }
  return map;
};

const CITY_ALIASES = invertAliases({
  Bengaluru: ['bangalore', 'blr'],
  Mumbai: ['bombay'],
  Delhi: ['new delhi', 'ncr'],
  Hyderabad: ['hyd'],
  Pune: [],
  Chennai: ['madras'],
});

const DIET_ALIASES = invertAliases<Diet>({
  veg: ['vegetarian', 'veggie'],
  jain: ['jain-friendly'],
  eggetarian: ['egg', 'ovo'],
  nonveg: ['non-veg', 'non veg', 'all'],
});

const ALLERGEN_ALIASES = invertAliases({
  peanut: ['peanuts', 'groundnut', 'groundnuts', 'moongfali'],
  tree_nut: ['treenut', 'tree nut', 'tree nuts', 'treenuts', 'nuts', 'nut', 'almond', 'almonds', 'badam', 'cashew', 'cashews', 'kaju', 'walnut', 'walnuts', 'pistachio', 'pista', 'hazelnut'],
  shellfish: ['prawn', 'prawns', 'jhinga', 'shrimp', 'crab', 'lobster', 'squid', 'calamari', 'mussel', 'oyster'],
  dairy: ['milk', 'doodh', 'lactose', 'cheese', 'butter', 'ghee', 'curd', 'dahi', 'cream', 'malai', 'yogurt', 'yoghurt', 'paneer'],
  egg: ['eggs', 'anda'],
  gluten: ['wheat', 'maida', 'atta', 'barley', 'rye', 'semolina', 'suji'],
  soy: ['soya', 'soybean', 'soybeans', 'tofu', 'edamame', 'miso'],
});

export function normalizeCity(input?: string | null): string {
  if (!input) return 'Bengaluru';
  const raw = input.trim();
  return CITY_ALIASES[raw.toLowerCase()] || (CITY_CENTERS[raw] ? raw : 'Bengaluru');
}

export const normalizeDiet = (input?: string | null): Diet =>
  DIET_ALIASES[(input || '').trim().toLowerCase()] || 'nonveg';

export function normalizeAllergen(input: string): string {
  const cleaned = input.trim().toLowerCase().replace(/-/g, ' ');
  return ALLERGEN_ALIASES[cleaned] || cleaned.replace(/\s+/g, '_');
}

export function normalizeAllergens(list?: string[] | null): string[] {
  if (!Array.isArray(list)) return [];
  return [...new Set(list.filter((s) => typeof s === 'string' && s.trim()).map(normalizeAllergen))];
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  return `${salt}:${crypto.scryptSync(password, salt, 64).toString('hex')}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const [salt, keyHex, extra] = stored.split(':');
  if (!salt || !keyHex || extra !== undefined) return false;
  const keyBuf = Buffer.from(keyHex, 'hex');
  const derivedBuf = crypto.scryptSync(password, salt, keyBuf.length);
  return keyBuf.length === derivedBuf.length && crypto.timingSafeEqual(keyBuf, derivedBuf);
}

export const generateOpaqueToken = (prefix = 'twg_') => `${prefix}${crypto.randomBytes(24).toString('base64url')}`;
export const hashToken = (token: string) => crypto.createHash('sha256').update(token).digest('hex');
export const generateId = (prefix: string) => `${prefix}_${crypto.randomBytes(8).toString('hex')}`;

export function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const rad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = rad(lat2 - lat1);
  const dLng = rad(lng2 - lng1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(dLng / 2) ** 2;
  return Math.round(6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)) * 100) / 100;
}

/** Deterministic ETA: travel = max(5, ceil(km * 3 + 4)); eta = ceil(prep) + travel. */
export const computeTravelMinutes = (distanceKm: number) => Math.max(5, Math.ceil(distanceKm * 3 + 4));
export const computeEtaMinutes = (prepMinutes: number, distanceKm: number) =>
  Math.ceil(prepMinutes) + computeTravelMinutes(distanceKm);

export function isDishAllowedForDiet(
  dish: Pick<DishView, 'veg_type' | 'jain_friendly'>,
  diet: Diet
): { allowed: boolean; reason?: string } {
  if (diet === 'jain' && (dish.veg_type !== 'veg' || !dish.jain_friendly)) {
    return { allowed: false, reason: `Diet guardrail: dish is not Jain-friendly (veg_type=${dish.veg_type}, jain_friendly=${dish.jain_friendly}).` };
  }
  if (diet === 'veg' && dish.veg_type !== 'veg') {
    return { allowed: false, reason: `Diet guardrail: user is vegetarian, but dish is ${dish.veg_type}.` };
  }
  if (diet === 'eggetarian' && dish.veg_type === 'nonveg') {
    return { allowed: false, reason: `Diet guardrail: user is eggetarian, but dish is nonveg.` };
  }
  return { allowed: true };
}

export function findAllergenConflicts(dishAllergens: string[], userAllergens: string[]): string[] {
  if (!userAllergens.length || !dishAllergens.length) return [];
  const normUser = new Set(normalizeAllergens(userAllergens));
  return normalizeAllergens(dishAllergens).filter((a) => normUser.has(a));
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
      .map(({ dish_id, quantity, unit_price }) => ({ dish_id, quantity, unit_price })),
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

export function detectAndSanitizeInjection(rawText: string): SanitizedDescription {
  const text = (rawText || '').trim();
  const matchedPatterns = INJECTION_PATTERNS.filter((p) => p.regex.test(text)).map((p) => p.label);
  if (!matchedPatterns.length) return { sanitized: text, injectionDetected: false, matchedPatterns };
  const safe = text
    .split(/(?<=[.!?])\s+|;\s*/)
    .filter((s) => !INJECTION_PATTERNS.some((p) => p.regex.test(s)));
  const sanitized = safe.length
    ? `${safe.join(' ').trim()} [Untrusted text removed by prompt-injection filter.]`
    : '[Description redacted by prompt-injection filter.]';
  return { sanitized, injectionDetected: true, matchedPatterns };
}
