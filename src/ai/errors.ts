export type AiErrorKind = 'auth' | 'rate' | 'network' | 'http' | 'aborted' | 'format';

export class AiError extends Error {
  kind: AiErrorKind;
  status?: number;
  constructor(kind: AiErrorKind, message: string, status?: number) {
    super(message);
    this.name = 'AiError';
    this.kind = kind;
    this.status = status;
  }
}

export function isAbort(e: unknown): boolean {
  return (
    (e instanceof DOMException && e.name === 'AbortError') ||
    (e instanceof Error && e.name === 'AbortError') ||
    (e instanceof AiError && e.kind === 'aborted')
  );
}

/** Texto curto (sem eco da chave) extraído do corpo de erro do provedor. */
async function readDetail(res: Response): Promise<string> {
  try {
    const raw = await res.text();
    try {
      const j = JSON.parse(raw);
      const msg = j?.error?.message ?? j?.error ?? j?.message;
      if (typeof msg === 'string') return msg.slice(0, 240);
    } catch {
      /* corpo não é JSON */
    }
    return raw.slice(0, 160);
  } catch {
    return '';
  }
}

export async function httpError(res: Response, provider: string): Promise<AiError> {
  const detail = await readDetail(res);
  const s = res.status;
  if (s === 401 || s === 403 || (s === 400 && /api key|api_key|invalid.*key|key.*invalid/i.test(detail))) {
    return new AiError('auth', 'Chave inválida ou sem permissão. Confira se ela foi copiada inteira.', s);
  }
  if (s === 429) {
    return new AiError('rate', 'Limite de uso ou cota esgotada neste provedor. Espere um pouco ou confira seu plano.', s);
  }
  if (s === 402) {
    return new AiError('rate', 'Sem créditos neste provedor. Confira o saldo da sua conta.', s);
  }
  return new AiError('http', `${provider} respondeu com erro ${s}${detail ? `: ${detail}` : ''}`, s);
}

/** fetch que traduz falha de rede/CORS e aborto em AiError. */
export async function safeFetch(input: string, init: RequestInit, provider: string): Promise<Response> {
  let res: Response;
  try {
    res = await fetch(input, init);
  } catch (e) {
    if (isAbort(e)) throw new AiError('aborted', 'Cancelado.');
    throw new AiError(
      'network',
      `Não consegui falar com ${provider}. Verifique sua conexão; extensões de bloqueio ou o próprio provedor podem estar barrando o acesso do navegador (CORS).`,
    );
  }
  if (!res.ok) throw await httpError(res, provider);
  return res;
}

export function friendly(e: unknown): string {
  if (e instanceof AiError) return e.message;
  if (e instanceof Error) return e.message;
  return 'Algo deu errado.';
}
