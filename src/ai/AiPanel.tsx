import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSpoiler } from '../lib/spoiler';
import './ai.css';
import { runAgent } from './agent';
import { friendly } from './errors';
import { clearConnection, loadChat, loadConnection, maskKey, saveChat, saveConnection } from './keystore';
import { citedIds, renderMarkdown } from './markdown';
import ModelPicker from './ModelPicker';
import { PROVIDERS } from './providers';
import SetupCard from './SetupCard';
import { toolkit } from './tools';
import type { Connection, ModelInfo, ToolCall, Turn } from './types';

export interface AiPanelProps {
  /** nota aberta na aba ativa do wiki */
  currentNoteId: string | null;
  /** abre uma nota citada pela IA */
  onOpenNote: (id: string) => void;
  /** destaca no grafo as notas citadas */
  onHighlight: (ids: string[]) => void;
}

const STARTERS = [
  'Quem é a Sonata?',
  'O que sabemos do Aldebaran?',
  'Resuma a última sessão',
  'Quais personagens morreram?',
];

export default function AiPanel({ currentNoteId, onOpenNote, onHighlight }: AiPanelProps) {
  const initial = useMemo(() => loadConnection(), []);
  const [conn, setConn] = useState<Connection | null>(initial?.conn ?? null);
  const [remembered, setRemembered] = useState(initial?.remembered ?? false);
  const [models, setModels] = useState<ModelInfo[] | null>(null);
  const [modelsBusy, setModelsBusy] = useState(false);
  const [setup, setSetup] = useState<{ notice: string | null; cancellable: boolean } | null>(
    initial ? null : { notice: null, cancellable: false },
  );
  const [showSettings, setShowSettings] = useState(false);

  const [turns, setTurns] = useState<Turn[]>(() => loadChat());
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [indexReady, setIndexReady] = useState(false);

  const cutoff = useSpoiler((s) => s.cutoff);
  const abortRef = useRef<AbortController | null>(null);
  const logRef = useRef<HTMLDivElement>(null);
  const stick = useRef(true);
  const taRef = useRef<HTMLTextAreaElement>(null);

  /* índice (para títulos/ids nos chips) */
  useEffect(() => {
    toolkit.loadIndex().then(() => setIndexReady(true), () => setIndexReady(false));
  }, []);

  /* lista de modelos da conexão salva (também valida a chave) */
  const providerId = conn?.provider;
  const key = conn?.key;
  useEffect(() => {
    if (!providerId || !key) return;
    const ac = new AbortController();
    setModelsBusy(true);
    PROVIDERS[providerId]
      .listModels(key, ac.signal)
      .then((list) => {
        setModels(list);
        setConn((c) => {
          if (!c || c.provider !== providerId) return c;
          if (c.model && list.some((m) => m.id === c.model)) return c;
          const next = { ...c, model: PROVIDERS[providerId].pickDefaultModel(list) };
          saveConnection(next, remembered);
          return next;
        });
      })
      .catch((e) => {
        if (ac.signal.aborted) return;
        setSetup({ notice: friendly(e), cancellable: false });
      })
      .finally(() => !ac.signal.aborted && setModelsBusy(false));
    return () => ac.abort();
    // remembered só é lido ao regravar
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [providerId, key]);

  /* persistência e scroll */
  useEffect(() => {
    if (!busy) saveChat(turns);
  }, [turns, busy]);
  useEffect(() => {
    const el = logRef.current;
    if (el && stick.current) el.scrollTop = el.scrollHeight;
  }, [turns, error]);
  useEffect(() => () => abortRef.current?.abort(), []);

  const resolve = useCallback(
    (raw: string) => {
      const id = toolkit.resolveNoteId(raw);
      if (!id || !toolkit.isAllowed(id)) return null;
      return { id, title: toolkit.noteMeta(id)?.title ?? id };
    },
    // o índice entra como dependência para re-renderizar os chips quando carregar
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [indexReady, cutoff],
  );

  const send = async (raw: string) => {
    const text = raw.trim();
    if (!text || busy || !conn || !conn.model) return;
    setError(null);
    setInput('');
    if (taRef.current) taRef.current.style.height = '';
    stick.current = true;

    let context: string | undefined;
    if (currentNoteId) {
      try {
        await toolkit.loadIndex();
        const m = toolkit.noteMeta(currentNoteId);
        if (m && toolkit.isAllowed(m.id)) context = `Nota aberta: ${m.title} (${m.id})`;
      } catch {
        /* sem índice: segue sem contexto */
      }
    }

    const base: Turn[] = [...turns, { role: 'user', text, context }];
    setTurns(base);
    setBusy(true);
    const ac = new AbortController();
    abortRef.current = ac;

    const result = await runAgent({
      provider: PROVIDERS[conn.provider],
      key: conn.key,
      model: conn.model,
      toolkit,
      turns: base,
      signal: ac.signal,
      onTurns: setTurns,
    });
    abortRef.current = null;
    setTurns(result.turns);
    setBusy(false);

    if (result.error) {
      setError(friendly(result.error));
      return;
    }
    if (!ac.signal.aborted) {
      const answer = result.turns.slice(base.length).filter((t) => t.role === 'assistant');
      const ids = new Set<string>();
      for (const t of answer) if (t.role === 'assistant') for (const id of citedIds(t.text, resolve)) ids.add(id);
      onHighlight([...ids]);
    }
  };

  const stop = () => abortRef.current?.abort();

  const newChat = () => {
    abortRef.current?.abort();
    setTurns([]);
    saveChat([]);
    setError(null);
    onHighlight([]);
  };

  const forget = () => {
    abortRef.current?.abort();
    clearConnection();
    setConn(null);
    setModels(null);
    setShowSettings(false);
    setTurns([]);
    saveChat([]);
    setSetup({ notice: null, cancellable: false });
  };

  const onConnected = (c: Connection, rem: boolean, list: ModelInfo[]) => {
    if (conn && conn.provider !== c.provider) {
      setTurns([]);
      saveChat([]);
    }
    setConn(c);
    setRemembered(rem);
    setModels(list);
    setSetup(null);
    setShowSettings(false);
    setError(null);
  };

  const pickModel = (id: string) => {
    if (!conn) return;
    const next = { ...conn, model: id };
    setConn(next);
    saveConnection(next, remembered);
  };

  const onLogClick = (e: React.MouseEvent) => {
    const a = (e.target as HTMLElement).closest('a[data-note]');
    if (!a) return;
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
    e.preventDefault();
    const id = a.getAttribute('data-note');
    if (id) onOpenNote(id);
  };

  /* ---------------------------------------------------------------- render */

  if (setup || !conn) {
    return (
      <section className="ai-panel" aria-label="Assistente de IA">
        <SetupCard
          initialProvider={conn?.provider}
          notice={setup?.notice}
          onConnected={onConnected}
          onCancel={setup?.cancellable ? () => setSetup(null) : undefined}
        />
      </section>
    );
  }

  const answered = new Set<string>();
  for (const t of turns) if (t.role === 'tool') for (const r of t.results) answered.add(r.callId);
  const starters = currentNoteId ? [...STARTERS, 'Explique esta nota'] : STARTERS;
  const lastTurn = turns[turns.length - 1];
  const waiting = busy && (lastTurn?.role !== 'assistant' || (!lastTurn.text && !lastTurn.toolCalls.length));

  return (
    <section className="ai-panel" aria-label="Assistente de IA">
      <header className="ai-head">
        <div className="ai-head-title">
          <strong>Assistente</strong>
          <span className="ai-sub">só leitura</span>
        </div>
        <div className="ai-head-actions">
          <button type="button" className="ai-icon" onClick={newChat} disabled={!turns.length && !busy} title="Nova conversa" aria-label="Nova conversa">
            ＋
          </button>
          <button
            type="button"
            className={`ai-icon${showSettings ? ' on' : ''}`}
            onClick={() => setShowSettings((s) => !s)}
            title="Configurações"
            aria-label="Configurações"
            aria-expanded={showSettings}
          >
            ⚙
          </button>
        </div>
      </header>

      {showSettings && (
        <div className="ai-settings">
          <div className="ai-set-row">
            <span>Provedor</span>
            <b>{PROVIDERS[conn.provider].label}</b>
          </div>
          <div className="ai-set-row">
            <span>Chave</span>
            <code>{maskKey(conn.key)}</code>
          </div>
          <div className="ai-set-row ai-set-col">
            <span>Modelo</span>
            {models ? (
              <ModelPicker models={models} value={conn.model} onChange={pickModel} />
            ) : (
              <em className="ai-muted">{modelsBusy ? 'carregando modelos…' : 'sem lista de modelos'}</em>
            )}
          </div>
          <div className="ai-row">
            <button type="button" className="ai-btn" onClick={() => setSetup({ notice: null, cancellable: true })}>
              Trocar provedor
            </button>
            <button type="button" className="ai-btn ai-btn-danger" onClick={forget}>
              Esquecer chave
            </button>
          </div>
          <p className="ai-privacy">
            Sua chave fica só neste navegador e vai direto para o provedor; este site não tem servidor.
            {remembered ? ' Guardada neste navegador.' : ' Some ao fechar a aba.'}
          </p>
        </div>
      )}

      {cutoff !== null && <div className="ai-cutoff">Respeitando seu corte: até a sessão {cutoff}</div>}

      <div
        className="ai-log"
        ref={logRef}
        role="log"
        aria-live="polite"
        onClick={onLogClick}
        onScroll={(e) => {
          const el = e.currentTarget;
          stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 60;
        }}
      >
        {!turns.length && (
          <div className="ai-empty">
            <p>
              Pergunte sobre a campanha. Eu só leio as notas do wiki
              {cutoff !== null ? ` (até a sessão ${cutoff})` : ''} e cito as fontes.
            </p>
            <div className="ai-starters">
              {starters.map((s) => (
                <button key={s} type="button" disabled={!conn.model} onClick={() => send(s)}>
                  {s}
                </button>
              ))}
            </div>
          </div>
        )}

        {turns.map((t, i) => {
          if (t.role === 'user') {
            return (
              <div key={i} className="ai-msg ai-user">
                {t.text}
              </div>
            );
          }
          if (t.role === 'tool') return null;
          return (
            <div key={i} className="ai-asst">
              {t.toolCalls.map((c) => (
                <ToolRow key={c.id} call={c} done={answered.has(c.id)} />
              ))}
              {t.text && <Answer text={t.text} resolve={resolve} />}
              {t.truncated && <p className="ai-muted">(resposta cortada pelo limite de tamanho)</p>}
            </div>
          );
        })}

        {waiting && (
          <div className="ai-tool ai-pulse" aria-label="Pensando">
            pensando…
          </div>
        )}
        {error && (
          <p className="ai-error" role="alert">
            {error}
          </p>
        )}
      </div>

      <form
        className="ai-compose"
        onSubmit={(e) => {
          e.preventDefault();
          if (busy) stop();
          else send(input);
        }}
      >
        <textarea
          ref={taRef}
          className="ai-input"
          rows={1}
          value={input}
          placeholder={conn.model ? 'Pergunte sobre a campanha…' : 'Escolha um modelo nas configurações'}
          aria-label="Mensagem"
          onChange={(e) => {
            setInput(e.target.value);
            e.target.style.height = '';
            e.target.style.height = `${Math.min(e.target.scrollHeight, 140)}px`;
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault();
              if (!busy) send(input);
            }
          }}
        />
        <button
          type="submit"
          className="ai-send"
          disabled={!busy && (!input.trim() || !conn.model)}
          aria-label={busy ? 'Parar' : 'Enviar'}
          title={busy ? 'Parar' : 'Enviar (Enter)'}
        >
          {busy ? '■' : '➤'}
        </button>
      </form>
      <div className="ai-foot">
        {models?.find((m) => m.id === conn.model)?.name ?? conn.model ?? '—'} · {PROVIDERS[conn.provider].label}
      </div>
    </section>
  );
}

function ToolRow({ call, done }: { call: ToolCall; done: boolean }) {
  return (
    <div className={`ai-tool${done ? ' done' : ' ai-pulse'}`}>
      <span aria-hidden="true">{done ? '✓' : '›'}</span> {toolkit.describeCall(call, done)}
    </div>
  );
}

function Answer({ text, resolve }: { text: string; resolve: (raw: string) => { id: string; title: string } | null }) {
  const html = useMemo(() => renderMarkdown(text, { resolveNote: resolve }), [text, resolve]);
  return <div className="ai-md" dangerouslySetInnerHTML={{ __html: html }} />;
}
