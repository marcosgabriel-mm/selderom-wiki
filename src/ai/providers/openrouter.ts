import { safeFetch } from '../errors';
import type { ChatProvider, ModelInfo } from '../types';
import { chatCompletions } from './openaiCompat';

const BASE = 'https://openrouter.ai/api/v1';

const extra = () => ({ 'HTTP-Referer': location.origin, 'X-Title': 'Selderom' });

export const openrouter: ChatProvider = {
  id: 'openrouter',
  label: 'OpenRouter',
  keyUrl: 'https://openrouter.ai/keys',
  keyHint: 'sk-or-…',

  async listModels(key, signal): Promise<ModelInfo[]> {
    // /models é público e não valida a chave; /auth/key valida (401 se inválida)
    await safeFetch(`${BASE}/auth/key`, { headers: { Authorization: `Bearer ${key}` }, signal }, 'o OpenRouter');
    const res = await safeFetch(`${BASE}/models`, { headers: { Authorization: `Bearer ${key}` }, signal }, 'o OpenRouter');
    const j = await res.json();
    const data: { id: string; name?: string; created?: number; supported_parameters?: string[] }[] = j?.data ?? [];
    return data
      .filter((m) => m.supported_parameters?.includes('tools'))
      .map((m) => ({ id: m.id, name: m.name || m.id, created: m.created }))
      .sort((a, b) => a.name.localeCompare(b.name, 'en'));
  },

  pickDefaultModel(models) {
    const newest = (re: RegExp) =>
      models.filter((m) => re.test(m.id)).sort((a, b) => (b.created ?? 0) - (a.created ?? 0))[0];
    return (
      (newest(/^anthropic\/claude[^/]*sonnet/i) ?? newest(/^google\/gemini[^/]*flash(?!.*lite)/i) ?? models[0])?.id ?? null
    );
  },

  chat: (req) =>
    chatCompletions(req, {
      url: `${BASE}/chat/completions`,
      providerName: 'o OpenRouter',
      extraHeaders: extra(),
      maxTokensField: 'max_tokens',
      maxTokens: 2048,
    }),
};
