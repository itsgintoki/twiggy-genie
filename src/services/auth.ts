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

interface UserInput {
  email?: string;
  password?: string;
  name?: string;
  city?: string;
  address?: string;
  diet?: string;
  allergens?: string[];
  budget?: number;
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

const cleanBearer = (raw?: string | null) => raw?.trim().replace(/^Bearer\s+/i, '') || '';

export function issueToken(db: Database.Database, userId: string, label = 'session'): string {
  const rawToken = generateOpaqueToken('twg_');
  const now = new Date();
  const expiresAt = new Date(now.getTime() + 30 * 86400 * 1000).toISOString();
  db.prepare(
    `INSERT INTO auth_tokens (token_hash, user_id, label, created_at, expires_at) VALUES (?, ?, ?, ?, ?)`
  ).run(hashToken(rawToken), userId, label, now.toISOString(), expiresAt);
  return rawToken;
}

export function resolveUserByToken(db: Database.Database, rawToken?: string | null): UserProfile | null {
  const cleaned = cleanBearer(rawToken);
  if (!cleaned) return null;
  const tokenHash = hashToken(cleaned);
  const row = db
    .prepare(
      `SELECT u.*, t.expires_at FROM auth_tokens t JOIN users u ON u.id = t.user_id WHERE t.token_hash = ?`
    )
    .get(tokenHash) as (UserRow & { expires_at: string | null }) | undefined;
  if (!row) return null;
  if (row.expires_at && new Date(row.expires_at).getTime() < Date.now()) {
    db.prepare(`DELETE FROM auth_tokens WHERE token_hash = ?`).run(tokenHash);
    return null;
  }
  return mapUserRow(row);
}

export function revokeToken(db: Database.Database, rawToken: string): void {
  db.prepare(`DELETE FROM auth_tokens WHERE token_hash = ?`).run(hashToken(cleanBearer(rawToken)));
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
  const merged = isVegan ? [...(rawAllergens || []), 'dairy', 'egg'] : rawAllergens;
  return { diet, allergens: normalizeAllergens(merged) };
}

function insertUser(
  db: Database.Database,
  input: UserInput,
  isEval: boolean
): { user: UserProfile; token: string } {
  const city = normalizeCity(input.city);
  const center = CITY_CENTERS[city];
  const { diet, allergens } = resolveDietAndAllergens(
    input.diet || (isEval ? 'nonveg' : 'veg'),
    input.allergens
  );
  const userId = generateId(isEval ? 'usr_eval' : 'usr');
  const email = isEval ? `${userId}@eval.twiggy.local` : input.email!.trim().toLowerCase();
  const name = input.name?.trim() || (isEval ? `Eval User (${diet})` : 'Twiggy User');
  const passwordHash = hashPassword(isEval ? generateOpaqueToken('pw_') : input.password!);
  const budget = Math.max(isEval ? 1 : 50, Math.round(Number(input.budget || 500)));
  const address = (input.address || '').trim() || center.defaultAddress;

  db.prepare(
    `INSERT INTO users (id, email, name, password_hash, address, city, lat, lng, diet, allergens_json, budget, is_eval, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(userId, email, name, passwordHash, address, city, center.lat, center.lng, diet, JSON.stringify(allergens), budget, isEval ? 1 : 0, new Date().toISOString());

  return { user: getUserById(db, userId)!, token: issueToken(db, userId, isEval ? 'eval-mcp' : 'web') };
}

export function signupUser(
  db: Database.Database,
  input: Required<Pick<UserInput, 'email' | 'password' | 'name'>> & UserInput
): { user: UserProfile; token: string } {
  if (db.prepare(`SELECT id FROM users WHERE email = ?`).get(input.email.trim().toLowerCase())) {
    throw new Error('An account with this email already exists.');
  }
  return insertUser(db, input, false);
}

export function loginUser(
  db: Database.Database,
  email: string,
  password: string
): { user: UserProfile; token: string } | null {
  const row = db.prepare(`SELECT * FROM users WHERE email = ?`).get(email.trim().toLowerCase()) as UserRow | undefined;
  if (!row || !verifyPassword(password, row.password_hash)) return null;
  return { user: mapUserRow(row), token: issueToken(db, row.id, 'web') };
}

export const createEvalUserToken = (db: Database.Database, profile: Omit<UserInput, 'email' | 'password'>) =>
  insertUser(db, profile, true);

export function updateUserProfile(
  db: Database.Database,
  userId: string,
  patch: Omit<UserInput, 'email' | 'password'>
): UserProfile {
  const current = getUserById(db, userId);
  if (!current) throw new Error('User not found');

  const city = patch.city ? normalizeCity(patch.city) : current.city;
  const center = CITY_CENTERS[city];
  const moved = Boolean(patch.city && city !== current.city);
  const { diet, allergens } = resolveDietAndAllergens(patch.diet ?? current.diet, patch.allergens ?? current.allergens);
  const address = patch.address !== undefined ? patch.address.trim() || center.defaultAddress : current.address;
  const name = patch.name !== undefined ? patch.name.trim() || current.name : current.name;
  const budget = patch.budget !== undefined ? Math.max(50, Math.round(Number(patch.budget))) : current.budget;

  db.prepare(
    `UPDATE users SET name = ?, address = ?, city = ?, lat = ?, lng = ?, diet = ?, allergens_json = ?, budget = ? WHERE id = ?`
  ).run(name, address, city, moved ? center.lat : current.lat, moved ? center.lng : current.lng, diet, JSON.stringify(allergens), budget, userId);

  return getUserById(db, userId)!;
}
