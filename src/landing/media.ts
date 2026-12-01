export { noteIdFromPath } from '../lib/slug';
import type { MediaRef, SiteIndex } from '../lib/content-types';

let indexPromise: Promise<SiteIndex | null> | null = null;

/** index.json gerado pelo pipeline (null se ainda não existir). */
export function loadIndex(): Promise<SiteIndex | null> {
  indexPromise ??= fetch('/data/index.json')
    .then((r) => (r.ok ? (r.json() as Promise<SiteIndex>) : null))
    .catch(() => null);
  return indexPromise;
}

export function mediaFor(index: SiteIndex | null, name: string): MediaRef | null {
  if (!index || !name) return null;
  return index.media[name] ?? null;
}

export function preloadImage(src: string): Promise<void> {
  return new Promise((res) => {
    const img = new Image();
    img.onload = () => res();
    img.onerror = () => res();
    img.src = src;
  });
}
