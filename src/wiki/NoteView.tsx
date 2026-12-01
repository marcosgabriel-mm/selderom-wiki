import { memo, useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import 'katex/dist/katex.min.css';
import type { NoteMeta } from '../lib/content-types';
import { useSpoiler } from '../lib/spoiler';
import { fold } from '../lib/vault-client';
import { isNotFound, revealBlock, useIndexData, useIsLocked, useNoteBody, useSpoilerMarks } from './ctx';
import { Icon } from './icons';
import { useNav } from './nav';
import { useWiki } from './store';

const sess = (n: number | null | undefined) => (n == null ? '' : `S${String(n).padStart(3, '0')}`);

function Badge({ kind, children }: { kind: string; children: string }) {
  return <span className={`badge badge--${kind}`}>{children}</span>;
}

function fmtDate(s?: string) {
  if (!s) return null;
  const d = new Date(s);
  if (Number.isNaN(d.getTime())) return s;
  return d.toLocaleDateString('pt-BR', { day: '2-digit', month: 'short', year: 'numeric' });
}

export function Properties({ meta }: { meta: NoteMeta }) {
  const [open, setOpen] = useState(true);
  const rows: [string, React.ReactNode][] = [];
  if (meta.tipo) rows.push(['Tipo', <span className="mono-val">{meta.tipo}</span>]);
  if (meta.status)
    rows.push(['Status', <Badge kind={meta.status === 'teoria' ? 'warn' : meta.status === 'confirmado' ? 'ok' : 'neutral'}>{meta.status}</Badge>]);
  if (meta.situacao)
    rows.push(['Situação', <Badge kind={meta.situacao === 'vivo' ? 'alive' : meta.situacao === 'morto' ? 'dead' : 'unknown'}>{meta.situacao}</Badge>]);
  if (meta.afiliacao.length)
    rows.push(['Afiliação', <span className="chips">{meta.afiliacao.map((a) => <span key={a} className="chip">{a}</span>)}</span>]);
  if (meta.aliases.length)
    rows.push(['Aliases', <span className="chips">{meta.aliases.map((a) => <span key={a} className="chip chip--alias">{a}</span>)}</span>]);
  if (meta.tags.length)
    rows.push(['Tags', <span className="chips">{meta.tags.map((t) => <span key={t} className="chip chip--tag">#{t}</span>)}</span>]);
  if (meta.sessao != null) rows.push(['Sessão', <span className="mono-val">{sess(meta.sessao)}</span>]);
  if (meta.firstSession != null)
    rows.push([
      'Aparece em',
      <span className="mono-val">
        {sess(meta.firstSession)}
        {meta.lastSession != null && meta.lastSession !== meta.firstSession ? ` → ${sess(meta.lastSession)}` : ''}
      </span>,
    ]);
  const up = fmtDate(meta.updated);
  if (up) rows.push(['Atualizado', <span className="mono-val">{up}</span>]);
  rows.push(['Caminho', <span className="mono-val mono-val--dim">{meta.path}</span>]);

  return (
    <section className="props" aria-label="Propriedades">
      <button type="button" className="props-head" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        <Icon name="chevron" size={13} className={`tree-chev${open ? ' is-open' : ''}`} />
        Propriedades
      </button>
      {open && (
        <dl className="props-grid">
          {rows.map(([k, v]) => (
            <div className="props-row" key={k}>
              <dt>{k}</dt>
              <dd>{v}</dd>
            </div>
          ))}
        </dl>
      )}
    </section>
  );
}

export function SpoilerGate({ meta }: { meta: NoteMeta }) {
  const reveal = useWiki((s) => s.reveal);
  const cutoff = useSpoiler((s) => s.cutoff);
  const setCutoff = useSpoiler((s) => s.setCutoff);
  return (
    <div className="gate" role="alert">
      <div className="gate-ico"><Icon name="lock" size={34} /></div>
      <p className="gate-kicker">Spoiler</p>
      <h2 className="gate-title">Esta nota aparece na sessão {meta.firstSession}</h2>
      <p className="gate-text">
        Você marcou que está até a sessão {cutoff}. Para não estragar a história, o conteúdo de <strong>{meta.title}</strong> está escondido.
      </p>
      <div className="gate-actions">
        <button type="button" className="btn btn--ghost" onClick={() => reveal(meta.id)}>Mostrar mesmo assim</button>
        {meta.firstSession != null && (
          <button type="button" className="btn" onClick={() => setCutoff(meta.firstSession)}>
            Avançar meu corte para S{String(meta.firstSession).padStart(3, '0')}
          </button>
        )}
      </div>
    </div>
  );
}

function Skeleton() {
  return (
    <div className="skeleton" aria-busy="true" aria-label="Carregando nota">
      <div className="sk sk-title" />
      <div className="sk sk-props" />
      {[92, 100, 86, 97, 60, 100, 94, 72].map((w, i) => (
        <div key={i} className="sk sk-line" style={{ width: `${w}%` }} />
      ))}
    </div>
  );
}

export function NotFound({ what }: { what: string }) {
  const { openKey } = useNav();
  return (
    <div className="empty-state">
      <div className="empty-glyph">∅</div>
      <h2>Nota não encontrada</h2>
      <p>Não existe nada em <code>{what}</code> neste arquivo de registros.</p>
      <button type="button" className="btn" onClick={() => openKey('home')}>Voltar ao início</button>
    </div>
  );
}

export const NoteView = memo(function NoteView({ id }: { id: string }) {
  const index = useIndexData();
  const meta = index.metaById.get(id);
  const locked = useIsLocked(meta?.firstSession, id);
  const { data, error, loading } = useNoteBody(meta && !locked ? id : null);
  const proseRef = useRef<HTMLDivElement>(null);
  const { hash } = useLocation();
  const pushRecent = useWiki((s) => s.pushRecent);

  useEffect(() => {
    if (meta) pushRecent(id);
  }, [id, meta, pushRecent]);

  useSpoilerMarks(proseRef, data?.html, index);

  // o 1º título do corpo repete o título da nota: esconde
  useEffect(() => {
    const first = proseRef.current?.firstElementChild;
    if (first && /^H[1-6]$/.test(first.tagName) && meta && fold(first.textContent ?? '') === fold(meta.title)) first.classList.add('dup-title');
  }, [data, meta]);

  // âncora (#slug) ou volta ao topo
  useEffect(() => {
    if (!data) return;
    const scroller = proseRef.current?.closest<HTMLElement>('.pane-scroll');
    if (hash.length > 1) {
      let slug = hash.slice(1);
      try {
        slug = decodeURIComponent(slug);
      } catch {
        /* cru */
      }
      const el = proseRef.current?.querySelector<HTMLElement>(`[id="${CSS.escape(slug)}"]`);
      if (el) {
        requestAnimationFrame(() => {
          el.scrollIntoView({ block: 'start' });
          el.classList.add('flash');
          setTimeout(() => el.classList.remove('flash'), 1600);
        });
        return;
      }
    }
    scroller?.scrollTo({ top: 0 });
  }, [data, hash]);

  if (!meta) return <NotFound what={id} />;
  if (locked) return <SpoilerGate meta={meta} />;
  if (isNotFound(error)) return <NotFound what={id} />;
  if (error)
    return (
      <div className="empty-state">
        <h2>Falha ao carregar</h2>
        <p>{error.message}</p>
      </div>
    );

  return (
    <article className="note" data-note-id={id}>
      <header className="note-head">
        <h1 className="note-title">{meta.title}</h1>
        {meta.status === 'teoria' && (
          <p className="note-warn"><Icon name="warn" size={15} /> Teoria dos jogadores — não confirmada pelo mestre.</p>
        )}
      </header>
      <Properties meta={meta} />
      {meta.cover && (
        <figure className="note-cover">
          <img className="embed" src={meta.cover.src} width={meta.cover.w} height={meta.cover.h} alt={meta.title} />
        </figure>
      )}
      {loading || !data ? (
        <Skeleton />
      ) : (
        <div
          ref={proseRef}
          className="prose"
          onClickCapture={(e) => revealBlock(e)}
          onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && revealBlock(e)}
          dangerouslySetInnerHTML={{ __html: data.html }}
        />
      )}
      <footer className="note-foot">
        {meta.words} palavras{meta.firstSession != null ? ` · ${sess(meta.firstSession)}${meta.lastSession != null && meta.lastSession !== meta.firstSession ? `–${sess(meta.lastSession)}` : ''}` : ''}
      </footer>
    </article>
  );
});
