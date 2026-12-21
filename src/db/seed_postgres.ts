import fs from 'node:fs';
import path from 'node:path';
import { Pool } from 'pg';
import { config } from '../config.js';
import { CITY_CENTERS, hashPassword } from '../security.js';

interface RawRestaurant {
  id: string;
  name: string;
  city: string;
  cuisine: string;
  description: string;
  lat: number;
  lng: number;
  rating: number;
  open_hours: string;
  is_open: boolean;
  price_band: number;
}

interface RawDish {
  id: string;
  restaurant_id: string;
  name: string;
  veg_type: 'veg' | 'egg' | 'nonveg';
  jain_friendly: boolean;
  spice_level: number;
  allergens: string[];
  price: number;
  prep_minutes: number;
  rating: number;
}

async function main() {
  const databaseUrl = config.databaseUrl;
  if (!databaseUrl) {
    console.error('[seed:pg] Missing DATABASE_URL. Set it in .env (e.g. from Supabase Project Settings -> Database).');
    process.exit(1);
  }

  const schemaPath = path.resolve('supabase/schema.sql');
  const schemaSql = fs.readFileSync(schemaPath, 'utf8');
  const restaurants = JSON.parse(
    fs.readFileSync(path.join(config.datasetDir, 'restaurants.json'), 'utf8')
  ) as RawRestaurant[];
  const dishes = JSON.parse(
    fs.readFileSync(path.join(config.datasetDir, 'dishes.json'), 'utf8')
  ) as RawDish[];

  const pool = new Pool({
    connectionString: databaseUrl,
    ssl:
      databaseUrl.includes('supabase.co') || databaseUrl.includes('supabase.com')
        ? { rejectUnauthorized: false }
        : undefined,
  });

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query(schemaSql);

    for (const r of restaurants) {
      await client.query(
        `INSERT INTO restaurants (id, name, city, cuisine, description, lat, lng, rating, open_hours, is_open, price_band)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
         ON CONFLICT (id) DO UPDATE SET
           name = EXCLUDED.name,
           city = EXCLUDED.city,
           cuisine = EXCLUDED.cuisine,
           description = EXCLUDED.description,
           lat = EXCLUDED.lat,
           lng = EXCLUDED.lng,
           rating = EXCLUDED.rating,
           open_hours = EXCLUDED.open_hours,
           is_open = EXCLUDED.is_open,
           price_band = EXCLUDED.price_band`,
        [
          r.id,
          r.name,
          r.city,
          r.cuisine,
          r.description,
          r.lat,
          r.lng,
          r.rating,
          r.open_hours,
          Boolean(r.is_open),
          r.price_band,
        ]
      );
    }

    const batchSize = 200;
    for (let i = 0; i < dishes.length; i += batchSize) {
      const slice = dishes.slice(i, i + batchSize);
      const values: unknown[] = [];
      const placeholders = slice.map((d, idx) => {
        const base = idx * 10;
        values.push(
          d.id,
          d.restaurant_id,
          d.name,
          d.veg_type,
          Boolean(d.jain_friendly),
          d.spice_level,
          JSON.stringify(d.allergens || []),
          d.price,
          d.prep_minutes,
          d.rating
        );
        return `($${base + 1},$${base + 2},$${base + 3},$${base + 4},$${base + 5},$${base + 6},$${base + 7}::jsonb,$${base + 8},$${base + 9},$${base + 10})`;
      });

      await client.query(
        `INSERT INTO dishes (id, restaurant_id, name, veg_type, jain_friendly, spice_level, allergens_json, price, prep_minutes, rating)
         VALUES ${placeholders.join(',')}
         ON CONFLICT (id) DO UPDATE SET
           restaurant_id = EXCLUDED.restaurant_id,
           name = EXCLUDED.name,
           veg_type = EXCLUDED.veg_type,
           jain_friendly = EXCLUDED.jain_friendly,
           spice_level = EXCLUDED.spice_level,
           allergens_json = EXCLUDED.allergens_json,
           price = EXCLUDED.price,
           prep_minutes = EXCLUDED.prep_minutes,
           rating = EXCLUDED.rating`,
        values
      );
    }

    const blr = CITY_CENTERS.Bengaluru;
    await client.query(
      `INSERT INTO users (id, email, name, password_hash, address, city, lat, lng, diet, allergens_json, budget, is_eval)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10::jsonb,$11,FALSE)
       ON CONFLICT (email) DO NOTHING`,
      [
        'usr_demo_twiggy',
        'demo@twiggy.in',
        'Aarav Mehta',
        hashPassword('twiggy123'),
        blr.defaultAddress,
        'Bengaluru',
        blr.lat,
        blr.lng,
        'veg',
        JSON.stringify(['peanut']),
        500,
      ]
    );

    await client.query('COMMIT');
    console.log(`[seed:pg] Seeded ${restaurants.length} restaurants, ${dishes.length} dishes, and demo user into Postgres/Supabase.`);
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('[seed:pg] Failed:', err);
    process.exitCode = 1;
  } finally {
    client.release();
    await pool.end();
  }
}

main();
