/** Markdown mínimo e seguro: escapa todo HTML antes e só emite tags próprias. */

export interface MdOptions {
  /** resolve o texto de um [[...]] para um id de nota válido e liberado (ou null) */
  resolveNote: (raw: string) => { id: string; title: string } | null;
}

const esc = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

function inline(src: string, o: MdOptions): string {
  const stash: string[] = [];
  const put = (html: string) => `\u0000${stash.push(html) - 1}\u0000`;
  let s = src;

  // código inline
  s = s.replace(/`([^`\n]+)`/g, (_, c: string) => put(`<code>${esc(c)}</code>`));
  // wikilinks [[id|Título]] / [[id]]
  s = s.replace(/\[\[([^\]|\n]+)(?:\|([^\]\n]+))?\]\]/g, (_, id: string, label?: string) => {
    const hit = o.resolveNote(id);
    const text = (label ?? hit?.title ?? id).trim();
    if (!hit) return put(esc(text));
    return put(
      `<a class="ai-chip" href="/wiki/${esc(hit.id)}" data-note="${esc(hit.id)}" title="Abrir ${esc(hit.title)}">${esc(text)}</a>`,
    );
  });
  s = esc(s);
  s = s.replace(/\*\*([^*\n]+?)\*\*|__([^_\n]+?)__/g, (_, a?: string, b?: string) => `<strong>${a ?? b}</strong>`);
  s = s.replace(/(^|[^*\w])\*([^*\s][^*\n]*?)\*(?!\*)/g, '$1<em>$2</em>');
  s = s.replace(/(^|[^_\w])_([^_\s][^_\n]*?)_(?![_\w])/g, '$1<em>$2</em>');
  return s.replace(/\u0000(\d+)\u0000/g, (_, i: string) => stash[Number(i)]);
}

export function renderMarkdown(src: string, o: MdOptions): string {
  const lines = src.replace(/\r\n?/g, '\n').split('\n');
  const out: string[] = [];
  let i = 0;
  let para: string[] = [];

  const flushPara = () => {
    if (para.length) out.push(`<p>${inline(para.join(' '), o)}</p>`);
    para = [];
  };

  while (i < lines.length) {
    const line = lines[i];

    if (/^```/.test(line)) {
      flushPara();
      const code: string[] = [];
      i++;
      while (i < lines.length && !/^```/.test(lines[i])) code.push(lines[i++]);
      i++;
      out.push(`<pre><code>${esc(code.join('\n'))}</code></pre>`);
      continue;
    }
    if (!line.trim()) {
      flushPara();
      i++;
      continue;
    }
    const h = /^(#{1,6})\s+(.+?)\s*#*$/.exec(line);
    if (h) {
      flushPara();
      const lvl = Math.min(6, h[1].length + 2); // # vira h3: o painel é estreito
      out.push(`<h${lvl}>${inline(h[2], o)}</h${lvl}>`);
      i++;
      continue;
    }
    if (/^\s*([-*_])\s*\1\s*\1[\s\-*_]*$/.test(line)) {
      flushPara();
      out.push('<hr />');
      i++;
      continue;
    }
    if (/^\s*>/.test(line)) {
      flushPara();
      const q: string[] = [];
      while (i < lines.length && /^\s*>/.test(lines[i])) q.push(lines[i++].replace(/^\s*>\s?/, ''));
      out.push(`<blockquote>${inline(q.join(' '), o)}</blockquote>`);
      continue;
    }
    const li = /^(\s*)([-*•]|\d+[.)])\s+(.*)$/.exec(line);
    if (li) {
      flushPara();
      const ordered = /\d/.test(li[2]);
      const items: string[] = [];
      while (i < lines.length) {
        const m = /^(\s*)([-*•]|\d+[.)])\s+(.*)$/.exec(lines[i]);
        if (m && /\d/.test(m[2]) === ordered) {
          items.push(m[3]);
          i++;
        } else if (m) {
          break;
        } else if (/^\s{2,}\S/.test(lines[i]) && items.length) {
          items[items.length - 1] += ` ${lines[i].trim()}`; // continuação
          i++;
        } else break;
      }
      const tag = ordered ? 'ol' : 'ul';
      out.push(`<${tag}>${items.map((t) => `<li>${inline(t, o)}</li>`).join('')}</${tag}>`);
      continue;
    }
    if (/^\s*\|.*\|\s*$/.test(line) && /^\s*\|?\s*:?-{2,}/.test(lines[i + 1] ?? '')) {
      flushPara();
      const cells = (l: string) => l.trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim());
      const head = cells(line);
      i += 2;
      const rows: string[][] = [];
      while (i < lines.length && /^\s*\|.*\|\s*$/.test(lines[i])) rows.push(cells(lines[i++]));
      out.push(
        `<div class="ai-table"><table><thead><tr>${head.map((c) => `<th>${inline(c, o)}</th>`).join('')}</tr></thead><tbody>${rows
          .map((r) => `<tr>${r.map((c) => `<td>${inline(c, o)}</td>`).join('')}</tr>`)
          .join('')}</tbody></table></div>`,
      );
      continue;
    }
    para.push(line.trim());
    i++;
  }
  flushPara();
  return out.join('');
}

/** ids citados via [[...]] (na ordem, sem repetir), já resolvidos */
export function citedIds(text: string, resolve: MdOptions['resolveNote']): string[] {
  const ids: string[] = [];
  for (const m of text.matchAll(/\[\[([^\]|\n]+)(?:\|[^\]\n]+)?\]\]/g)) {
    const hit = resolve(m[1]);
    if (hit && !ids.includes(hit.id)) ids.push(hit.id);
  }
  return ids;
}
