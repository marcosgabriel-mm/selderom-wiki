import { useEffect, useRef, useState } from 'react';
import { OAUTH_REMEMBER, OAUTH_VERIFIER, saveConnection } from './keystore';
import { exchangeOpenRouterCode } from './oauth';

// o `code` só vale uma vez: guarda a promessa para sobreviver ao StrictMode
const inflight = new Map<string, Promise<string>>();

export default function OpenRouterCallback() {
  const [error, setError] = useState<string | null>(null);
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const params = new URLSearchParams(location.search);
    const code = params.get('code');
    if (!code) {
      setError(params.get('error') ? 'O login no OpenRouter foi cancelado.' : 'Faltou o código de login na URL.');
      return;
    }
    let p = inflight.get(code);
    if (!p) {
      p = exchangeOpenRouterCode(code);
      inflight.set(code, p);
    }
    p.then((key) => {
      const remember = sessionStorage.getItem(OAUTH_REMEMBER) === '1';
      sessionStorage.removeItem(OAUTH_VERIFIER);
      sessionStorage.removeItem(OAUTH_REMEMBER);
      saveConnection({ provider: 'openrouter', key, model: null }, remember);
      location.replace('/wiki?ia=1');
    }).catch((e: Error) => setError(e.message));
  }, []);

  return (
    <div
      style={{
        minHeight: '100vh',
        display: 'grid',
        placeItems: 'center',
        background: 'var(--ink)',
        color: 'var(--bone)',
        fontFamily: 'var(--font-ui)',
        padding: 24,
        textAlign: 'center',
      }}
    >
      {error ? (
        <div style={{ maxWidth: 420 }}>
          <h1 style={{ fontFamily: 'var(--font-display)', fontWeight: 500, margin: '0 0 12px' }}>Não deu para entrar</h1>
          <p style={{ color: 'var(--bone-dim)', lineHeight: 1.5 }}>{error}</p>
          <a href="/wiki?ia=1" style={{ color: 'var(--soul)' }}>
            Voltar ao wiki
          </a>
        </div>
      ) : (
        <p style={{ color: 'var(--bone-dim)' }} role="status">
          Conectando ao OpenRouter…
        </p>
      )}
    </div>
  );
}
