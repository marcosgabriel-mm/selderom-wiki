import { createContext, useContext, useEffect, useState, type RefObject } from 'react';
import type { NoteBody } from '../lib/content-types';
import { NotFoundError, getNote, type VaultIndex } from '../lib/vault-client';
import { useSpoiler } from '../lib/spoiler';
import { useWiki } from './store';

export const IndexCtx = createContext<VaultIndex | null>(null);
/** índice já carregado (o WikiApp só renderiza filhos depois dele) */
export const useIndexData = () => {
  const v = useContext(IndexCtx);
  if (!v) throw new Error('índice não carregado');
  return v;
};

export interface LoadState<T> {
  data: T | null;
  error: Error | null;
  loading: boolean;
}

export function useNoteBody(id: string | null): LoadState<NoteBody> {
  const [st, setSt] = useState<LoadState<NoteBody> & { id: string | null }>({ id: null, data: null, error: null, loading: !!id });
  useEffect(() => {
    if (!id) return;
    let alive = true;
    setSt((s) => (s.id === id ? s : { id, data: null, error: null, loading: true }));
    getNote(id).then(
      (data) => alive && setSt({ id, data, error: null, loading: false }),
      (error) => alive && setSt({ id, data: null, error, loading: false }),
    );
    return () => {
      alive = false;
    };
  }, [id]);
  if (!id) return { data: null, error: null, loading: false };
  if (st.id !== id) return { data: null, error: null, loading: true };
  return st;
}

export const isNotFound = (e: Error | null) => e instanceof NotFoundError;

/** true se a nota está bloqueada pelo corte e não foi revelada */
export function useIsLocked(first: number | null | undefined, id: string): boolean {
  const cutoff = useSpoiler((s) => s.cutoff);
  const revealed = useWiki((s) => !!s.revealed[id]);
  return cutoff !== null && first !== null && first !== undefined && first > cutoff && !revealed;
}

/**
 * Aplica o anti-spoiler dentro de um bloco de HTML renderizado:
 * - `[data-s]` acima do corte ganha a classe `.spoiler` (desfoque; clique revela)
 * - `a.wl` para nota acima do corte ganha `.wl-locked`
 */
export function useSpoilerMarks(ref: RefObject<HTMLElement | null>, dep: unknown, index: VaultIndex) {
  const cutoff = useSpoiler((s) => s.cutoff);
  useEffect(() => {
    const root = ref.current;
    if (!root) return;
    root.querySelectorAll<HTMLElement>('[data-s]').forEach((el) => {
      const s = Number(el.dataset.s);
      const hide = cutoff !== null && s > cutoff && !el.classList.contains('spoiler-revealed');
      const nested = el.parentElement?.closest('.spoiler') != null;
      if (hide && !nested) {
        el.classList.add('spoiler');
        el.dataset.spoilerLabel = `spoiler · S${String(s).padStart(3, '0')}`;
        el.tabIndex = 0;
        el.setAttribute('role', 'button');
        el.setAttribute('aria-label', `Conteúdo oculto da sessão ${s}. Ativar para mostrar.`);
      } else {
        el.classList.remove('spoiler');
        el.removeAttribute('data-spoiler-label');
        if (el.getAttribute('role') === 'button') {
          el.removeAttribute('role');
          el.removeAttribute('tabindex');
          el.removeAttribute('aria-label');
        }
      }
    });
    root.querySelectorAll<HTMLElement>('a.wl[data-note]').forEach((a) => {
      const m = index.metaById.get(a.dataset.note ?? '');
      const lock = !!m && cutoff !== null && m.firstSession !== null && m.firstSession > cutoff;
      a.classList.toggle('wl-locked', lock);
    });
  }, [ref, dep, cutoff, index]);
}

/** handlers de revelar bloco por clique/teclado (delegado) */
export function revealBlock(e: { target: EventTarget | null; preventDefault: () => void; stopPropagation: () => void }): boolean {
  const el = (e.target as HTMLElement | null)?.closest<HTMLElement>('.spoiler');
  if (!el) return false;
  e.preventDefault();
  e.stopPropagation();
  el.classList.remove('spoiler');
  el.classList.add('spoiler-revealed');
  el.removeAttribute('data-spoiler-label');
  el.removeAttribute('role');
  el.removeAttribute('tabindex');
  return true;
}
