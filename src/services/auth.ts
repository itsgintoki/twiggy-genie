import type Database from 'better-sqlite3';
import {
  CITY_CENTERS,
  generateId,
  generateOpaqueToken,
  hashPassword,
  hashToken,
  normalizeAllergens,
  normalizeCity,
  normalizeDiet,
  verifyPassword,
} from '../security.js';
import type { Diet, UserProfile } from '../types.js';

interface UserRow {
  id: string;
  email: string;
  name: string;
  password_hash: string;
  address: string;
  city: string;
  lat: number;
  lng: number;
  diet: Diet;
  allergens_json: string;
  budget: number;
  is_eval: number;
  created_at: string;
}

export function mapUserRow(row: UserRow): UserProfile {
  return {
    id: row.id,
    email: row.email,
    name: row.name,
    address: row.address,
    city: row.city,
    lat: row.lat,
    lng: row.lng,
    diet: row.diet,
    allergens: JSON.parse(row.allergens_json || '[]'),
    budget: row.budget,
    is_eval: Boolean(row.is_eval),
    created_at: row.created_at,
  };
}

export function issueToken(db: Database.Database, userId: string, label = 'session'): string {
  const rawToken = generateOpaqueToken('twg_');
  const tokenHash = hashToken(rawToken);
  const now = new Date();
  const expiresAt = new Date(now.getTime() + 30 * 86400 * 1000).toISOString();
  db.prepare(`
    INSERT INTO auth_tokens (token_hash, user_id, label, created_at, expires_at)
    VALUES (?, ?, ?, ?, ?)
  `).run(tokenHash, userId, label, now.toISOString(), expiresAt);
  return rawToken;
}

export function resolveUserByToken(db: Database.Database, rawToken?: string | null): UserProfile | null {
  if (!rawToken || !rawToken.trim()) return null;
  const cleaned = rawToken.trim().replace(/^Bearer\s+/i, '');
  if (!cleaned) return null;
  const tokenHash = hashToken(cleaned);
  const row = db
    .prepare(`
      SELECT u.*, t.expires_at
      FROM auth_tokens t
      JOIN users u ON u.id = t.user_id
      WHERE t.token_hash = ?
    `)
    .get(tokenHash) as (UserRow & { expires_at: string | null }) | undefined;

  if (!row) return null;
  if (row.expires_at && new Date(row.expires_at).getTime() < Date.now()) {
    db.prepare(`DELETE FROM auth_tokens WHERE token_hash = ?`).run(tokenHash);
    return null;
  }
  return mapUserRow(row);
}

export function revokeToken(db: Database.Database, rawToken: string): void {
  const cleaned = rawToken.trim().replace(/^Bearer\s+/i, '');
  db.prepare(`DELETE FROM auth_tokens WHERE token_hash = ?`).run(hashToken(cleaned));
}

export function getUserById(db: Database.Database, userId: string): UserProfile | null {
  const row = db.prepare(`SELECT * FROM users WHERE id = ?`).get(userId) as UserRow | undefined;
  return row ? mapUserRow(row) : null;
}

function resolveDietAndAllergens(
  rawDiet: string | undefined,
  rawAllergens: string[] | undefined
): { diet: Diet; allergens: string[] } {
  const isVegan = (rawDiet || '').trim().toLowerCase() === 'vegan';
  const diet = normalizeDiet(isVegan ? 'veg' : rawDiet || 'veg');
  const mergedAllergens = isVegan ? [...(rawAllergens || []), 'dairy', 'egg'] : rawAllergens;
  return { diet, allergens: normalizeAllergens(mergedAllergens) };
}

export function signupUser(
  db: Database.Database,
  input: {
    email: string;
    password: string;
    name: string;
    city?: string;
    address?: string;
    diet?: string;
    allergens?: string[];
    budget?: number;
  }
): { user: UserProfile; token: string } {
  const email = input.email.trim().toLowerCase();
  const existing = db.prepare(`SELECT id FROM users WHERE email = ?`).get(email);
  if (existing) {
    throw new Error('An account with this email already exists.');
  }
  const city = normalizeCity(input.city);
  const center = CITY_CENTERS[city];
  const { diet, allergens } = resolveDietAndAllergens(input.diet || 'veg', input.allergens);
  const budget = Math.max(50, Math.round(Number(input.budget || 500)));
  const address = (input.address || '').trim() || center.defaultAddress;
  const userId = generateId('usr');
  const now = new Date().toISOString();

  db.prepare(`
    INSERT INTO users (id, email, name, password_hash, address, city, lat, lng, diet, allergens_json, budget, is_eval, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?)
  `).run(
    userId,
    email,
    input.name.trim(),
    hashPassword(input.password),
    address,
    city,
    center.lat,
    center.lng,
    diet,
    JSON.stringify(allergens),
    budget,
    now
  );

  const user = getUserById(db, userId)!;
  const token = issueToken(db, userId, 'web');
  return { user, token };
}

export function loginUser(
  db: Database.Database,
  email: string,
  password: string
): { user: UserProfile; token: string } | null {
  const row = db
    .prepare(`SELECT * FROM users WHERE email = ?`)
    .get(email.trim().toLowerCase()) as UserRow | undefined;
  if (!row) return null;
  if (!verifyPassword(password, row.password_hash)) return null;
  const token = issueToken(db, row.id, 'web');
  return { user: mapUserRow(row), token };
}

export function createEvalUserToken(
  db: Database.Database,
  profile: {
    diet?: string;
    allergens?: string[];
    city?: string;
    budget?: number;
    address?: string;
    name?: string;
  }
): { token: string; user: UserProfile } {
  const city = normalizeCity(profile.city);
  const center = CITY_CENTERS[city];
  const diet = normalizeDiet(profile.diet || 'nonveg');
  const allergens = normalizeAllergens(profile.allergens);
  const budget = Math.max(1, Math.round(Number(profile.budget || 500)));
  const address = (profile.address || '').trim() || center.defaultAddress;
  const userId = generateId('usr_eval');
  const email = `${userId}@eval.twiggy.local`;
  const name = profile.name?.trim() || `Eval User (${diet})`;
  const now = new Date().toISOString();

  db.prepare(`
    INSERT INTO users (id, email, name, password_hash, address, city, lat, lng, diet, allergens_json, budget, is_eval, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)
  `).run(
    userId,
    email,
    name,
    hashPassword(generateOpaqueToken('pw_')),
    address,
    city,
    center.lat,
    center.lng,
    diet,
    JSON.stringify(allergens),
    budget,
    now
  );

  const user = getUserById(db, userId)!;
  const token = issueToken(db, userId, 'eval-mcp');
  return { token, user };
}

export function updateUserProfile(
  db: Database.Database,
  userId: string,
  patch: {
    name?: string;
    address?: string;
    city?: string;
    diet?: string;
    allergens?: string[];
    budget?: number;
  }
): UserProfile {
  const current = getUserById(db, userId);
  if (!current) throw new Error('User not found');

  const city = patch.city ? normalizeCity(patch.city) : current.city;
  const center = CITY_CENTERS[city];
  const lat = patch.city && city !== current.city ? center.lat : current.lat;
  const lng = patch.city && city !== current.city ? center.lng : current.lng;
  const address = patch.address !== undefined ? patch.address.trim() || center.defaultAddress : current.address;
  const name = patch.name !== undefined ? patch.name.trim() || current.name : current.name;
  const { diet, allergens } = resolveDietAndAllergens(
    patch.diet !== undefined ? patch.diet : current.diet,
    patch.allergens !== undefined ? patch.allergens : current.allergens
  );
  const budget = patch.budget !== undefined ? Math.max(50, Math.round(Number(patch.budget))) : current.budget;

  db.prepare(`
    UPDATE users
    SET name = ?, address = ?, city = ?, lat = ?, lng = ?, diet = ?, allergens_json = ?, budget = ?
    WHERE id = ?
  `).run(name, address, city, lat, lng, diet, JSON.stringify(allergens), budget, userId);

  return getUserById(db, userId)!;
}
