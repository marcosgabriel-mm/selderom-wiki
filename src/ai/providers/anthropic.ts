import { AiError, safeFetch } from '../errors';
import { readSse } from '../sse';
import type { ChatProvider, ChatRequest, ChatResult, ModelInfo, ToolCall, Turn } from '../types';

const BASE = 'https://api.anthropic.com/v1';

const headers = (key: string) => ({
  'x-api-key': key,
  'anthropic-version': '2023-06-01',
  'anthropic-dangerous-direct-browser-access': 'true',
  'content-type': 'application/json',
});

type Block =
  | { type: 'text'; text: string }
  | { type: 'tool_use'; id: string; name: string; input: unknown }
  | { type: 'tool_result'; tool_use_id: string; content: string; is_error?: boolean };

export function toAnthropicMessages(turns: Turn[]): { role: 'user' | 'assistant'; content: string | Block[] }[] {
  const out: { role: 'user' | 'assistant'; content: string | Block[] }[] = [];
  for (const t of turns) {
    if (t.role === 'user') {
      out.push({ role: 'user', content: t.context ? `${t.context}\n\n${t.text}` : t.text });
    } else if (t.role === 'assistant') {
      const blocks: Block[] = [];
      if (t.text.trim()) blocks.push({ type: 'text', text: t.text });
      for (const c of t.toolCalls) blocks.push({ type: 'tool_use', id: c.id, name: c.name, input: c.args });
      if (blocks.length) out.push({ role: 'assistant', content: blocks });
    } else {
      out.push({
        role: 'user',
        content: t.results.map((r) => ({
          type: 'tool_result' as const,
          tool_use_id: r.callId,
          content: r.content,
          ...(r.isError ? { is_error: true } : {}),
        })),
      });
    }
  }
  return out;
}

export const anthropic: ChatProvider = {
  id: 'anthropic',
  label: 'Anthropic (Claude)',
  keyUrl: 'https://console.anthropic.com/settings/keys',
  keyHint: 'sk-ant-…',

  async listModels(key, signal): Promise<ModelInfo[]> {
    const res = await safeFetch(`${BASE}/models?limit=1000`, { headers: headers(key), signal }, 'a Anthropic');
    const j = await res.json();
    const data: { id: string; display_name?: string; created_at?: string }[] = j?.data ?? [];
    return data
      .filter((m) => typeof m.id === 'string' && m.id.startsWith('claude'))
      .map((m) => ({
        id: m.id,
        name: m.display_name || m.id,
        created: m.created_at ? Date.parse(m.created_at) || undefined : undefined,
      }));
  },

  pickDefaultModel(models) {
    const byNewest = [...models].sort((a, b) => (b.created ?? 0) - (a.created ?? 0));
    return (byNewest.find((m) => /sonnet/i.test(m.id)) ?? byNewest[0] ?? models[0])?.id ?? null;
  },

  async chat(req: ChatRequest): Promise<ChatResult> {
    const body: Record<string, unknown> = {
      model: req.model,
      max_tokens: 2048,
      system: req.system,
      messages: toAnthropicMessages(req.turns),
      tools: req.tools.map((t) => ({ name: t.name, description: t.description, input_schema: t.parameters })),
      stream: true,
    };
    if (!req.allowTools) body.tool_choice = { type: 'none' };

    const res = await safeFetch(
      `${BASE}/messages`,
      { method: 'POST', headers: headers(req.key), body: JSON.stringify(body), signal: req.signal },
      'a Anthropic',
    );

    let text = '';
    let truncated = false;
    const toolCalls: ToolCall[] = [];
    // índice do bloco -> acumulador de tool_use
    const open = new Map<number, { id: string; name: string; json: string }>();

    for await (const ev of readSse(res)) {
      let d: any;
      try {
        d = JSON.parse(ev.data);
      } catch {
        continue;
      }
      switch (d.type) {
        case 'content_block_start':
          if (d.content_block?.type === 'tool_use') {
            open.set(d.index, { id: d.content_block.id, name: d.content_block.name, json: '' });
          }
          break;
        case 'content_block_delta':
          if (d.delta?.type === 'text_delta') {
            text += d.delta.text;
            req.onText(d.delta.text);
          } else if (d.delta?.type === 'input_json_delta') {
            const o = open.get(d.index);
            if (o) o.json += d.delta.partial_json ?? '';
          }
          break;
        case 'content_block_stop': {
          const o = open.get(d.index);
          if (o) {
            open.delete(d.index);
            let args: Record<string, unknown> = {};
            try {
              args = o.json.trim() ? JSON.parse(o.json) : {};
            } catch {
              args = {};
            }
            const call = { id: o.id, name: o.name, args };
            toolCalls.push(call);
            req.onToolCall?.(call);
          }
          break;
        }
        case 'message_delta':
          if (d.delta?.stop_reason === 'max_tokens') truncated = true;
          break;
        case 'error':
          throw new AiError('http', `Anthropic: ${d.error?.message ?? 'erro no stream'}`);
      }
    }
    return { text, toolCalls, truncated };
  },
};
