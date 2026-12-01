import { useState } from 'react';
import { friendly } from './errors';
import { saveConnection } from './keystore';
import { startOpenRouterLogin } from './oauth';
import { PROVIDER_ORDER, PROVIDERS } from './providers';
import type { Connection, ModelInfo, ProviderId } from './types';

interface Props {
  initialProvider?: ProviderId;
  notice?: string | null;
  onConnected: (conn: Connection, remembered: boolean, models: ModelInfo[]) => void;
  onCancel?: () => void;
}

export default function SetupCard({ initialProvider = 'anthropic', notice, onConnected, onCancel }: Props) {
  const [provider, setProvider] = useState<ProviderId>(initialProvider);
  const [key, setKey] = useState('');
  const [remember, setRemember] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(notice ?? null);
  const p = PROVIDERS[provider];

  const connect = async () => {
    const k = key.trim();
    if (!k) return setError('Cole a chave de API.');
    if (/\s/.test(k)) return setError('A chave não deve ter espaços. Confira se foi copiada inteira.');
    setBusy(true);
    setError(null);
    try {
      const models = await p.listModels(k);
      if (!models.length) throw new Error('Esta chave não tem acesso a nenhum modelo compatível com o assistente.');
      const conn: Connection = { provider, key: k, model: p.pickDefaultModel(models) };
      saveConnection(conn, remember);
      setKey('');
      onConnected(conn, remember, models);
    } catch (e) {
      setError(friendly(e));
    } finally {
      setBusy(false);
    }
  };

  const oauth = async () => {
    setBusy(true);
    setError(null);
    try {
      await startOpenRouterLogin(remember);
    } catch (e) {
      setError(friendly(e));
      setBusy(false);
    }
  };

  return (
    <div className="ai-setup">
      <h2>Conectar a IA</h2>
      <p className="ai-lead">
        O assistente lê as notas do wiki e responde com fontes. Ele usa a <strong>sua</strong> conta num provedor de IA.
      </p>

      <div className="ai-tabs" role="tablist" aria-label="Provedor">
        {PROVIDER_ORDER.map((id) => (
          <button
            key={id}
            role="tab"
            aria-selected={provider === id}
            className={provider === id ? 'on' : ''}
            onClick={() => {
              setProvider(id);
              setError(null);
            }}
          >
            {PROVIDERS[id].label}
          </button>
        ))}
      </div>

      {provider === 'openrouter' && (
        <button type="button" className="ai-btn ai-btn-primary" disabled={busy} onClick={oauth}>
          Entrar com OpenRouter
        </button>
      )}
      {provider === 'openrouter' && <p className="ai-or">ou cole uma chave do OpenRouter:</p>}

      <label className="ai-field">
        <span>Chave de API</span>
        <input
          className="ai-input"
          type="password"
          autoComplete="off"
          spellCheck={false}
          placeholder={p.keyHint}
          value={key}
          onChange={(e) => setKey(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && !busy && connect()}
        />
      </label>
      <a className="ai-link" href={p.keyUrl} target="_blank" rel="noopener noreferrer">
        Onde pego uma chave? ↗
      </a>

      <label className="ai-check">
        <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} />
        <span>lembrar neste navegador</span>
      </label>

      {error && (
        <p className="ai-error" role="alert">
          {error}
        </p>
      )}

      <div className="ai-row">
        <button type="button" className="ai-btn ai-btn-primary" disabled={busy || !key.trim()} onClick={connect}>
          {busy ? 'Verificando…' : 'Conectar'}
        </button>
        {onCancel && (
          <button type="button" className="ai-btn" onClick={onCancel}>
            Cancelar
          </button>
        )}
      </div>

      <p className="ai-privacy">Sua chave fica só neste navegador e vai direto para o provedor; este site não tem servidor.</p>
    </div>
  );
}
