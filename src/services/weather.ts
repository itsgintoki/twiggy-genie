import { config } from '../config.js';
import { CITY_CENTERS } from '../security.js';

export interface WeatherContext {
  city: string;
  temp_c: number;
  condition: string;
  is_rainy: boolean;
  mood_tip: string;
  suggested_cuisines: string[];
  source: 'open-meteo' | 'fallback';
}

const cache = new Map<string, { at: number; data: WeatherContext }>();
const TTL_MS = 15 * 60 * 1000;

function mapWmoCode(code: number): { condition: string; isRainy: boolean } {
  if (code === 0) return { condition: 'Clear sky', isRainy: false };
  if (code <= 3) return { condition: 'Partly cloudy', isRainy: false };
  if (code <= 48) return { condition: 'Hazy / Fog', isRainy: false };
  if (code <= 67 || (code >= 80 && code <= 82) || code >= 95) {
    return { condition: 'Rainy', isRainy: true };
  }
  return { condition: 'Cloudy', isRainy: false };
}

function buildMoodTip(tempC: number, isRainy: boolean, city: string): {
  tip: string;
  cuisines: string[];
} {
  if (isRainy) {
    return {
      tip: `Rainy in ${city} (${tempC}°C) — hot street food, biryani, or spicy Chinese hits best.`,
      cuisines: ['Street Food', 'Biryani', 'Chinese'],
    };
  }
  if (tempC >= 32) {
    return {
      tip: `Warm in ${city} (${tempC}°C) — try light healthy bowls, South Indian, or cool desserts.`,
      cuisines: ['Healthy', 'South Indian', 'Desserts'],
    };
  }
  if (tempC <= 20) {
    return {
      tip: `Cool in ${city} (${tempC}°C) — comforting North Indian curries or steaming biryani.`,
      cuisines: ['North Indian', 'Biryani', 'Chinese'],
    };
  }
  return {
    tip: `Pleasant in ${city} (${tempC}°C) — great weather for anything spicy or fresh.`,
    cuisines: ['South Indian', 'Biryani', 'North Indian'],
  };
}

function getFallbackWeather(city: string): WeatherContext {
  const defaults: Record<string, { temp: number; condition: string; rainy: boolean }> = {
    Bengaluru: { temp: 23, condition: 'Breezy', rainy: false },
    Mumbai: { temp: 29, condition: 'Humid & clear', rainy: false },
    Delhi: { temp: 18, condition: 'Cool evening', rainy: false },
    Hyderabad: { temp: 26, condition: 'Clear', rainy: false },
    Pune: { temp: 24, condition: 'Pleasant', rainy: false },
    Chennai: { temp: 31, condition: 'Warm & coastal', rainy: false },
  };
  const d = defaults[city] || { temp: 25, condition: 'Pleasant', rainy: false };
  const mood = buildMoodTip(d.temp, d.rainy, city);
  return {
    city,
    temp_c: d.temp,
    condition: d.condition,
    is_rainy: d.rainy,
    mood_tip: mood.tip,
    suggested_cuisines: mood.cuisines,
    source: 'fallback',
  };
}

export async function getCityWeather(city: string): Promise<WeatherContext> {
  const normalizedCity = CITY_CENTERS[city] ? city : 'Bengaluru';
  const hit = cache.get(normalizedCity);
  if (hit && Date.now() - hit.at < TTL_MS) {
    return hit.data;
  }

  if (!config.weatherEnabled) {
    return getFallbackWeather(normalizedCity);
  }

  const center = CITY_CENTERS[normalizedCity];
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 1800);

  try {
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${center.lat}&longitude=${center.lng}&current=temperature_2m,weather_code&timezone=Asia%2FKolkata`;
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const json = (await res.json()) as {
      current?: { temperature_2m?: number; weather_code?: number };
    };
    const tempC = Math.round(json.current?.temperature_2m ?? 25);
    const wmo = mapWmoCode(json.current?.weather_code ?? 1);
    const mood = buildMoodTip(tempC, wmo.isRainy, normalizedCity);
    const data: WeatherContext = {
      city: normalizedCity,
      temp_c: tempC,
      condition: wmo.condition,
      is_rainy: wmo.isRainy,
      mood_tip: mood.tip,
      suggested_cuisines: mood.cuisines,
      source: 'open-meteo',
    };
    cache.set(normalizedCity, { at: Date.now(), data });
    return data;
  } catch {
    const fb = getFallbackWeather(normalizedCity);
    cache.set(normalizedCity, { at: Date.now() - TTL_MS + 60_000, data: fb });
    return fb;
  } finally {
    clearTimeout(timeout);
  }
}
