import { OAUTH_REMEMBER, OAUTH_VERIFIER } from './keystore';

const CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-._~';

function randomVerifier(len = 64): string {
  const bytes = crypto.getRandomValues(new Uint8Array(len));
  return Array.from(bytes, (b) => CHARS[b % CHARS.length]).join('');
}

function base64url(buf: ArrayBuffer): string {
  let s = '';
  for (const b of new Uint8Array(buf)) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export async function challengeFor(verifier: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier));
  return base64url(digest);
}

/** Inicia o login OpenRouter (OAuth PKCE): redireciona o navegador. */
export async function startOpenRouterLogin(remember: boolean): Promise<void> {
  if (!crypto?.subtle) throw new Error('Este navegador não oferece criptografia segura (use HTTPS).');
  const verifier = randomVerifier();
  const challenge = await challengeFor(verifier);
  sessionStorage.setItem(OAUTH_VERIFIER, verifier);
  sessionStorage.setItem(OAUTH_REMEMBER, remember ? '1' : '0');
  const cb = encodeURIComponent(`${location.origin}/ia/callback`);
  location.assign(`https://openrouter.ai/auth?callback_url=${cb}&code_challenge=${challenge}&code_challenge_method=S256`);
}

/** Troca o `code` pela chave. */
export async function exchangeOpenRouterCode(code: string): Promise<string> {
  const verifier = sessionStorage.getItem(OAUTH_VERIFIER);
  if (!verifier) throw new Error('A sessão de login expirou. Volte ao wiki e tente entrar de novo.');
  let res: Response;
  try {
    res = await fetch('https://openrouter.ai/api/v1/auth/keys', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ code, code_verifier: verifier, code_challenge_method: 'S256' }),
    });
  } catch {
    throw new Error('Não consegui falar com o OpenRouter. Verifique sua conexão.');
  }
  if (!res.ok) {
    throw new Error(
      res.status === 403 || res.status === 400
        ? 'O código de login é inválido ou já foi usado. Tente entrar de novo.'
        : `O OpenRouter respondeu com erro ${res.status}.`,
    );
  }
  const j = await res.json();
  if (typeof j?.key !== 'string' || !j.key) throw new Error('O OpenRouter não devolveu uma chave.');
  return j.key;
}
