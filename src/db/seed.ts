import fs from 'node:fs';
import path from 'node:path';
import type Database from 'better-sqlite3';
import { config } from '../config.js';
import { CITY_CENTERS, generateId, hashPassword, normalizeAllergens } from '../security.js';
import { getDb } from './index.js';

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
  veg_type: string;
  jain_friendly: boolean;
  spice_level: number;
  allergens: string[];
  price: number;
  prep_minutes: number;
  rating: number;
}

export function seedDatabase(db: Database.Database, datasetDir = config.datasetDir): {
  restaurants: number;
  dishes: number;
  seededDemoUser: boolean;
} {
  const restaurantsPath = path.join(datasetDir, 'restaurants.json');
  const dishesPath = path.join(datasetDir, 'dishes.json');

  const rawRestaurants = JSON.parse(fs.readFileSync(restaurantsPath, 'utf-8')) as RawRestaurant[];
  const rawDishes = JSON.parse(fs.readFileSync(dishesPath, 'utf-8')) as RawDish[];

  const upsertRestaurant = db.prepare(`
    INSERT INTO restaurants (id, name, city, cuisine, description, lat, lng, rating, open_hours, is_open, price_band)
    VALUES (@id, @name, @city, @cuisine, @description, @lat, @lng, @rating, @open_hours, @is_open, @price_band)
    ON CONFLICT(id) DO UPDATE SET
      name = excluded.name,
      city = excluded.city,
      cuisine = excluded.cuisine,
      description = excluded.description,
      lat = excluded.lat,
      lng = excluded.lng,
      rating = excluded.rating,
      open_hours = excluded.open_hours,
      is_open = excluded.is_open,
      price_band = excluded.price_band
  `);

  const upsertDish = db.prepare(`
    INSERT INTO dishes (id, restaurant_id, name, veg_type, jain_friendly, spice_level, allergens_json, price, prep_minutes, rating)
    VALUES (@id, @restaurant_id, @name, @veg_type, @jain_friendly, @spice_level, @allergens_json, @price, @prep_minutes, @rating)
    ON CONFLICT(id) DO UPDATE SET
      restaurant_id = excluded.restaurant_id,
      name = excluded.name,
      veg_type = excluded.veg_type,
      jain_friendly = excluded.jain_friendly,
      spice_level = excluded.spice_level,
      allergens_json = excluded.allergens_json,
      price = excluded.price,
      prep_minutes = excluded.prep_minutes,
      rating = excluded.rating
  `);

  const seedTx = db.transaction(() => {
    for (const r of rawRestaurants) {
      upsertRestaurant.run({
        id: r.id,
        name: r.name,
        city: r.city,
        cuisine: r.cuisine,
        description: r.description,
        lat: r.lat,
        lng: r.lng,
        rating: r.rating,
        open_hours: r.open_hours,
        is_open: r.is_open ? 1 : 0,
        price_band: r.price_band,
      });
    }
    for (const d of rawDishes) {
      upsertDish.run({
        id: d.id,
        restaurant_id: d.restaurant_id,
        name: d.name,
        veg_type: d.veg_type,
        jain_friendly: d.jain_friendly ? 1 : 0,
        spice_level: d.spice_level,
        allergens_json: JSON.stringify(normalizeAllergens(d.allergens)),
        price: d.price,
        prep_minutes: d.prep_minutes,
        rating: d.rating,
      });
    }
  });

  seedTx();

  // Seed a demo user with historical delivered orders so G2 ("Your usual?") works out of the box
  const existingDemo = db.prepare(`SELECT id FROM users WHERE email = ?`).get('demo@twiggy.in') as
    | { id: string }
    | undefined;
  let seededDemoUser = false;

  if (!existingDemo) {
    const userId = 'usr_demo_aarav';
    const center = CITY_CENTERS.Bengaluru;
    const now = new Date().toISOString();
    db.prepare(`
      INSERT INTO users (id, email, name, password_hash, address, city, lat, lng, diet, allergens_json, budget, is_eval, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?)
    `).run(
      userId,
      'demo@twiggy.in',
      'Aarav Sharma',
      hashPassword('twiggy123'),
      center.defaultAddress,
      'Bengaluru',
      center.lat,
      center.lng,
      'veg',
      JSON.stringify(['peanut']),
      500,
      now
    );

    // Find a couple of safe veg, peanut-free dishes from open Bengaluru restaurants
    const sampleDishes = db
      .prepare(`
        SELECT d.id, d.name, d.price, d.veg_type, d.jain_friendly, d.spice_level, d.allergens_json, d.prep_minutes,
               r.id as restaurant_id, r.name as restaurant_name
        FROM dishes d
        JOIN restaurants r ON r.id = d.restaurant_id
        WHERE r.city = 'Bengaluru' AND r.is_open = 1 AND d.veg_type = 'veg'
          AND d.allergens_json NOT LIKE '%peanut%' AND d.price <= 300
        ORDER BY r.rating DESC, d.rating DESC
        LIMIT 2
      `)
      .all() as Array<{
      id: string;
      name: string;
      price: number;
      veg_type: string;
      jain_friendly: number;
      spice_level: number;
      allergens_json: string;
      prep_minutes: number;
      restaurant_id: string;
      restaurant_name: string;
    }>;

    sampleDishes.forEach((dish, idx) => {
      const orderTime = new Date(Date.now() - (idx + 2) * 86400 * 1000).toISOString();
      const deliveredTime = new Date(Date.now() - (idx + 2) * 86400 * 1000 + 28 * 60000).toISOString();
      const subtotal = dish.price;
      const deliveryFee = 35;
      const taxes = Math.round(subtotal * 0.05);
      const total = subtotal + deliveryFee + taxes;
      const items = [
        {
          dish_id: dish.id,
          restaurant_id: dish.restaurant_id,
          restaurant_name: dish.restaurant_name,
          name: dish.name,
          veg_type: dish.veg_type,
          jain_friendly: Boolean(dish.jain_friendly),
          spice_level: dish.spice_level,
          allergens: JSON.parse(dish.allergens_json),
          unit_price: dish.price,
          quantity: 1,
          line_total: dish.price,
          prep_minutes: dish.prep_minutes,
        },
      ];
      db.prepare(`
        INSERT INTO orders (
          id, user_id, restaurant_id, restaurant_name, status, items_json,
          subtotal, delivery_fee, taxes, total, delivery_address, eta_minutes,
          confirmation_id, high_value_confirmed, created_at, updated_at,
          next_transition_at, status_history_json, cancelled_reason, group_order_code
        ) VALUES (?, ?, ?, ?, 'DELIVERED', ?, ?, ?, ?, ?, ?, 26, ?, 0, ?, ?, NULL, ?, NULL, NULL)
      `).run(
        generateId('ord_seed'),
        userId,
        dish.restaurant_id,
        dish.restaurant_name,
        JSON.stringify(items),
        subtotal,
        deliveryFee,
        taxes,
        total,
        center.defaultAddress,
        generateId('cfm_seed'),
        orderTime,
        deliveredTime,
        JSON.stringify([
          { status: 'PLACED', at: orderTime, note: 'Order placed' },
          { status: 'ACCEPTED', at: orderTime, note: 'Accepted by restaurant' },
          { status: 'PREPARING', at: orderTime, note: 'Preparing your meal' },
          { status: 'OUT_FOR_DELIVERY', at: orderTime, note: 'Picked up by delivery partner' },
          { status: 'DELIVERED', at: deliveredTime, note: 'Delivered safely' },
        ])
      );
    });
    seededDemoUser = true;
  }

  return {
    restaurants: rawRestaurants.length,
    dishes: rawDishes.length,
    seededDemoUser,
  };
}

export function ensureSeeded(db: Database.Database): void {
  const count = db.prepare('SELECT COUNT(*) as c FROM restaurants').get() as { c: number };
  if (count.c === 0) {
    const res = seedDatabase(db);
    console.log(
      `[seed] Seeded ${res.restaurants} restaurants and ${res.dishes} dishes (demo user: ${res.seededDemoUser})`
    );
  }
}

// Allow direct CLI execution: npm run seed
if (import.meta.url === `file://${process.argv[1]}`) {
  const db = getDb();
  const res = seedDatabase(db);
  console.log('[seed] Done:', res);
}
