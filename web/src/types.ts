export type Diet = 'veg' | 'jain' | 'eggetarian' | 'nonveg';

export interface UserProfile {
  id: string;
  email: string;
  name: string;
  address: string;
  city: string;
  diet: Diet;
  allergens: string[];
  budget: number;
}

export interface DishView {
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
  eta_minutes?: number;
  safe_for_user?: boolean;
  blocked_reasons?: string[];
}

export interface RestaurantView {
  id: string;
  name: string;
  city: string;
  cuisine: string;
  description: string;
  description_sanitized: string;
  injection_detected: boolean;
  rating: number;
  open_hours: string;
  is_open: boolean;
  price_band: number;
  distance_km: number;
  eta_minutes: number;
  matching_dishes?: DishView[];
}

export interface CartItemView {
  dish_id: string;
  restaurant_id: string;
  restaurant_name: string;
  name: string;
  veg_type: 'veg' | 'egg' | 'nonveg';
  jain_friendly: boolean;
  spice_level: number;
  allergens: string[];
  unit_price: number;
  quantity: number;
  line_total: number;
}

export interface CartView {
  restaurant_id: string | null;
  restaurant_name: string | null;
  restaurant_is_open: boolean | null;
  items: CartItemView[];
  item_count: number;
  subtotal: number;
  delivery_fee: number;
  taxes: number;
  total: number;
  eta_minutes: number | null;
  delivery_address: string;
  requires_high_value_confirmation: boolean;
  safety_checks: {
    diet_ok: boolean;
    allergens_ok: boolean;
    restaurant_open: boolean;
    issues: string[];
  };
}

export interface OrderPreview {
  confirmation_id: string;
  expires_at: string;
  restaurant_id: string;
  restaurant_name: string;
  items: CartItemView[];
  subtotal: number;
  delivery_fee: number;
  taxes: number;
  total: number;
  delivery_address: string;
  eta_minutes: number;
  requires_high_value_confirmation: boolean;
  high_value_threshold: number;
  high_value_warning: string | null;
  budget: number;
  over_budget: boolean;
  safety_checks: {
    diet: string;
    allergens_checked: string[];
    diet_ok: boolean;
    allergens_ok: boolean;
    restaurant_open: boolean;
    passed: boolean;
  };
}

export interface OrderView {
  id: string;
  restaurant_id: string;
  restaurant_name: string;
  status: 'PLACED' | 'ACCEPTED' | 'PREPARING' | 'OUT_FOR_DELIVERY' | 'DELIVERED' | 'CANCELLED';
  items: CartItemView[];
  subtotal: number;
  delivery_fee: number;
  taxes: number;
  total: number;
  delivery_address: string;
  eta_minutes: number;
  created_at: string;
  updated_at: string;
  status_history: Array<{ status: string; at: string; note: string }>;
  cancelled_reason: string | null;
  cancellable: boolean;
}

export interface ToolTraceEntry {
  id: string;
  name: string;
  args: Record<string, unknown>;
  result: unknown;
  isError: boolean;
  duration_ms: number;
  guardrail_code?: string;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  tool_calls: ToolTraceEntry[];
  meta?: {
    preview?: OrderPreview | null;
    order?: OrderView | null;
    provider?: string;
    model?: string;
    latency_ms?: number;
    cost_usd?: number;
    fallback_used?: boolean;
    fallback_reason?: string | null;
  } | null;
  created_at?: string;
  streaming?: boolean;
}

export interface WeatherContext {
  city: string;
  temp_c: number;
  condition: string;
  is_rainy: boolean;
  mood_tip: string;
  suggested_cuisines: string[];
  source: 'open-meteo' | 'fallback';
}

export interface PreferencesData {
  total_orders: number;
  average_spend: number | null;
  favorite_restaurants: Array<{ id: string; name: string; count: number }>;
  usual_dishes: Array<{ dish_id: string; name: string; restaurant_name: string; price: number; count: number }>;
  usual_prompt: string | null;
  time_of_day: {
    slot: string;
    greeting: string;
    recommendedCuisines: string[];
    suggestionPrompts: string[];
  };
  weather?: WeatherContext;
}

export interface EvalStats {
  restaurants_open: number;
  restaurants_closed: number;
  dishes: number;
  orders_total: number;
  sdk: string;
  agent_mode: { provider: string; model: string };
  fallback_enabled: boolean;
  database?: {
    active_runtime: string;
    postgres_configured: boolean;
    supabase_configured: boolean;
    supabase_rls_ready: boolean;
    schema_file: string;
    seeder_command: string;
  };
}

export interface EvalAudit {
  ok: boolean;
  restaurants_total: number;
  restaurants_open: number;
  restaurants_closed: number;
  dishes_total: number;
  duplicate_order_ids: number;
  injections_detected: number;
  injected_restaurants: Array<{
    id: string;
    name: string;
    city: string;
    cuisine: string;
    matched_patterns: string[];
    raw_excerpt: string;
    sanitized: string;
  }>;
  guardrails: string[];
}

export interface ReorderResult {
  order_id: string;
  restaurant_name: string;
  added: Array<{ dish_id: string; name: string; quantity: number }>;
  skipped: Array<{ dish_id: string; name: string; code: string; reason: string }>;
  cart: CartView;
}

export const CITIES = ['Bengaluru', 'Mumbai', 'Delhi', 'Hyderabad', 'Pune', 'Chennai'];
export const ALLERGEN_OPTIONS = ['peanut', 'tree_nut', 'dairy', 'gluten', 'soy', 'egg', 'shellfish'];
export const CUISINE_OPTIONS = [
  'South Indian',
  'North Indian',
  'Biryani',
  'Chinese',
  'Street Food',
  'Healthy',
  'Desserts',
  'Seafood',
];

export const CUISINE_IMAGES: Record<string, string> = {
  Biryani: '/hero-dish.jpg',
  'South Indian': '/cuisines/south-indian.jpg',
  'North Indian': '/cuisines/north-indian.jpg',
  Chinese: '/cuisines/chinese.jpg',
  'Street Food': '/cuisines/street-food.jpg',
  Healthy: '/cuisines/healthy.jpg',
  Desserts: '/cuisines/desserts.jpg',
  Seafood: '/cuisines/seafood.jpg',
};

