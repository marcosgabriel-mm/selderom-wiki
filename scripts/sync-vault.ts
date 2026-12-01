/**
 * npm run sync — copia o vault do Obsidian (somente leitura) para ./vault,
 * aplicando filtros e higienização definidos em content/site.config.json.
 */
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import picomatch from 'picomatch';

interface SiteConfig {
  vaultPath: string;
  exclude: string[];
  includeExtensions: string[];
  sanitize: { authorLine: boolean; removePatterns: string[] };
}

const ROOT = process.cwd();
const OUT = path.join(ROOT, 'vault');

const AUTHOR_LINE = /^\*\*([^*\n]+)\*\* \((\d{4})-(\d{2})-(\d{2})[^)]*\):\s*$/gm;

export function sanitizeMarkdown(text: string, cfg: SiteConfig['sanitize']): string {
  let out = text;
  if (cfg.authorLine) out = out.replace(AUTHOR_LINE, (_m, _n, y, mo, d) => `*Registro de ${d}/${mo}/${y}:*`);
  for (const p of cfg.removePatterns) out = out.replace(new RegExp(p, 'gm'), '');
  return out;
}

function expandHome(p: string): string {
  return p === '~' || p.startsWith('~/') ? path.join(os.homedir(), p.slice(1)) : p;
}

async function* walk(dir: string, base = ''): AsyncGenerator<string> {
  for (const entry of await fs.readdir(dir, { withFileTypes: true })) {
    const rel = base ? `${base}/${entry.name}` : entry.name;
    if (entry.isDirectory()) yield* walk(path.join(dir, entry.name), rel);
    else if (entry.isFile()) yield rel;
  }
}

async function main(): Promise<void> {
  const cfg: SiteConfig = JSON.parse(await fs.readFile(path.join(ROOT, 'content/site.config.json'), 'utf8'));
  const src = path.resolve(expandHome(process.env.VAULT_PATH || cfg.vaultPath));
  await fs.access(src).catch(() => {
    throw new Error(`Vault não encontrado: ${src}`);
  });

  const isExcluded = picomatch(cfg.exclude, { dot: true });
  const exts = new Set(cfg.includeExtensions.map((e) => e.toLowerCase()));

  await fs.rm(OUT, { recursive: true, force: true });
  await fs.mkdir(OUT, { recursive: true });

  const counts: Record<string, number> = {};
  let skipped = 0;
  for await (const rel of walk(src)) {
    const ext = path.extname(rel).toLowerCase();
    if (isExcluded(rel) || !exts.has(ext)) {
      skipped++;
      continue;
    }
    const dest = path.join(OUT, rel);
    await fs.mkdir(path.dirname(dest), { recursive: true });
    if (ext === '.md') {
      const raw = await fs.readFile(path.join(src, rel), 'utf8');
      await fs.writeFile(dest, sanitizeMarkdown(raw, cfg.sanitize));
    } else {
      await fs.copyFile(path.join(src, rel), dest);
    }
    counts[ext] = (counts[ext] ?? 0) + 1;
  }

  const total = Object.values(counts).reduce((a, b) => a + b, 0);
  console.log(`sync: ${src} -> ${OUT}`);
  console.log(`  copiados: ${total}  ignorados: ${skipped}`);
  for (const [ext, n] of Object.entries(counts).sort()) console.log(`  ${ext}: ${n}`);
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
