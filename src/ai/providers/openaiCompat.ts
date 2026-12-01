import { AiError, safeFetch } from '../errors';
import { readSse } from '../sse';
import type { ChatRequest, ChatResult, ToolCall, Turn } from '../types';

export function toOpenAiMessages(system: string, turns: Turn[]): unknown[] {
  const out: unknown[] = [{ role: 'system', content: system }];
  for (const t of turns) {
    if (t.role === 'user') {
      out.push({ role: 'user', content: t.context ? `${t.context}\n\n${t.text}` : t.text });
    } else if (t.role === 'assistant') {
      if (!t.text.trim() && !t.toolCalls.length) continue;
      out.push({
        role: 'assistant',
        content: t.text || null,
        ...(t.toolCalls.length
          ? {
              tool_calls: t.toolCalls.map((c) => ({
                id: c.id,
                type: 'function',
                function: { name: c.name, arguments: JSON.stringify(c.args) },
              })),
            }
          : {}),
      });
    } else {
      for (const r of t.results) out.push({ role: 'tool', tool_call_id: r.callId, content: r.content });
    }
  }
  return out;
}

interface CompatOptions {
  url: string;
  providerName: string;
  extraHeaders?: Record<string, string>;
  /** OpenAI novo exige max_completion_tokens; OpenRouter aceita max_tokens */
  maxTokensField: 'max_tokens' | 'max_completion_tokens';
  maxTokens: number;
}

/** Chat Completions com streaming + acúmulo de tool_calls (OpenAI e OpenRouter). */
export async function chatCompletions(req: ChatRequest, o: CompatOptions): Promise<ChatResult> {
  const body: Record<string, unknown> = {
    model: req.model,
    messages: toOpenAiMessages(req.system, req.turns),
    tools: req.tools.map((t) => ({
      type: 'function',
      function: { name: t.name, description: t.description, parameters: t.parameters },
    })),
    stream: true,
    [o.maxTokensField]: o.maxTokens,
  };
  if (!req.allowTools) body.tool_choice = 'none';

  const res = await safeFetch(
    o.url,
    {
      method: 'POST',
      headers: { Authorization: `Bearer ${req.key}`, 'content-type': 'application/json', ...o.extraHeaders },
      body: JSON.stringify(body),
      signal: req.signal,
    },
    o.providerName,
  );

  let text = '';
  let truncated = false;
  const acc = new Map<number, { id: string; name: string; args: string }>();

  for await (const ev of readSse(res)) {
    if (ev.data === '[DONE]') break;
    let d: any;
    try {
      d = JSON.parse(ev.data);
    } catch {
      continue;
    }
    if (d.error) {
      throw new AiError('http', `${o.providerName}: ${d.error.message ?? 'erro no stream'}`);
    }
    const choice = d.choices?.[0];
    if (!choice) continue;
    const delta = choice.delta ?? {};
    if (typeof delta.content === 'string' && delta.content) {
      text += delta.content;
      req.onText(delta.content);
    }
    for (const tc of delta.tool_calls ?? []) {
      const i = tc.index ?? 0;
      const cur = acc.get(i) ?? { id: '', name: '', args: '' };
      if (tc.id) cur.id = tc.id;
      if (tc.function?.name) cur.name += tc.function.name;
      if (tc.function?.arguments) cur.args += tc.function.arguments;
      acc.set(i, cur);
    }
    if (choice.finish_reason === 'length') truncated = true;
  }

  const toolCalls: ToolCall[] = [...acc.entries()]
    .sort((a, b) => a[0] - b[0])
    .filter(([, c]) => c.name)
    .map(([i, c]) => {
      let args: Record<string, unknown> = {};
      try {
        args = c.args.trim() ? JSON.parse(c.args) : {};
      } catch {
        args = {};
      }
      return { id: c.id || `call_${i}_${Math.random().toString(36).slice(2, 8)}`, name: c.name, args };
    });
  for (const c of toolCalls) req.onToolCall?.(c);
  return { text, toolCalls, truncated };
}
