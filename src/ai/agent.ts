import { AiError, isAbort } from './errors';
import { buildSystemPrompt } from './prompt';
import { TOOL_DEFS, type Toolkit } from './tools';
import type { ChatProvider, ToolCall, ToolResult, Turn } from './types';

export const MAX_TOOL_ROUNDS = 8;
const OMITTED = '[resultado omitido: o corte de spoiler mudou desde que foi lido; leia a nota de novo se precisar]';

/** Garante que toda chamada de ferramenta tenha resposta (senão a API do provedor recusa o histórico). */
export function sanitize(turns: Turn[]): Turn[] {
  const out: Turn[] = [];
  for (let i = 0; i < turns.length; i++) {
    const t = turns[i];
    if (t.role === 'assistant' && t.toolCalls.length) {
      const next = turns[i + 1];
      const answered =
        next?.role === 'tool' && t.toolCalls.every((c) => next.results.some((r) => r.callId === c.id));
      if (!answered) {
        if (t.text.trim()) out.push({ ...t, toolCalls: [] });
        continue;
      }
    }
    if (t.role === 'tool') {
      const prev = out[out.length - 1];
      if (!(prev?.role === 'assistant' && prev.toolCalls.length)) continue;
    }
    out.push(t);
  }
  return out;
}

/** Esconde leituras feitas com um corte mais permissivo que o atual. */
function redact(turns: Turn[], cutoff: number | null): Turn[] {
  if (cutoff === null) return turns;
  return turns.map((t) =>
    t.role === 'tool'
      ? {
          ...t,
          results: t.results.map((r) =>
            r.cutoff === null || r.cutoff > cutoff ? { ...r, content: OMITTED } : r,
          ),
        }
      : t,
  );
}

export interface RunParams {
  provider: ChatProvider;
  key: string;
  model: string;
  toolkit: Toolkit;
  /** histórico já com a nova mensagem do usuário no fim */
  turns: Turn[];
  signal: AbortSignal;
  /** chamado a cada mudança com o histórico completo (novo array) */
  onTurns: (turns: Turn[]) => void;
}

/** Roda o laço de agente. Devolve o histórico final (mesmo em aborto/erro, com o que foi feito). */
export async function runAgent(p: RunParams): Promise<{ turns: Turn[]; error?: AiError | Error }> {
  const { provider, toolkit, signal } = p;
  let turns = p.turns;
  const emit = () => p.onTurns([...turns]);
  const idx = await toolkit.loadIndex();

  try {
    for (let round = 0; round <= MAX_TOOL_ROUNDS; round++) {
      const cutoff = toolkit.getCutoff();
      const system = buildSystemPrompt({ cutoff, maxSession: idx.maxSession });
      const allowTools = round < MAX_TOOL_ROUNDS;

      const live: Extract<Turn, { role: 'assistant' }> = { role: 'assistant', text: '', toolCalls: [] };
      turns = [...turns, live];
      emit();

      const res = await provider.chat({
        key: p.key,
        model: p.model,
        system,
        turns: redact(sanitize(turns.slice(0, -1)), cutoff),
        tools: TOOL_DEFS,
        allowTools,
        signal,
        onText: (d) => {
          live.text += d;
          emit();
        },
        onToolCall: (c) => {
          live.toolCalls = [...live.toolCalls, c];
          emit();
        },
      });

      live.text = res.text;
      live.toolCalls = res.toolCalls;
      if (res.truncated) live.truncated = true;

      if (!res.toolCalls.length || !allowTools) {
        live.toolCalls = [];
        emit();
        return { turns };
      }
      emit();

      const results: ToolResult[] = await Promise.all(
        res.toolCalls.map(async (c: ToolCall): Promise<ToolResult> => {
          const at = toolkit.getCutoff();
          try {
            return { callId: c.id, name: c.name, content: await toolkit.execute(c.name, c.args), cutoff: at };
          } catch (e) {
            return { callId: c.id, name: c.name, content: `Erro: ${(e as Error).message}`, isError: true, cutoff: at };
          }
        }),
      );
      if (signal.aborted) throw new AiError('aborted', 'Cancelado.');
      turns = [...turns, { role: 'tool', results }];
      emit();
    }
    return { turns };
  } catch (e) {
    turns = sanitize(turns).filter((t) => !(t.role === 'assistant' && !t.text.trim() && !t.toolCalls.length));
    emit();
    if (isAbort(e) || signal.aborted) return { turns };
    return { turns, error: e as Error };
  }
}
