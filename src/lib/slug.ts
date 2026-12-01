/** Mesmo algoritmo de scripts/lib/slug.ts: caminho do vault -> NoteId. */
export function noteIdFromPath(path: string): string {
  return path
    .replace(/\.(md|canvas)$/i, '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .split('/')
    .map((seg) => seg.replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, ''))
    .join('/');
}
