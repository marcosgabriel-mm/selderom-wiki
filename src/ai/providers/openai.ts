import { safeFetch } from '../errors';
import type { ChatProvider, ModelInfo } from '../types';
import { chatCompletions } from './openaiCompat';

const BASE = 'https://api.openai.com/v1';
const CHAT_ID = /^(gpt-|o\d|chatgpt-)/;
const NOT_CHAT = /(audio|realtime|transcribe|tts|image|embedding|instruct|search|moderation|codex|whisper|dall|computer-use|deep-research|davinci|babbage)/;

const nat = (a: string, b: string) => b.localeCompare(a, 'en', { numeric: true });

export const openai: ChatProvider = {
  id: 'openai',
  label: 'OpenAI',
  keyUrl: 'https://platform.openai.com/api-keys',
  keyHint: 'sk-…',

  async listModels(key, signal): Promise<ModelInfo[]> {
    const res = await safeFetch(`${BASE}/models`, { headers: { Authorization: `Bearer ${key}` }, signal }, 'a OpenAI');
    const j = await res.json();
    const data: { id: string; created?: number }[] = j?.data ?? [];
    return data
      .filter((m) => CHAT_ID.test(m.id) && !NOT_CHAT.test(m.id))
      .map((m) => ({ id: m.id, name: m.id, created: m.created }))
      .sort((a, b) => nat(a.id, b.id));
  },

  pickDefaultModel(models) {
    const ids = models.map((m) => m.id);
    // "gpt-5-mini" / "gpt-4.1-mini": o mini mais novo, sem sufixo de data
    const mini = ids.filter((id) => /^gpt-[\d.]+-mini$/.test(id)).sort(nat)[0];
    return mini ?? ids.find((id) => /mini/.test(id)) ?? ids[0] ?? null;
  },

  chat: (req) =>
    chatCompletions(req, {
      url: `${BASE}/chat/completions`,
      providerName: 'a OpenAI',
      maxTokensField: 'max_completion_tokens',
      maxTokens: 4096,
    }),
};
