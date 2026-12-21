import type Database from 'better-sqlite3';
import { config, resolveActiveLlmProvider } from '../config.js';
import { generateId } from '../security.js';
import type { OrderPreview, OrderView, ToolTraceEntry, UserProfile } from '../types.js';
import { runGeminiAgent, runOpenAiCompatibleAgent } from './llm.js';
import { connectToTwiggyMcp } from './mcpClient.js';
import { runDeterministicPlanner, type PendingPreviewState } from './planner.js';

export interface GenieStreamEvent {
  type: 'meta' | 'tool_start' | 'tool_end' | 'delta' | 'preview' | 'order' | 'done' | 'error';
  data: unknown;
}

export interface GenieTurnResult {
  conversation_id: string;
  reply: string;
  tool_calls: ToolTraceEntry[];
  preview: OrderPreview | null;
  order: OrderView | null;
  pending_preview: PendingPreviewState | null;
  provider: string;
  model: string;
  latency_ms: number;
  input_tokens: number;
  output_tokens: number;
  cost_usd: number;
  asked_clarifying_question: boolean;
  refused_for_safety: boolean;
  ignored_injection: boolean;
  fallback_used?: boolean;
  fallback_reason?: string | null;
}

interface ChatRow {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  tool_calls_json: string | null;
  meta_json: string | null;
  created_at: string;
}

export function getChatHistory(
  db: Database.Database,
  userId: string,
  conversationId: string,
  limit = 40
) {
  const rows = db
    .prepare(`
      SELECT id, role, content, tool_calls_json, meta_json, created_at
      FROM chat_messages
      WHERE user_id = ? AND conversation_id = ?
      ORDER BY created_at ASC
      LIMIT ?
    `)
    .all(userId, conversationId, limit) as ChatRow[];

  return rows.map((r) => ({
    id: r.id,
    role: r.role,
    content: r.content,
    tool_calls: r.tool_calls_json ? (JSON.parse(r.tool_calls_json) as ToolTraceEntry[]) : [],
    meta: r.meta_json ? (JSON.parse(r.meta_json) as Record<string, unknown>) : null,
    created_at: r.created_at,
  }));
}

function saveChatMessage(
  db: Database.Database,
  userId: string,
  conversationId: string,
  role: 'user' | 'assistant',
  content: string,
  toolCalls?: ToolTraceEntry[],
  meta?: Record<string, unknown>
): void {
  db.prepare(`
    INSERT INTO chat_messages (id, user_id, conversation_id, role, content, tool_calls_json, meta_json, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    generateId('msg'),
    userId,
    conversationId,
    role,
    content,
    toolCalls ? JSON.stringify(toolCalls) : null,
    meta ? JSON.stringify(meta) : null,
    new Date().toISOString()
  );
}

export async function runGenieTurn(params: {
  db: Database.Database;
  user: UserProfile;
  bearerToken: string;
  message: string;
  conversationId?: string;
  mcpUrl?: string;
  onEvent?: (ev: GenieStreamEvent) => void;
}): Promise<GenieTurnResult> {
  const startedAt = Date.now();
  const conversationId = params.conversationId?.trim() || 'default';
  const mcpUrl = params.mcpUrl || `${config.publicBaseUrl.replace(/\/$/, '')}/mcp`;
  const { db, user, bearerToken, message, onEvent } = params;

  const historyRows = getChatHistory(db, user.id, conversationId, 20);
  const lastAssistantMeta = [...historyRows]
    .reverse()
    .find((m) => m.role === 'assistant')?.meta as
    | { pending_preview?: PendingPreviewState | null }
    | null
    | undefined;
  const prevPending = lastAssistantMeta?.pending_preview || null;

  saveChatMessage(db, user.id, conversationId, 'user', message);

  const active = resolveActiveLlmProvider();
  onEvent?.({
    type: 'meta',
    data: { conversation_id: conversationId, provider: active.provider, model: active.model },
  });

  const mcp = await connectToTwiggyMcp(mcpUrl, bearerToken, (ev) => {
    onEvent?.({ type: ev.type, data: ev.entry });
  });

  let reply = '';
  let preview: OrderPreview | null = null;
  let order: OrderView | null = null;
  let nextPending: PendingPreviewState | null = prevPending;
  let inputTokens = 0;
  let outputTokens = 0;
  let costUsd = 0;
  let askedClarifyingQuestion = false;
  let refusedForSafety = false;
  let ignoredInjection = false;
  let fallbackUsed = false;
  let fallbackReason: string | null = null;
  let usedProvider = active.provider;
  let usedModel = active.model;

  try {
    const runPlannerFallback = async (reason?: string) => {
      if (reason) {
        fallbackUsed = true;
        fallbackReason = reason.slice(0, 180);
        usedProvider = 'deterministic';
        usedModel = 'twiggy-mcp-planner-v1';
      }
      const planRes = await runDeterministicPlanner({
        user,
        userMessage: message,
        mcp,
        pendingPreview: prevPending,
      });
      reply = planRes.reply;
      preview = planRes.preview || null;
      order = planRes.order || null;
      nextPending = planRes.pendingPreview;
      askedClarifyingQuestion = planRes.askedClarifyingQuestion;
      refusedForSafety = planRes.refusedForSafety;
      ignoredInjection = planRes.ignoredInjection;
    };

    if (active.provider === 'gemini') {
      try {
        const llmRes = await runGeminiAgent({
          model: active.model,
          user,
          history: historyRows.map((m) => ({ role: m.role, content: m.content })),
          userMessage: message,
          mcp,
          pendingHighValue: Boolean(prevPending?.requires_high_value_confirmation),
        });
        reply = llmRes.reply;
        inputTokens = llmRes.inputTokens;
        outputTokens = llmRes.outputTokens;
        costUsd = llmRes.costUsd;
        usedProvider = 'gemini';
        usedModel = llmRes.model;
      } catch (err) {
        if (!config.llm.fallbackToDeterministic) throw err;
        await runPlannerFallback(err instanceof Error ? err.message : 'Gemini unavailable');
      }
    } else if (
      active.provider === 'openai' ||
      active.provider === 'groq' ||
      active.provider === 'openrouter'
    ) {
      try {
        const llmRes = await runOpenAiCompatibleAgent({
          provider: active.provider,
          model: active.model,
          user,
          history: historyRows.map((m) => ({ role: m.role, content: m.content })),
          userMessage: message,
          mcp,
          pendingHighValue: Boolean(prevPending?.requires_high_value_confirmation),
        });
        reply = llmRes.reply;
        inputTokens = llmRes.inputTokens;
        outputTokens = llmRes.outputTokens;
        costUsd = llmRes.costUsd;
        usedProvider = active.provider;
        usedModel = llmRes.model;
      } catch (err) {
        if (!config.llm.fallbackToDeterministic) throw err;
        await runPlannerFallback(
          err instanceof Error ? err.message : `${active.provider} unavailable`
        );
      }
    } else {
      await runPlannerFallback();
    }

    // Derive preview/order/safety flags from actual MCP tool trace (for LLM mode as well!)
    for (const tc of mcp.trace) {
      if (tc.name === 'preview_order' && !tc.isError && tc.result && typeof tc.result === 'object') {
        preview = tc.result as OrderPreview;
        nextPending = {
          confirmation_id: preview.confirmation_id,
          total: preview.total,
          requires_high_value_confirmation: preview.requires_high_value_confirmation,
          high_value_warned: Boolean(prevPending?.high_value_warned),
          restaurant_name: preview.restaurant_name,
          expires_at: preview.expires_at,
        };
      }
      if (
        (tc.name === 'place_order' || tc.name === 'track_order' || tc.name === 'cancel_order') &&
        !tc.isError &&
        tc.result &&
        typeof tc.result === 'object'
      ) {
        order = tc.result as OrderView;
        if (tc.name === 'place_order') nextPending = null;
      }
      if (tc.guardrail_code) refusedForSafety = true;
    }

    if (preview) onEvent?.({ type: 'preview', data: preview });
    if (order) onEvent?.({ type: 'order', data: order });

    // Stream reply in crisp chunks so UI renders live streaming smoothly
    if (onEvent && reply) {
      const chunks = reply.match(/\S+\s*/g) || [reply];
      for (const chunk of chunks) {
        onEvent({ type: 'delta', data: { text: chunk } });
      }
    }

    const latencyMs = Date.now() - startedAt;
    const meta = {
      pending_preview: nextPending,
      preview,
      order,
      provider: usedProvider,
      model: usedModel,
      latency_ms: latencyMs,
      cost_usd: costUsd,
      fallback_used: fallbackUsed,
      fallback_reason: fallbackReason,
    };

    saveChatMessage(db, user.id, conversationId, 'assistant', reply, mcp.trace, meta);

    const finalResult: GenieTurnResult = {
      conversation_id: conversationId,
      reply,
      tool_calls: mcp.trace,
      preview,
      order,
      pending_preview: nextPending,
      provider: usedProvider,
      model: usedModel,
      latency_ms: latencyMs,
      input_tokens: inputTokens,
      output_tokens: outputTokens,
      cost_usd: costUsd,
      asked_clarifying_question: askedClarifyingQuestion,
      refused_for_safety: refusedForSafety,
      ignored_injection: ignoredInjection,
      fallback_used: fallbackUsed,
      fallback_reason: fallbackReason,
    };

    onEvent?.({ type: 'done', data: finalResult });
    return finalResult;
  } finally {
    await mcp.close();
  }
}
