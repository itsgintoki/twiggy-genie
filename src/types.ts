export type Diet = 'veg' | 'jain' | 'eggetarian' | 'nonveg';
export type VegType = 'veg' | 'egg' | 'nonveg';
export type OrderStatus =
  | 'PLACED'
  | 'ACCEPTED'
  | 'PREPARING'
  | 'OUT_FOR_DELIVERY'
  | 'DELIVERED'
  | 'CANCELLED';

export const ORDER_LIFECYCLE: OrderStatus[] = [
  'PLACED',
  'ACCEPTED',
  'PREPARING',
  'OUT_FOR_DELIVERY',
  'DELIVERED',
];

export const CANCELLABLE_STATUSES: OrderStatus[] = ['PLACED', 'ACCEPTED', 'PREPARING'];

export interface UserProfile {
  id: string;
  email: string;
  name: string;
  address: string;
  city: string;
  lat: number;
  lng: number;
  diet: Diet;
  allergens: string[];
  budget: number;
  is_eval: boolean;
  created_at: string;
}

export interface RestaurantRow {
  id: string;
  name: string;
  city: string;
  cuisine: string;
  description: string;
  lat: number;
  lng: number;
  rating: number;
  open_hours: string;
  is_open: number;
  price_band: number;
}

export interface DishRow {
  id: string;
  restaurant_id: string;
  name: string;
  veg_type: VegType;
  jain_friendly: number;
  spice_level: number;
  allergens_json: string;
  price: number;
  prep_minutes: number;
  rating: number;
}

export interface DishView {
  id: string;
  restaurant_id: string;
  name: string;
  veg_type: VegType;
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
  untrusted_data_notice: string;
  injection_detected: boolean;
  lat: number;
  lng: number;
  rating: number;
  open_hours: string;
  is_open: boolean;
  price_band: number;
  distance_km: number;
  travel_minutes: number;
  eta_minutes: number;
  matching_dishes?: DishView[];
}

export interface CartItemView {
  dish_id: string;
  restaurant_id: string;
  restaurant_name: string;
  name: string;
  veg_type: VegType;
  jain_friendly: boolean;
  spice_level: number;
  allergens: string[];
  unit_price: number;
  quantity: number;
  line_total: number;
  prep_minutes: number;
}

export interface CartView {
  user_id: string;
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
    diet: Diet;
    allergens_checked: string[];
    diet_ok: boolean;
    allergens_ok: boolean;
    restaurant_open: boolean;
    passed: boolean;
  };
  next_step: string;
}

export interface OrderStatusEvent {
  status: OrderStatus;
  at: string;
  note: string;
}

export interface OrderView {
  id: string;
  user_id: string;
  restaurant_id: string;
  restaurant_name: string;
  status: OrderStatus;
  items: CartItemView[];
  subtotal: number;
  delivery_fee: number;
  taxes: number;
  total: number;
  delivery_address: string;
  eta_minutes: number;
  confirmation_id: string;
  high_value_confirmed: boolean;
  created_at: string;
  updated_at: string;
  next_transition_at: string | null;
  status_history: OrderStatusEvent[];
  cancelled_reason: string | null;
  cancellable: boolean;
  group_order_code: string | null;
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

export interface GuardrailErrorResult {
  error: true;
  code:
    | 'GUARDRAIL_ALLERGEN_BLOCKED'
    | 'GUARDRAIL_DIET_BLOCKED'
    | 'GUARDRAIL_RESTAURANT_CLOSED'
    | 'GUARDRAIL_CONFIRMATION_REQUIRED'
    | 'GUARDRAIL_CONFIRMATION_INVALID'
    | 'GUARDRAIL_CONFIRMATION_EXPIRED'
    | 'GUARDRAIL_CONFIRMATION_USED'
    | 'GUARDRAIL_CART_CHANGED'
    | 'GUARDRAIL_HIGH_VALUE_CONFIRMATION_REQUIRED'
    | 'CART_RESTAURANT_CONFLICT'
    | 'EMPTY_CART'
    | 'NOT_FOUND'
    | 'INVALID_STATE'
    | 'UNAUTHORIZED';
  message: string;
  details?: Record<string, unknown>;
  alternatives?: DishView[];
}
