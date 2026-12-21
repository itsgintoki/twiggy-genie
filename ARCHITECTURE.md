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
    API["REST & SSE API (/api/*)"]
    EvalTok["POST /api/eval/token"]
    Genie["Genie Agent Orchestrator (/api/chat)"]
    MCP["Streamable HTTP MCP Server (/mcp)"]
    Guard["Guardrails & Commerce Service"]
    Sim["Order Lifecycle Simulator"]
  end

  subgraph Storage["SQLite (WAL Mode)"]
    DB[("restaurants (120)\ndishes (3,000)\nusers & tokens\ncart_items\norder_confirmations\norders\ngroup_orders\nchat_messages")]
  end

  Web -->|"Bearer token"| API
  Web -->|"SSE chat & order stream"| Genie
  Genie -->|"Official MCP SDK Client\n(StreamableHTTPClientTransport)"| MCP
  Ext -->|"Authorization: Bearer <token>"| MCP
  Eval --> EvalTok
  Eval --> MCP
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

## Database Schema

SQLite (WAL mode, foreign keys ON) initialized idempotently in [`src/db/index.ts`](src/db/index.ts):
- `users`: profile, scrypt-hashed password, diet, allergens JSON, budget, address, city, lat/lng
- `auth_tokens`: SHA-256 hashed opaque bearer tokens with expiry
- `restaurants`: 120 rows seeded with exact dataset IDs `R001`–`R120`
- `dishes`: 3,000 rows seeded with exact dataset IDs `D0001`–`D3000`
- `cart_items`: `(user_id, dish_id)` scoped cart entries
- `order_confirmations`: single-use confirmation snapshots bound to `cart_hash` and `delivery_address`
- `orders`: committed orders with JSON status history and `next_transition_at` for the simulator
- `group_orders` & `group_order_items`: shareable group order links with host guardrail filtering on import
- `chat_messages`: persisted multi-turn Genie messages, tool traces, and pending preview metadata

## Agent Execution Modes

Configured via `LLM_PROVIDER` (see `.env.example`):
1. **LLM mode** (`gemini`, `openai`, `groq`, or `openrouter`): runs an iterative tool-calling loop over `/mcp` with token & cost estimation.
2. **Local deterministic planner** (`deterministic`, or automatic fallback when no API key is present): still calls the exact same real `/mcp` Streamable HTTP tools end-to-end with zero hallucinated IDs, zero cost, sub-100ms latency, English + Hinglish support, multi-turn edits, clarifying questions, allergen/diet refusals, >₹2,000 double confirmation, and prompt-injection defense.
