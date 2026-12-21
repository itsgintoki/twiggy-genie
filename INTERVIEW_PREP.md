# Twiggy Genie — AI Interview Prep Guide

Concise, code-grounded answers for the **India AI Open 2026 (Round 2)** AI Engineer interview. Every claim maps to a real file in this repo.

## 1. Architecture & Why Genie Calls `/mcp`
- **Question:** Why didn't you just call `commerce.ts` functions directly from the chat handler?
- **Answer:** Calling `/mcp` over loopback via `@modelcontextprotocol/sdk`'s `StreamableHTTPClientTransport` (`src/agent/genie.ts`) ensures **dogfooding & parity**. The web agent uses the exact same Zod schemas, Bearer token auth, `WWW-Authenticate` challenge, prompt-injection notices, and code-level guardrails as Claude Desktop, Cursor, MCP Inspector, and the automated evaluator. There is no privileged "backdoor" path.

## 2. Code-Level Guardrails vs. Prompt Instructions
- **Question:** What prevents a jailbreak or prompt injection from ordering peanuts or bypassing confirmation?
- **Answer:** Prompts are advisory; invariants live in [`src/services/commerce.ts`](src/services/commerce.ts), [`src/services/auth.ts`](src/services/auth.ts), and [`src/security.ts`](src/security.ts):
  1. **Diet & Allergens:** Checked on `add_to_cart`, `reorder`, group-order import, `preview_order`, and `place_order`. Aliases like `peanuts`/`moongfali`/`kaju`/`jhinga`/`maida` normalize automatically, and `vegan` expands to `veg` + `dairy` + `egg` across `eval/token`, `signup`, and `profile` updates.
  2. **Closed Kitchens:** `R013` and all closed venues are hard-blocked with `GUARDRAIL_RESTAURANT_CLOSED`.
  3. **Single-Use Confirmation ID:** Only `preview_order` mints `cfm_xxx` (5-min TTL), bound to a SHA-256 hash of `(restaurant_id, sorted items, unit prices, delivery_address)`. `place_order` consumes it atomically inside a SQLite transaction (`UPDATE ... WHERE id = ? AND used_at IS NULL`).
  4. **High-Value Gate:** Totals `> ₹2,000` require `high_value_confirmed: true` after explicit second user confirmation.
  5. **Prompt Injection Stripping:** `detectAndSanitizeInjection()` strips malicious clauses from restaurant descriptions (8 infected venues in the dataset, inspectable live in the **Safety** tab / `GET /api/eval/audit`) and `place_order` ignores any untrusted address override.

## 3. Real Bugs Caught & Fixed (Great Engineering Story)
1. **Duplicate Live Orders in UI:** Placing an order emitted an SSE `order_update` synchronously *before* the HTTP `POST /api/orders` response resolved; prepending unconditionally created two identical cards for `ord_d2f4a71e32e687c0`. Confirmed 0 duplicates in SQLite; fixed by routing all order mutations through `upsertOrder()` / `dedupeOrders()` in [`web/src/App.tsx`](web/src/App.tsx).
2. **Eval Suffix-Negation False Refusals:** All 5 `"jain food, gluten free"` intents (`#9, #16, #23, #30, #37`) initially returned `REFUSED_OR_SAFE_ALT` even though Delhi had 82 safe Jain gluten-free dishes, because regex only caught prefix negation (`no gluten`). Adding suffix negation (`<allergen>-?free`) and compound-query relaxation pushed evals to **40/40 (0 violations)**.
3. **Deep Audit Fixes:**
   - `getChatHistory()` in [`src/agent/genie.ts`](src/agent/genie.ts) used `ORDER BY created_at ASC LIMIT 20` — on chats > 20 messages it would lose the latest `pending_preview`. Fixed to `ORDER BY created_at DESC, rowid DESC LIMIT ?` + `.reverse()`.
   - `placeOrder()` updated `group_orders` without checking `AND host_user_id = ?` — scoped to the host.
   - `cancelOrder()` and `simulator.ts` lacked optimistic status locks — added `WHERE status IN (...)` / `AND status = ?` so concurrent ticks cannot overwrite cancellations.
   - `vegan` expansion previously only ran in `/api/eval/token` — extracted shared `resolveDietAndAllergens()` in `src/services/auth.ts`.

## 4. Vercel AI SDK & Free-Tier Reliability
- **Question:** How does your agent handle LLM outages or rate limits?
- **Answer:** [`src/agent/llm.ts`](src/agent/llm.ts) wraps live `/mcp` tools using Vercel AI SDK (`generateText`, `tool`, `jsonSchema`, `maxSteps: 8`, `maxRetries: 1`, 18s abort timeout). In `auto` mode it prioritizes free tiers: Groq (`llama-3.3-70b-versatile`) → Gemini (`gemini-2.0-flash`, with schema sanitizer stripping `default`/`const`/array `type`) → OpenRouter `:free` → OpenAI → deterministic planner (`twiggy-mcp-planner-v1`). Fallback events set `fallback_used: true` and `fallback_reason` transparently in chat metadata.

## 5. Honest Trade-Offs & Next Steps
- **Database:** SQLite WAL keeps local dev, CI, tests, and evals instant and deterministic; production Postgres/Supabase DDL, GIN index, RLS policies (`supabase/schema.sql`), `pg` pool (`src/db/supabase.ts`), and seeder (`npm run seed:pg`) are shipped and ready. Next step with a live `DATABASE_URL`: migrate `commerce.ts`/`auth.ts` to async `pg` repository queries for multi-replica horizontal scaling.
- **Rate Limiting & Weather Cache:** In-memory (bounded to 5,000 IPs) keeps dependencies zero; Redis is the next step for multi-instance deployments.
- **Eval Coverage:** Deterministic offline evals prove **40/40 (0 violations, `$0`)** reproducibly on CI. With a live LLM key (`GROQ_API_KEY` / `GEMINI_API_KEY` / `OPENROUTER_API_KEY`), the exact same harness records live model latency, tokens, and USD cost.

## 6. Quick Live Demo Flow (2 Minutes)
1. Open the **Home** front page → click **Try Demo User**.
2. In **Chat**, show weather/time-of-day chips, mini cuisine pills, and run `"Order something spicy under ₹300 arriving in 30 minutes"` → expand the live MCP **Tool Trace**.
3. Open **Explore** → filter with cuisine photo cards → open a kitchen with `Injection Stripped` badge → click **Test Block** on an allergen dish to show the code-level refusal.
4. Open **Orders** → expand **Status Timeline** (`status_history`) → click **Reorder** to show guardrails re-running on past items.
5. Open **Safety** (`EvalInspector`) → show live `0` duplicate order IDs, expand any of the `8` stripped prompt injections (raw → sanitized), and mint a fresh `POST /api/eval/token` + `mcp.json`.
