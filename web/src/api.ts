import type {
  CartView,
  ChatMessage,
  DishView,
  EvalAudit,
  EvalStats,
  OrderPreview,
  OrderView,
  PreferencesData,
  ReorderResult,
  RestaurantView,
  ToolTraceEntry,
  UserProfile,
} from './types';

const TOKEN_KEY = 'twiggy_token';
export const getStoredToken = (): string | null => localStorage.getItem(TOKEN_KEY);
export const setStoredToken = (token: string | null): void => {
  if (token) localStorage.setItem(TOKEN_KEY, token);
  else localStorage.removeItem(TOKEN_KEY);
};

async function apiFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = getStoredToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((init.headers as Record<string, string>) || {}),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
  const res = await fetch(`/api${path}`, { ...init, headers });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data?.message || `Request failed (${res.status})`) as Error & {
      code?: string;
      data?: unknown;
    };
    err.code = data?.code;
    err.data = data;
    throw err;
  }
  return data as T;
}

const sendJson = <T>(path: string, method: string, body?: unknown) =>
  apiFetch<T>(path, { method, ...(body !== undefined ? { body: JSON.stringify(body) } : {}) });

const enc = encodeURIComponent;

export interface GroupOrderDetail {
  group: {
    code: string;
    title: string;
    status: string;
    restaurant_id: string;
    restaurant_name: string;
    city: string;
    total: number;
    participant_count: number;
    items: Array<{
      id: string;
      participant_name: string;
      dish_id: string;
      dish_name: string;
      price: number;
      quantity: number;
      line_total: number;
      veg_type: string;
    }>;
  };
  restaurant: { id: string; name: string; city: string; cuisine: string; rating: number; is_open: boolean };
  menu: DishView[];
}

export const api = {
  health: () => apiFetch<{ ok: boolean; restaurants: number; dishes: number; agent_mode: { provider: string; model: string } }>('/health'),
  signup: (payload: { email: string; password: string; name: string; city: string; address: string; diet: string; allergens: string[]; budget: number }) =>
    sendJson<{ user: UserProfile; token: string }>('/auth/signup', 'POST', payload),
  login: (email: string, password: string) => sendJson<{ user: UserProfile; token: string }>('/auth/login', 'POST', { email, password }),
  logout: () => sendJson('/auth/logout', 'POST'),
  me: () => apiFetch<{ user: UserProfile; preferences: PreferencesData }>('/auth/me'),
  updateProfile: (patch: Partial<UserProfile>) => sendJson<{ user: UserProfile; preferences: PreferencesData }>('/profile', 'PUT', patch),
  preferences: () => apiFetch<PreferencesData>('/preferences'),

  restaurants: (params: Record<string, string | number | boolean | undefined>) => {
    const qs = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) {
      if (v !== undefined && v !== '' && v !== null) qs.set(k, String(v));
    }
    return apiFetch<{ total_matches: number; restaurants: RestaurantView[] }>(`/restaurants?${qs}`);
  },
  menu: (restaurantId: string) =>
    apiFetch<{ restaurant: RestaurantView; dishes: DishView[]; safe_count: number; total_count: number }>(`/restaurants/${enc(restaurantId)}/menu`),

  cart: () => apiFetch<CartView>('/cart'),
  addToCart: (dish_id: string, quantity = 1, replace_cart = false) => sendJson<CartView>('/cart/items', 'POST', { dish_id, quantity, replace_cart }),
  updateCartItem: (dish_id: string, quantity: number) => sendJson<CartView>(`/cart/items/${enc(dish_id)}`, 'PATCH', { quantity }),
  clearCart: () => sendJson<CartView>('/cart', 'DELETE'),

  orders: () => apiFetch<{ orders: OrderView[] }>('/orders'),
  previewOrder: () => sendJson<OrderPreview>('/orders/preview', 'POST'),
  placeOrder: (confirmation_id: string, high_value_confirmed = false) => sendJson<OrderView>('/orders', 'POST', { confirmation_id, high_value_confirmed }),
  cancelOrder: (orderId: string) => sendJson<OrderView>(`/orders/${enc(orderId)}/cancel`, 'POST'),
  reorder: (orderId: string, replace_cart = false) => sendJson<ReorderResult>(`/orders/${enc(orderId)}/reorder`, 'POST', { replace_cart }),

  evalStats: () => apiFetch<EvalStats>('/eval/stats'),
  evalAudit: () => apiFetch<EvalAudit>('/eval/audit'),
  createEvalToken: (payload: { diet: string; allergens: string[]; city: string; budget: number }) =>
    sendJson<{ token: string; user_id: string; profile: { diet: string; allergens: string[]; city: string; budget: number; address: string }; mcp_url: string }>('/eval/token', 'POST', payload),

  chatHistory: () => apiFetch<{ messages: ChatMessage[] }>('/chat/history'),
  clearChat: () => sendJson('/chat/history', 'DELETE'),

  createGroupOrder: (restaurant_id: string, title?: string) => sendJson<{ group: { code: string; title: string }; share_url: string }>('/group-orders', 'POST', { restaurant_id, title }),
  getGroupOrder: (code: string) => apiFetch<GroupOrderDetail>(`/group-orders/${code}`),
  addGroupItem: (code: string, participant_name: string, dish_id: string, quantity = 1) => sendJson(`/group-orders/${code}/items`, 'POST', { participant_name, dish_id, quantity }),
  importGroupOrder: (code: string) => sendJson<{ imported: number; skipped: Array<{ dish_name: string; participant: string; reason: string }>; cart: CartView }>(`/group-orders/${code}/import`, 'POST'),
};

export interface StreamDonePayload {
  reply: string;
  tool_calls: ToolTraceEntry[];
  preview: OrderPreview | null;
  order: OrderView | null;
  provider: string;
  model: string;
  latency_ms: number;
  cost_usd: number;
  fallback_used?: boolean;
  fallback_reason?: string | null;
}

export interface StreamCallbacks {
  onMeta?: (meta: { provider: string; model: string }) => void;
  onToolStart?: (entry: Partial<ToolTraceEntry>) => void;
  onToolEnd?: (entry: ToolTraceEntry) => void;
  onDelta?: (text: string) => void;
  onPreview?: (preview: OrderPreview) => void;
  onOrder?: (order: OrderView) => void;
  onDone?: (result: StreamDonePayload) => void;
  onError?: (message: string) => void;
}

export async function streamChatMessage(message: string, callbacks: StreamCallbacks): Promise<void> {
  const token = getStoredToken();
  const res = await fetch('/api/chat', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify({ message, stream: true }),
  });
  if (!res.ok || !res.body) {
    const errBody = await res.json().catch(() => ({}));
    throw new Error(errBody?.message || `Chat failed (${res.status})`);
  }

  const dispatch: Record<string, (data: unknown) => void> = {
    meta: (d) => callbacks.onMeta?.(d as { provider: string; model: string }),
    tool_start: (d) => callbacks.onToolStart?.(d as Partial<ToolTraceEntry>),
    tool_end: (d) => callbacks.onToolEnd?.(d as ToolTraceEntry),
    delta: (d) => callbacks.onDelta?.((d as { text: string }).text || ''),
    preview: (d) => callbacks.onPreview?.(d as OrderPreview),
    order: (d) => callbacks.onOrder?.(d as OrderView),
    done: (d) => callbacks.onDone?.(d as StreamDonePayload),
    error: (d) => callbacks.onError?.((d as { message?: string }).message || 'Error'),
  };

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const blocks = buffer.split('\n\n');
    buffer = blocks.pop() || '';
    for (const block of blocks) {
      let eventName = 'message';
      let dataLine = '';
      for (const line of block.split('\n')) {
        if (line.startsWith('event:')) eventName = line.slice(6).trim();
        else if (line.startsWith('data:')) dataLine += line.slice(5).trim();
      }
      if (!dataLine) continue;
      try {
        dispatch[eventName]?.(JSON.parse(dataLine));
      } catch {
        // ignore malformed SSE chunk
      }
    }
  }
}
