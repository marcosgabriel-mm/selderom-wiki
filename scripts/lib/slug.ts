/** Slugs estáveis para ids de nota, âncoras de título e nomes de arquivo. */

function stripAccents(s: string): string {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '');
}

function slugSegment(segment: string): string {
  return stripAccents(segment)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/**
 * Slug de um caminho: minúsculas, sem acentos, qualquer sequência fora de [a-z0-9/] vira "-",
 * hífens nas pontas de cada segmento são removidos.
 * "Personagens/Arautos do Desconhecido/Sonata" -> "personagens/arautos-do-desconhecido/sonata"
 */
export function slugify(input: string): string {
  return input
    .split('/')
    .map(slugSegment)
    .filter(Boolean)
    .join('/');
}

/** Slug de um título (sem barras), usado em ids de heading e em links `[[Nota#Título]]`. */
export function headingSlug(text: string): string {
  return slugSegment(text) || 'secao';
}

/** NoteId a partir do caminho no vault ("A/B.md" -> "a/b"). */
export function noteIdFromPath(vaultPath: string): string {
  return slugify(vaultPath.replace(/\.[^./]+$/, ''));
}
