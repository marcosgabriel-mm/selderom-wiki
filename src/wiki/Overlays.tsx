import { useEffect, useRef, useState } from 'react';
import { getNote } from '../lib/vault-client';
import { useSpoiler } from '../lib/spoiler';
import { useIndexData } from './ctx';
import { Icon } from './icons';

/* ------------------------------ pré-visualização ------------------------------ */

interface PreviewState {
  id: string;
  slug: string;
  x: number;
  y: number;
}

const previewCache = new Map<string, string>();

/** HTML do início da nota (ou da seção `slug`), ~600 caracteres, sem blocos de spoiler */
function buildPreview(html: string, slug: string, cutoff: number | null): string {
  const doc = new DOMParser().parseFromString(`<div id="__r">${html}</div>`, 'text/html');
  const root = doc.getElementById('__r')!;
  let blocks = [...root.children] as HTMLElement[];
  const target = slug ? root.querySelector<HTMLElement>(`[id="${CSS.escape(slug)}"]`) : null;
  if (target) {
    const i = blocks.indexOf(target);
    const lvl = /^H([1-6])$/.test(target.tagName) ? Number(target.tagName[1]) : 7;
    const rest: HTMLElement[] = [target];
    for (const b of blocks.slice(i + 1)) {
      const m = /^H([1-6])$/.exec(b.tagName);
      if (m && Number(m[1]) <= lvl) break;
      rest.push(b);
    }
    blocks = rest;
  } else if (blocks[0]?.tagName === 'H1') {
    blocks = blocks.slice(1); // o título já aparece no cabeçalho
  }
  let out = '';
  let len = 0;
  for (const b of blocks) {
    if (cutoff !== null && [b, ...b.querySelectorAll<HTMLElement>('[data-s]')].some((e) => e.dataset?.s && Number(e.dataset.s) > cutoff)) continue;
    const t = b.textContent?.trim() ?? '';
    if (!t) continue;
    out += b.outerHTML;
    len += t.length;
    if (len > 600) break;
  }
  return out;
}

export function PagePreview() {
  const index = useIndexData();
  const cutoff = useSpoiler((s) => s.cutoff);
  const [pv, setPv] = useState<PreviewState | null>(null);
  const [html, setHtml] = useState<string | null>(null);
  const [err, setErr] = useState(false);
  const timer = useRef<number>(0);
  const hideTimer = useRef<number>(0);
  const overPop = useRef(false);

  useEffect(() => {
    const clear = () => window.clearTimeout(timer.current);
    const over = (e: MouseEvent) => {
      const a = (e.target as HTMLElement | null)?.closest?.<HTMLAnchorElement>('a.wl[data-note]');
      if (!a || !a.closest('.wiki-main, .rp-pane')) return;
      window.clearTimeout(hideTimer.current);
      clear();
      timer.current = window.setTimeout(() => {
        const r = a.getBoundingClientRect();
        const href = a.getAttribute('href') ?? '';
        setHtml(null);
        setErr(false);
        setPv({ id: a.dataset.note!, slug: href.includes('#') ? href.slice(href.indexOf('#') + 1) : '', x: r.left, y: r.bottom });
      }, 350);
    };
    const out = (e: MouseEvent) => {
      const a = (e.target as HTMLElement | null)?.closest?.('a.wl[data-note]');
      if (!a) return;
      clear();
      hideTimer.current = window.setTimeout(() => !overPop.current && setPv(null), 160);
    };
    const hide = () => setPv(null);
    document.addEventListener('mouseover', over);
    document.addEventListener('mouseout', out);
    document.addEventListener('scroll', hide, true);
    document.addEventListener('keydown', hide);
    return () => {
      document.removeEventListener('mouseover', over);
      document.removeEventListener('mouseout', out);
      document.removeEventListener('scroll', hide, true);
      document.removeEventListener('keydown', hide);
      clear();
    };
  }, []);

  const meta = pv ? index.metaById.get(pv.id) : undefined;
  const locked = !!meta && cutoff !== null && meta.firstSession !== null && meta.firstSession > cutoff;
  const isCanvas = meta?.kind === 'canvas';

  useEffect(() => {
    if (!pv || !meta || locked || isCanvas) return;
    const key = `${pv.id}#${pv.slug}@${cutoff}`;
    const hit = previewCache.get(key);
    if (hit !== undefined) {
      setHtml(hit);
      return;
    }
    let alive = true;
    getNote(pv.id).then(
      (b) => {
        const h = buildPreview(b.html, pv.slug, cutoff);
        previewCache.set(key, h);
        if (alive) setHtml(h);
      },
      () => alive && setErr(true),
    );
    return () => {
      alive = false;
    };
  }, [pv, meta, locked, isCanvas, cutoff]);

  if (!pv || !meta) return null;
  const W = 380;
  const left = Math.max(12, Math.min(pv.x, window.innerWidth - W - 12));
  const below = pv.y + 300 < window.innerHeight;
  const style: React.CSSProperties = below
    ? { left, top: pv.y + 8, width: W }
    : { left, bottom: window.innerHeight - pv.y + 28, width: W };

  return (
    <div
      className="preview"
      style={style}
      role="tooltip"
      onMouseEnter={() => {
        overPop.current = true;
        window.clearTimeout(hideTimer.current);
      }}
      onMouseLeave={() => {
        overPop.current = false;
        setPv(null);
      }}
    >
      <div className="preview-title">{meta.title}</div>
      {locked ? (
        <p className="preview-lock"><Icon name="lock" size={13} /> Aparece na sessão {meta.firstSession}</p>
      ) : isCanvas ? (
        <p className="preview-lock"><Icon name="canvas" size={13} /> Quadro no canvas · {meta.folder}</p>
      ) : err ? (
        <p className="preview-lock">Não foi possível carregar.</p>
      ) : html === null ? (
        <div className="preview-sk"><i /><i /><i /></div>
      ) : (
        <div className="preview-body prose" dangerouslySetInnerHTML={{ __html: html || '<p><em>Nota sem texto.</em></p>' }} />
      )}
    </div>
  );
}

/* --------------------------------- lightbox --------------------------------- */

export function Lightbox({ img, onClose }: { img: { src: string; alt: string } | null; onClose: () => void }) {
  useEffect(() => {
    if (!img) return;
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [img, onClose]);
  if (!img) return null;
  return (
    <div className="lightbox" role="dialog" aria-modal="true" aria-label="Imagem ampliada" onClick={onClose}>
      <button type="button" className="lightbox-x" aria-label="Fechar" onClick={onClose}><Icon name="close" size={20} /></button>
      <img src={img.src} alt={img.alt} onClick={(e) => e.stopPropagation()} />
      {img.alt && <p className="lightbox-cap">{img.alt}</p>}
    </div>
  );
}
