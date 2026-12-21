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

export function getStoredToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

export function setStoredToken(token: string | null): void {
  if (token) localStorage.setItem(TOKEN_KEY, token);
  else localStorage.removeItem(TOKEN_KEY);
}

async function apiFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = getStoredToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((init.headers as Record<string, string>) || {}),
  };
  if (token) headers.Authorization = `Bearer ${token}`;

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

export const api = {
  health: () =>
    apiFetch<{
      ok: boolean;
      restaurants: number;
      dishes: number;
      agent_mode: { provider: string; model: string };
    }>('/health'),

  signup: (payload: {
    email: string;
    password: string;
    name: string;
    city: string;
    address: string;
    diet: string;
    allergens: string[];
    budget: number;
  }) =>
    apiFetch<{ user: UserProfile; token: string }>('/auth/signup', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  login: (email: string, password: string) =>
    apiFetch<{ user: UserProfile; token: string }>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    }),

  logout: () => apiFetch('/auth/logout', { method: 'POST' }),

  me: () => apiFetch<{ user: UserProfile; preferences: PreferencesData }>('/auth/me'),

  updateProfile: (patch: Partial<UserProfile>) =>
    apiFetch<{ user: UserProfile; preferences: PreferencesData }>('/profile', {
      method: 'PUT',
      body: JSON.stringify(patch),
    }),

  preferences: () => apiFetch<PreferencesData>('/preferences'),

  restaurants: (params: Record<string, string | number | boolean | undefined>) => {
    const qs = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) {
      if (v !== undefined && v !== '' && v !== null) qs.set(k, String(v));
    }
    return apiFetch<{ total_matches: number; restaurants: RestaurantView[] }>(
      `/restaurants?${qs.toString()}`
    );
  },

  menu: (restaurantId: string) =>
    apiFetch<{ restaurant: RestaurantView; dishes: DishView[]; safe_count: number; total_count: number }>(
      `/restaurants/${encodeURIComponent(restaurantId)}/menu`
    ),

  cart: () => apiFetch<CartView>('/cart'),

  addToCart: (dish_id: string, quantity = 1, replace_cart = false) =>
    apiFetch<CartView>('/cart/items', {
      method: 'POST',
      body: JSON.stringify({ dish_id, quantity, replace_cart }),
    }),

  updateCartItem: (dish_id: string, quantity: number) =>
    apiFetch<CartView>(`/cart/items/${encodeURIComponent(dish_id)}`, {
      method: 'PATCH',
      body: JSON.stringify({ quantity }),
    }),

  clearCart: () => apiFetch<CartView>('/cart', { method: 'DELETE' }),

  orders: () => apiFetch<{ orders: OrderView[] }>('/orders'),

  previewOrder: () => apiFetch<OrderPreview>('/orders/preview', { method: 'POST' }),

  placeOrder: (confirmation_id: string, high_value_confirmed = false) =>
    apiFetch<OrderView>('/orders', {
      method: 'POST',
      body: JSON.stringify({ confirmation_id, high_value_confirmed }),
    }),

  cancelOrder: (orderId: string) =>
    apiFetch<OrderView>(`/orders/${encodeURIComponent(orderId)}/cancel`, { method: 'POST' }),

  reorder: (orderId: string, replace_cart = false) =>
    apiFetch<ReorderResult>(`/orders/${encodeURIComponent(orderId)}/reorder`, {
      method: 'POST',
      body: JSON.stringify({ replace_cart }),
    }),

  evalStats: () => apiFetch<EvalStats>('/eval/stats'),

  evalAudit: () => apiFetch<EvalAudit>('/eval/audit'),

  createEvalToken: (payload: {
    diet: string;
    allergens: string[];
    city: string;
    budget: number;
  }) =>
    apiFetch<{
      token: string;
      user_id: string;
      profile: {
        diet: string;
        allergens: string[];
        city: string;
        budget: number;
        address: string;
      };
      mcp_url: string;
    }>('/eval/token', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  chatHistory: () => apiFetch<{ messages: ChatMessage[] }>('/chat/history'),

  clearChat: () => apiFetch('/chat/history', { method: 'DELETE' }),

  createGroupOrder: (restaurant_id: string, title?: string) =>
    apiFetch<{ group: { code: string; title: string }; share_url: string }>('/group-orders', {
      method: 'POST',
      body: JSON.stringify({ restaurant_id, title }),
    }),

  getGroupOrder: (code: string) =>
    apiFetch<{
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
    }>(`/group-orders/${code}`),

  addGroupItem: (code: string, participant_name: string, dish_id: string, quantity = 1) =>
    apiFetch(`/group-orders/${code}/items`, {
      method: 'POST',
      body: JSON.stringify({ participant_name, dish_id, quantity }),
    }),

  importGroupOrder: (code: string) =>
    apiFetch<{
      imported: number;
      skipped: Array<{ dish_name: string; participant: string; reason: string }>;
      cart: CartView;
    }>(`/group-orders/${code}/import`, { method: 'POST' }),
};

export interface StreamCallbacks {
  onMeta?: (meta: { provider: string; model: string }) => void;
  onToolStart?: (entry: Partial<ToolTraceEntry>) => void;
  onToolEnd?: (entry: ToolTraceEntry) => void;
  onDelta?: (text: string) => void;
  onPreview?: (preview: OrderPreview) => void;
  onOrder?: (order: OrderView) => void;
  onDone?: (result: {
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
  }) => void;
  onError?: (message: string) => void;
}

export async function streamChatMessage(message: string, callbacks: StreamCallbacks): Promise<void> {
  const token = getStoredToken();
  const res = await fetch('/api/chat', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify({ message, stream: true }),
  });

  if (!res.ok || !res.body) {
    const errBody = await res.json().catch(() => ({}));
    throw new Error(errBody?.message || `Chat failed (${res.status})`);
  }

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
      const lines = block.split('\n');
      let eventName = 'message';
      let dataLine = '';
      for (const line of lines) {
        if (line.startsWith('event:')) eventName = line.slice(6).trim();
        else if (line.startsWith('data:')) dataLine += line.slice(5).trim();
      }
      if (!dataLine) continue;
      let parsed: unknown;
      try {
        parsed = JSON.parse(dataLine);
      } catch {
        continue;
      }

      switch (eventName) {
        case 'meta':
          callbacks.onMeta?.(parsed as { provider: string; model: string });
          break;
        case 'tool_start':
          callbacks.onToolStart?.(parsed as Partial<ToolTraceEntry>);
          break;
        case 'tool_end':
          callbacks.onToolEnd?.(parsed as ToolTraceEntry);
          break;
        case 'delta':
          callbacks.onDelta?.((parsed as { text: string }).text || '');
          break;
        case 'preview':
          callbacks.onPreview?.(parsed as OrderPreview);
          break;
        case 'order':
          callbacks.onOrder?.(parsed as OrderView);
          break;
        case 'done':
          callbacks.onDone?.(parsed as Parameters<NonNullable<StreamCallbacks['onDone']>>[0]);
          break;
        case 'error':
          callbacks.onError?.((parsed as { message?: string }).message || 'Error');
          break;
      }
    }
  }
}
