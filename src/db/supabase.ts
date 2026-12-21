import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { Pool } from 'pg';
import { config } from '../config.js';

let supabaseInstance: SupabaseClient | null = null;
let pgPoolInstance: Pool | null = null;

export interface DatabaseStatus {
  active_runtime: 'sqlite-wal';
  postgres_configured: boolean;
  supabase_configured: boolean;
  supabase_rls_ready: true;
  schema_file: 'supabase/schema.sql';
  seeder_command: 'npm run seed:pg';
}

export function getDatabaseStatus(): DatabaseStatus {
  const postgresConfigured = Boolean(config.databaseUrl);
  const supabaseConfigured = Boolean(
    config.supabase.url && (config.supabase.serviceRoleKey || config.supabase.anonKey)
  );
  return {
    active_runtime: 'sqlite-wal',
    postgres_configured: postgresConfigured,
    supabase_configured: supabaseConfigured,
    supabase_rls_ready: true,
    schema_file: 'supabase/schema.sql',
    seeder_command: 'npm run seed:pg',
  };
}

export function getSupabaseClient(): SupabaseClient | null {
  if (!config.supabase.url) return null;
  const key = config.supabase.serviceRoleKey || config.supabase.anonKey;
  if (!key) return null;
  if (!supabaseInstance) {
    supabaseInstance = createClient(config.supabase.url, key, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
  }
  return supabaseInstance;
}

export function getPgPool(): Pool | null {
  if (!config.databaseUrl) return null;
  if (!pgPoolInstance) {
    const needsSsl =
      config.databaseUrl.includes('supabase.co') ||
      config.databaseUrl.includes('supabase.com') ||
      process.env.PGSSLMODE === 'require';
    pgPoolInstance = new Pool({
      connectionString: config.databaseUrl,
      max: 10,
      ssl: needsSsl ? { rejectUnauthorized: false } : undefined,
    });
  }
  return pgPoolInstance;
}

export async function closePgPool(): Promise<void> {
  if (pgPoolInstance) {
    await pgPoolInstance.end();
    pgPoolInstance = null;
  }
}
