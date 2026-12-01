import { AiError, safeFetch } from '../errors';
import type { ChatProvider, ChatRequest, ChatResult, ModelInfo, ToolCall, Turn } from '../types';

const BASE = 'https://generativelanguage.googleapis.com/v1beta';

// chave no header (x-goog-api-key), não na URL
const headers = (key: string) => ({ 'x-goog-api-key': key, 'content-type': 'application/json' });

interface GPart {
  text?: string;
  functionCall?: { name: string; args?: Record<string, unknown>; id?: string };
  functionResponse?: { name: string; response: Record<string, unknown> };
  [k: string]: unknown;
}

export function toGeminiContents(turns: Turn[]): { role: 'user' | 'model'; parts: GPart[] }[] {
  const out: { role: 'user' | 'model'; parts: GPart[] }[] = [];
  for (const t of turns) {
    if (t.role === 'user') {
      out.push({ role: 'user', parts: [{ text: t.context ? `${t.context}\n\n${t.text}` : t.text }] });
    } else if (t.role === 'assistant') {
      const parts: GPart[] = [];
      if (t.text.trim()) parts.push({ text: t.text });
      for (const c of t.toolCalls) {
        // a parte crua preserva thoughtSignature, exigida por modelos com "thinking"
        parts.push((c.raw as GPart) ?? { functionCall: { name: c.name, args: c.args } });
      }
      if (parts.length) out.push({ role: 'model', parts });
    } else {
      out.push({
        role: 'user',
        parts: t.results.map((r) => ({
          functionResponse: { name: r.name, response: r.isError ? { error: r.content } : { result: r.content } },
        })),
      });
    }
  }
  return out;
}

const version = (id: string) => parseFloat(/gemini-(\d+(?:\.\d+)?)/.exec(id)?.[1] ?? '0');

export const gemini: ChatProvider = {
  id: 'gemini',
  label: 'Google Gemini',
  keyUrl: 'https://aistudio.google.com/apikey',
  keyHint: 'AIza…',

  async listModels(key, signal): Promise<ModelInfo[]> {
    const res = await safeFetch(`${BASE}/models?pageSize=1000`, { headers: headers(key), signal }, 'o Gemini');
    const j = await res.json();
    const data: { name: string; displayName?: string; supportedGenerationMethods?: string[] }[] = j?.models ?? [];
    return data
      .filter(
        (m) =>
          m.supportedGenerationMethods?.includes('generateContent') &&
          /^models\/gemini/.test(m.name) &&
          !/(tts|image|embedding|live|audio|robotics|computer-use)/.test(m.name),
      )
      .map((m) => ({ id: m.name.replace(/^models\//, ''), name: m.displayName || m.name }))
      .sort((a, b) => version(b.id) - version(a.id) || a.id.localeCompare(b.id));
  },

  pickDefaultModel(models) {
    const flash = models.filter((m) => /flash/.test(m.id) && !/lite/.test(m.id));
    const stable = flash.filter((m) => !/preview|exp/.test(m.id));
    return (stable[0] ?? flash[0] ?? models[0])?.id ?? null;
  },

  async chat(req: ChatRequest): Promise<ChatResult> {
    const body: Record<string, unknown> = {
      systemInstruction: { parts: [{ text: req.system }] },
      contents: toGeminiContents(req.turns),
      tools: [
        {
          functionDeclarations: req.tools.map((t) => ({
            name: t.name,
            description: t.description,
            parameters: t.parameters,
          })),
        },
      ],
      generationConfig: { maxOutputTokens: 4096 },
    };
    if (!req.allowTools) body.toolConfig = { functionCallingConfig: { mode: 'NONE' } };

    const res = await safeFetch(
      `${BASE}/models/${encodeURIComponent(req.model)}:generateContent`,
      { method: 'POST', headers: headers(req.key), body: JSON.stringify(body), signal: req.signal },
      'o Gemini',
    );
    const j = await res.json();
    const cand = j?.candidates?.[0];
    if (!cand) {
      const why = j?.promptFeedback?.blockReason;
      throw new AiError('http', `O Gemini não devolveu resposta${why ? ` (bloqueio: ${why})` : ''}.`);
    }

    let text = '';
    const toolCalls: ToolCall[] = [];
    for (const part of (cand.content?.parts ?? []) as GPart[]) {
      if (part.functionCall) {
        const fc = part.functionCall;
        toolCalls.push({
          id: fc.id || `call_${toolCalls.length}_${Math.random().toString(36).slice(2, 8)}`,
          name: fc.name,
          args: fc.args ?? {},
          raw: part,
        });
      } else if (typeof part.text === 'string' && !part.thought) {
        text += part.text;
      }
    }
    if (text) req.onText(text);
    for (const c of toolCalls) req.onToolCall?.(c);
    return { text, toolCalls, truncated: cand.finishReason === 'MAX_TOKENS' };
  },
};
