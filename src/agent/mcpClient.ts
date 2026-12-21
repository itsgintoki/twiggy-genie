import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { generateId } from '../security.js';
import type { ToolTraceEntry } from '../types.js';

export interface McpToolDefinition {
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
}

export interface ConnectedMcpSession {
  tools: McpToolDefinition[];
  trace: ToolTraceEntry[];
  callTool: (name: string, args?: Record<string, unknown>) => Promise<{
    data: unknown;
    isError: boolean;
    guardrailCode?: string;
    rawText: string;
  }>;
  close: () => Promise<void>;
}

export async function connectToTwiggyMcp(
  mcpUrl: string,
  bearerToken: string,
  onEvent?: (event: { type: 'tool_start' | 'tool_end'; entry: Partial<ToolTraceEntry> }) => void
): Promise<ConnectedMcpSession> {
  const transport = new StreamableHTTPClientTransport(new URL(mcpUrl), {
    requestInit: {
      headers: {
        Authorization: `Bearer ${bearerToken}`,
      },
    },
  });

  const client = new Client(
    { name: 'twiggy-genie-agent', version: '1.0.0' },
    { capabilities: {} }
  );

  await client.connect(transport);
  const listed = await client.listTools();
  const tools: McpToolDefinition[] = listed.tools.map((t) => ({
    name: t.name,
    description: t.description || '',
    inputSchema: (t.inputSchema || { type: 'object', properties: {} }) as Record<string, unknown>,
  }));

  const trace: ToolTraceEntry[] = [];

  async function callTool(name: string, args: Record<string, unknown> = {}) {
    const id = generateId('tc');
    const start = Date.now();
    onEvent?.({ type: 'tool_start', entry: { id, name, args } });

    const res = await client.callTool({ name, arguments: args });
    const duration_ms = Date.now() - start;

    const textPart = Array.isArray(res.content)
      ? res.content.find((c): c is { type: 'text'; text: string } => c.type === 'text')
      : undefined;
    const rawText = textPart?.text || '';

    let parsed: unknown = rawText;
    if (res.structuredContent !== undefined) {
      parsed = res.structuredContent;
    } else if (rawText) {
      try {
        parsed = JSON.parse(rawText);
      } catch {
        parsed = rawText;
      }
    }

    const isError = Boolean(res.isError);
    const guardrailCode =
      isError && parsed && typeof parsed === 'object' && 'code' in parsed
        ? String((parsed as { code: unknown }).code)
        : undefined;

    const entry: ToolTraceEntry = {
      id,
      name,
      args,
      result: parsed,
      isError,
      duration_ms,
      guardrail_code: guardrailCode,
    };
    trace.push(entry);
    onEvent?.({ type: 'tool_end', entry });

    return { data: parsed, isError, guardrailCode, rawText };
  }

  return {
    tools,
    trace,
    callTool,
    close: async () => {
      await client.close().catch(() => {});
    },
  };
}
