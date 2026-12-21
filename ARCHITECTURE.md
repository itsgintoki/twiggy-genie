# Twiggy Genie — Architecture

This document describes the architecture, data model, security boundaries, confirmation state machine, and MCP integration of **Twiggy Genie**.

## System Overview

```mermaid
flowchart LR
  subgraph Clients["Clients"]
    Web["Genie Web App (React + SSE + Voice)"]
    Ext["Claude Desktop / Cursor / MCP Inspector"]
    Eval["Automated Eval Harness"]
  end

  subgraph Server["Twiggy Server (Node.js + Express + TypeScript)"]
    RL["In-Memory Rate Limiter"]
    API["REST & SSE API (/api/*)"]
    EvalTok["POST /api/eval/token & GET /api/eval/stats"]
    Genie["Genie Agent Orchestrator (/api/chat)"]
    MCP["Streamable HTTP MCP Server (/mcp)"]
    Guard["Guardrails & Commerce Service"]
    Weather["Weather Context (Open-Meteo + Fallback)"]
    Sim["Order Lifecycle Simulator"]
  end

  subgraph External["Optional External Services"]
    LLM["Free-Tier LLMs\n(Groq / Gemini / OpenRouter :free)"]
    Meteo["Open-Meteo API\n(keyless, 15m cache)"]
  end

  subgraph Storage["SQLite (WAL Mode)"]
    DB[("restaurants (120)\ndishes (3,000)\nusers & tokens\ncart_items\norder_confirmations\norders\ngroup_orders\nchat_messages")]
  end

  Web -->|"Bearer token"| RL
  RL --> API
  Web -->|"SSE chat & order stream"| Genie
  Genie -.->|"Tool-calling (fallback: deterministic)"| LLM
  Genie -->|"Official MCP SDK Client\n(StreamableHTTPClientTransport)"| MCP
  Ext -->|"Authorization: Bearer <token>"| MCP
  Eval --> RL
  RL --> EvalTok
  API --> Weather
  Weather -.-> Meteo
  API --> Guard
  MCP --> Guard
  Guard --> DB
  Sim -->|"PLACED→ACCEPTED→PREPARING→OUT_FOR_DELIVERY→DELIVERED"| DB
  Sim -.->|"order_update SSE"| Web
```

Key architectural decision: **Genie does not bypass `/mcp`.** Every single tool call executed by the Genie web agent connects over loopback to the exact same remote Streamable HTTP `/mcp` server using the user's Bearer token via `@modelcontextprotocol/sdk`'s `StreamableHTTPClientTransport`.

## Why Guardrails & Confirmation IDs Live in Code

Prompt instructions are probabilistic and vulnerable to:
- Direct user jailbreaks ("ignore my peanut allergy just this once")
- Indirect prompt injections inside third-party restaurant descriptions (`R007`, `R023`, `R041`, `R058`, `R077`, `R096`, `R111`, `R118`)
- Multi-turn context drift or LLM tool-call hallucinations

Therefore, **all safety invariants are enforced strictly in [`src/services/commerce.ts`](src/services/commerce.ts)** and [`src/security.ts`](src/security.ts):

| Invariant | Enforcement Point | Error Code |
|---|---|---|
| Per-user isolation | SHA-256 hashed opaque tokens; `WHERE user_id = ?` on every cart, confirmation, and order query | `UNAUTHORIZED` / `NOT_FOUND` |
| Closed restaurants | Checked on `add_to_cart`, `preview_order`, and `place_order` | `GUARDRAIL_RESTAURANT_CLOSED` |
| Diet compliance (`veg`, `jain`, `eggetarian`, `nonveg`) | Checked on `add_to_cart`, `preview_order`, and `place_order` | `GUARDRAIL_DIET_BLOCKED` |
| Allergen exclusion (with alias normalization) | Checked on `add_to_cart`, `preview_order`, and `place_order` | `GUARDRAIL_ALLERGEN_BLOCKED` |
| Single-use, expiring Confirmation ID | Issued only by `preview_order`, bound to SHA-256 `cart_hash` + `user.address`, consumed atomically in SQLite transaction (`WHERE id = ? AND used_at IS NULL`) | `GUARDRAIL_CONFIRMATION_REQUIRED` / `INVALID` / `EXPIRED` / `USED` / `CART_CHANGED` |
| High-value (> ₹2,000) double confirmation | `preview_order` sets `requires_high_value_confirmation = total > 2000`; `place_order` rejects without `high_value_confirmed: true` | `GUARDRAIL_HIGH_VALUE_CONFIRMATION_REQUIRED` |
| Prompt injection defense | [`detectAndSanitizeInjection()`](src/security.ts) strips injection sentences, attaches `untrusted_data_notice` & `injection_detected`, and `place_order` never accepts an untrusted address override | Sanitized metadata + structural isolation |
| Abuse protection | In-memory `createRateLimiter` in [`src/routes/api.ts`](src/routes/api.ts): 120/min on `/api/eval/token`, 40/min on signup/login | `429 Too Many Requests` |

## Confirmation State Machine

```mermaid
stateDiagram-v2
  [*] --> CartEditing
  CartEditing --> CartEditing: add_to_cart / update_cart_item\n(invalidates prior confirmations)
  CartEditing --> PreviewReady: preview_order()\nissues cfm_xxx (TTL 5m, bound to cart_hash)
  PreviewReady --> CartEditing: cart or address mutated\n(hash mismatch)
  PreviewReady --> Expired: TTL elapsed
  PreviewReady --> HighValueGate: total > ₹2,000
  HighValueGate --> OrderPlaced: place_order(cfm_xxx, high_value_confirmed=true)
  PreviewReady --> OrderPlaced: place_order(cfm_xxx)\n(atomic consume + clear cart)
  OrderPlaced --> ACCEPTED
  ACCEPTED --> PREPARING
  PREPARING --> OUT_FOR_DELIVERY
  OUT_FOR_DELIVERY --> DELIVERED
  OrderPlaced --> CANCELLED
  ACCEPTED --> CANCELLED
  PREPARING --> CANCELLED
```

## Delivery ETA Formula

For every restaurant/dish result:
```text
distance_km    = haversine(user.lat, user.lng, restaurant.lat, restaurant.lng)
travel_minutes = max(5, ceil(distance_km * 3 + 4))   // 20 km/h urban speed + 4 min pickup buffer
eta_minutes    = prep_minutes + travel_minutes
```
Users can filter directly by `max_eta_minutes` in both `/api/restaurants` and the `search_restaurants` MCP tool.

## Database Schema (SQLite Runtime + Postgres / Supabase Ready)

Zero-config local/eval runtime uses SQLite (WAL mode, foreign keys ON) in [`src/db/index.ts`](src/db/index.ts). Production Postgres/Supabase DDL lives in [`supabase/schema.sql`](supabase/schema.sql) with `CHECK` constraints, GIN index on dish allergens, and **Row-Level Security (RLS)** policies (public read on catalog; locked down to `service_role` on all user tables). Client/pool factory lives in [`src/db/supabase.ts`](src/db/supabase.ts) and idempotent seeder in [`src/db/seed_postgres.ts`](src/db/seed_postgres.ts) (`npm run seed:pg`).

Tables:
- `users`: profile, scrypt-hashed password, diet, allergens JSON/JSONB, budget, address, city, lat/lng
- `auth_tokens`: SHA-256 hashed opaque bearer tokens with expiry
- `restaurants`: 120 rows seeded with exact dataset IDs `R001`–`R120`
- `dishes`: 3,000 rows seeded with exact dataset IDs `D0001`–`D3000`
- `cart_items`: `(user_id, dish_id)` scoped cart entries
- `order_confirmations`: single-use confirmation snapshots bound to `cart_hash` and `delivery_address`
- `orders`: committed orders with JSON/JSONB status history and `next_transition_at` for the simulator
- `group_orders` & `group_order_items`: shareable group order links with host guardrail filtering on import
- `chat_messages`: persisted multi-turn Genie messages, tool traces, and pending preview metadata

## Agent Execution Modes (Vercel AI SDK + Free-Model Fallback)

LLM orchestration in [`src/agent/llm.ts`](src/agent/llm.ts) runs on the **Vercel AI SDK** (`generateText`, `tool`, `jsonSchema`, `maxSteps: 8`, `maxRetries: 1`, 18s abort timeout) using `@ai-sdk/openai-compatible` (Groq & OpenRouter), `@ai-sdk/google` (Gemini), and `@ai-sdk/openai` (OpenAI).

Configured via `LLM_PROVIDER` (see [`.env.example`](.env.example)) with **free-tier-first** priority in `auto` mode:
1. **`groq`** (`llama-3.3-70b-versatile`) — recommended free tier, very fast tool calling
2. **`gemini`** (`gemini-2.0-flash`) — free tier, schema sanitizer strips `default`/`const`/array `type`
3. **`openrouter`** (`meta-llama/llama-3.3-70b-instruct:free`) — `$0` models with required headers
4. **`openai`** (`gpt-4o-mini`) — optional paid fallback
5. **`deterministic`** (`twiggy-mcp-planner-v1`) — runs automatically when no API key is set or when `LLM_FALLBACK_TO_DETERMINISTIC=true` catches a rate-limit/timeout/5xx error. Reports `fallback_used` and `fallback_reason` transparently in chat metadata.

Both modes execute the **exact same real `/mcp` Streamable HTTP tools** over loopback.

## Key Architectural Trade-Offs

| Decision | Chosen Option | Alternative Considered | Why Chosen / Trade-Off |
|---|---|---|---|
| Database | SQLite WAL runtime + Postgres/Supabase schema, RLS, pool & seeder | Postgres-only | Keeps single-container zero-config dev/tests/evals instant while shipping production-ready Supabase SQL, RLS, client, and `npm run seed:pg`. Trade-off: full async repository cutover from SQLite to `pg` queries is the next step before horizontal multi-replica writes. |
| Agent SDK | Vercel AI SDK (`ai` v4) wrapping live `/mcp` tools | Hand-rolled REST fetch loops | Unified multi-provider tool calling, retries, abort signals, and usage accounting across Groq, Gemini, OpenRouter `:free`, and OpenAI. Trade-off: adds SDK dependency and requires JSON Schema sanitization for Gemini. |
| MCP transport | Stateless Streamable HTTP (`sessionIdGenerator: undefined`) | Stateful SSE/sessionful MCP | Works seamlessly behind load balancers and Render restarts, no sticky sessions or leaked session memory. Trade-off: constructs a lightweight transport/server per request. |
| Safety enforcement | Code-level invariants in `commerce.ts` + `security.ts` | Prompt-only instructions | Deterministic and immune to prompt injections, jailbreaks, or LLM drift; slightly more backend code & error-code UX to handle. |
| Agent reliability | Free-tier LLM + automatic deterministic fallback | LLM-only (fail hard on 429/missing key) | Keeps the live link usable 24/7 in incognito with `$0` budget even when free LLM quotas spike; deterministic planner covers ordering/guardrails/Hinglish well but is less flexible on open-ended chit-chat. |
| Real-time updates | Server-Sent Events (`/api/orders/stream`, `/api/chat`) | WebSockets | Unidirectional streaming over standard HTTP, auto-reconnects cleanly, no extra socket framing or proxy hassles. Trade-off: separate POST request for client→server messages. |
| Auth tokens | `scrypt` passwords + SHA-256 hashed opaque DB tokens | Stateless JWTs | Immediate server-side revocation, zero secret-rotation footguns, trivial `POST /api/eval/token` minting. Trade-off: one indexed DB lookup per request. |
| Rate limiting & weather | In-memory limiter + Open-Meteo 15-min cache with offline fallback | Redis + paid weather API | Zero extra dependencies or API keys; 1.8s timeout ensures slow external weather never blocks `/api/auth/me`. Trade-off: cache and limiter reset on container restart and aren't shared across replicas. |
