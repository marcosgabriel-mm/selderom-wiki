import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import type { SiteIndex, TempoEra, TempoEvento, TempoMidia } from '../lib/content-types';
import { noteIdFromPath } from '../lib/slug';
import { mediaFor } from '../landing/media';
import { sessionLabel } from './layout';

/** youtu.be/ID, youtube.com/watch?v=ID, /embed/ID, /shorts/ID */
export function youtubeId(url: string): string | null {
  try {
    const u = new URL(url);
    if (u.hostname === 'youtu.be') return u.pathname.slice(1).split('/')[0] || null;
    if (u.hostname.endsWith('youtube.com') || u.hostname.endsWith('youtube-nocookie.com')) {
      const v = u.searchParams.get('v');
      if (v) return v;
      const m = u.pathname.match(/^\/(?:embed|shorts|live)\/([\w-]{6,})/);
      if (m) return m[1];
    }
  } catch {
    /* url inválida */
  }
  return null;
}

function Video({ url, legenda }: { url: string; legenda?: string }) {
  const [on, setOn] = useState(false);
  const id = youtubeId(url);
  if (!id) return null;
  return (
    <figure className="tl-media tl-video">
      {on ? (
        <iframe
          src={`https://www.youtube-nocookie.com/embed/${id}?autoplay=1&rel=0`}
          title={legenda ?? 'Vídeo'}
          allow="autoplay; encrypted-media; picture-in-picture"
          allowFullScreen
        />
      ) : (
        <button type="button" className="tl-video-poster" onClick={() => setOn(true)}>
          <span className="tl-video-play" aria-hidden />
          <span>Assistir</span>
        </button>
      )}
      {legenda && <figcaption>{legenda}</figcaption>}
    </figure>
  );
}

function Midia({ m, index, onZoom }: { m: TempoMidia; index: SiteIndex | null; onZoom: (src: string, legenda?: string) => void }) {
  if (m.tipo === 'imagem') {
    const ref = mediaFor(index, m.arquivo);
    if (!ref) return null;
    return (
      <figure className="tl-media tl-img">
        <button type="button" onClick={() => onZoom(ref.src, m.legenda)} aria-label={`Ampliar: ${m.legenda ?? m.arquivo}`}>
          <img src={ref.thumb} alt={m.legenda ?? ''} width={ref.w} height={ref.h} loading="lazy" />
        </button>
        {m.legenda && <figcaption>{m.legenda}</figcaption>}
      </figure>
    );
  }
  if (m.tipo === 'audio') {
    const ref = index?.audio[m.arquivo];
    if (!ref) return null;
    return (
      <figure className="tl-media tl-audio">
        {m.legenda && <figcaption>{m.legenda}</figcaption>}
        <audio controls preload="none" src={ref.src} />
      </figure>
    );
  }
  return <Video url={m.url} legenda={m.legenda} />;
}

interface Props {
  /** evento mostrado (continua preenchido enquanto o painel fecha) */
  ev: TempoEvento | null;
  open: boolean;
  era: TempoEra | null;
  index: SiteIndex | null;
  noteIds: Set<string>;
  hasPrev: boolean;
  hasNext: boolean;
  onPrev: () => void;
  onNext: () => void;
  onClose: () => void;
}

export function EventCard({ ev, open, era, index, noteIds, hasPrev, hasNext, onPrev, onNext, onClose }: Props) {
  const [zoom, setZoom] = useState<{ src: string; legenda?: string } | null>(null);

  // Esc fecha primeiro a imagem ampliada
  useEffect(() => {
    if (!zoom) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setZoom(null);
      }
    };
    addEventListener('keydown', onKey, true);
    return () => removeEventListener('keydown', onKey, true);
  }, [zoom]);

  const sessao = ev ? sessionLabel(ev) : null;
  const noteId = ev?.nota ? noteIdFromPath(ev.nota) : null;
  const temNota = noteId !== null && noteIds.has(noteId);
  const meta = ev ? [ev.quando, ev.onde].filter(Boolean).join(' · ') : '';

  return (
    <>
      <aside className={`tl-card ${open ? 'is-on' : ''}`} aria-live="polite" aria-label="Detalhe do evento">
        {ev && (
          <div className="tl-card-in" key={ev.id}>
            <button type="button" className="tl-card-close" onClick={onClose} aria-label="Fechar">
              ×
            </button>
            <p className="eyebrow">{[era?.nome, sessao].filter(Boolean).join(' · ')}</p>
            {(ev.paralelo || ev.incerto) && (
              <p className="tl-tags">
                {ev.paralelo && <span>Em paralelo</span>}
                {ev.incerto && <span>Incerto</span>}
              </p>
            )}
            <h2>{ev.titulo}</h2>
            <p className="tl-card-meta">{meta}</p>
            <p className="tl-card-text">{ev.texto}</p>
            {ev.midia?.map((m, k) => (
              <Midia key={k} m={m} index={index} onZoom={(src, legenda) => setZoom({ src, legenda })} />
            ))}
            <div className="tl-card-actions">
              {temNota && (
                <Link className="btn" to={`/wiki/${noteId}`}>
                  Ler a nota
                </Link>
              )}
              <button type="button" className="btn btn-ghost" onClick={onPrev} disabled={!hasPrev}>
                ← Antes
              </button>
              <button type="button" className="btn btn-ghost" onClick={onNext} disabled={!hasNext}>
                Depois →
              </button>
            </div>
          </div>
        )}
      </aside>
      {zoom && (
        <div className="tl-lightbox" role="dialog" aria-label="Imagem ampliada" onClick={() => setZoom(null)}>
          <img src={zoom.src} alt={zoom.legenda ?? ''} />
          {zoom.legenda && <p>{zoom.legenda}</p>}
          <button type="button" aria-label="Fechar imagem" onClick={() => setZoom(null)}>
            ×
          </button>
        </div>
      )}
    </>
  );
}
