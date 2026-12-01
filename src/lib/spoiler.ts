import { create } from 'zustand';
import { persist } from 'zustand/middleware';

/**
 * Corte anti-spoiler global: "estou até a sessão N".
 * null = sem corte (mostra tudo). Persistido no localStorage.
 */
interface SpoilerState {
  cutoff: number | null;
  setCutoff: (n: number | null) => void;
}

export const useSpoiler = create<SpoilerState>()(
  persist(
    (set) => ({
      cutoff: null,
      setCutoff: (cutoff) => set({ cutoff }),
    }),
    { name: 'selderom:spoiler' },
  ),
);

/** true se algo da sessão `s` está liberado no corte atual */
export function allowed(s: number | null | undefined, cutoff: number | null): boolean {
  if (cutoff === null || s === null || s === undefined) return true;
  return s <= cutoff;
}
