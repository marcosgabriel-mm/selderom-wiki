import type { Connection, ProviderId, Turn } from './types';

/** Tudo fica só no navegador: a chave nunca é enviada a nenhum lugar além do provedor escolhido. */
const CONN = 'selderom:ai:conn';
const CHAT = 'selderom:ai:chat';
export const OAUTH_VERIFIER = 'selderom:ai:or-verifier';
export const OAUTH_REMEMBER = 'selderom:ai:or-remember';

const PROVIDERS: ProviderId[] = ['anthropic', 'openai', 'gemini', 'openrouter'];

function safe<T>(fn: () => T): T | undefined {
  try {
    return fn();
  } catch {
    return undefined;
  }
}

export function loadConnection(): { conn: Connection; remembered: boolean } | null {
  for (const [store, remembered] of [
    [localStorage, true],
    [sessionStorage, false],
  ] as const) {
    const raw = safe(() => store.getItem(CONN));
    if (!raw) continue;
    try {
      const c = JSON.parse(raw);
      if (PROVIDERS.includes(c.provider) && typeof c.key === 'string' && c.key) {
        return { conn: { provider: c.provider, key: c.key, model: typeof c.model === 'string' ? c.model : null }, remembered };
      }
    } catch {
      /* ignora */
    }
  }
  return null;
}

export function saveConnection(conn: Connection, remember: boolean): void {
  clearConnection();
  safe(() => (remember ? localStorage : sessionStorage).setItem(CONN, JSON.stringify(conn)));
}

export function clearConnection(): void {
  safe(() => localStorage.removeItem(CONN));
  safe(() => sessionStorage.removeItem(CONN));
}

/** sk-…abcd */
export function maskKey(key: string): string {
  if (key.length <= 8) return '••••';
  return `${key.slice(0, 3)}…${key.slice(-4)}`;
}

/* ---- conversa (só sessionStorage; nunca contém a chave) ---- */

export function loadChat(): Turn[] {
  const raw = safe(() => sessionStorage.getItem(CHAT));
  if (!raw) return [];
  try {
    const t = JSON.parse(raw);
    return Array.isArray(t) ? (t as Turn[]) : [];
  } catch {
    return [];
  }
}

export function saveChat(turns: Turn[]): void {
  if (!turns.length) {
    safe(() => sessionStorage.removeItem(CHAT));
    return;
  }
  try {
    sessionStorage.setItem(CHAT, JSON.stringify(turns));
  } catch {
    // cota estourada: guarda sem o conteúdo das leituras antigas
    const slim = turns.map((t) =>
      t.role === 'tool' ? { ...t, results: t.results.map((r) => ({ ...r, content: r.content.slice(0, 400) })) } : t,
    );
    safe(() => sessionStorage.setItem(CHAT, JSON.stringify(slim)));
  }
}
