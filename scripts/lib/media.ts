/** Imagens (sharp -> webp) e áudio (cópia / ffmpeg -> mp3) com cache incremental por hash. */
import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { promisify } from 'node:util';
import ffmpegPath from 'ffmpeg-static';
import sharp from 'sharp';
import { slugify } from './slug';
import { AUDIO_EXT, IMAGE_EXT, baseName } from './vault';
import type { AudioRef, MediaRef } from '../../src/lib/content-types';

const run = promisify(execFile);

export interface MediaResult {
  /** chave: nome original ("Sonata.png") */
  media: Record<string, MediaRef>;
  audio: Record<string, AudioRef>;
  stats: { images: number; imagesEncoded: number; audio: number; audioEncoded: number };
}

const MAX_WIDTH = 1600;
/** mapas precisam de resolução para o zoom do /mapa */
const MAP_MAX_WIDTH = 4096;
const isMap = (name: string) => /^mapa/i.test(name);
const THUMB_WIDTH = 480;

function hash8(buf: Buffer): string {
  return createHash('sha1').update(buf).digest('hex').slice(0, 8);
}

async function exists(p: string): Promise<boolean> {
  return fs.access(p).then(() => true, () => false);
}

async function pool<T>(items: T[], limit: number, fn: (item: T) => Promise<void>): Promise<void> {
  let next = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (next < items.length) await fn(items[next++]);
  });
  await Promise.all(workers);
}

async function processImage(vaultDir: string, outDir: string, rel: string, result: MediaResult): Promise<void> {
  const buf = await fs.readFile(path.join(vaultDir, rel));
  const name = path.posix.basename(rel);
  const maxW = isMap(name) ? MAP_MAX_WIDTH : MAX_WIDTH;
  const stem = `${slugify(baseName(rel)) || 'img'}${isMap(name) ? '-hd' : ''}-${hash8(buf)}`;
  const full = path.join(outDir, `${stem}.webp`);
  const thumb = path.join(outDir, `${stem}-thumb.webp`);

  const meta = await sharp(buf).metadata();
  const swap = (meta.orientation ?? 1) >= 5;
  const srcW = (swap ? meta.height : meta.width) ?? 0;
  const srcH = (swap ? meta.width : meta.height) ?? 0;
  if (!srcW || !srcH) throw new Error('dimensões ilegíveis');
  const w = Math.min(srcW, maxW);
  const h = Math.round((srcH * w) / srcW);

  if (!(await exists(full)) || !(await exists(thumb))) {
    const base = () => sharp(buf).rotate();
    await base().resize({ width: maxW, withoutEnlargement: true }).webp({ quality: isMap(name) ? 86 : 82 }).toFile(full);
    await base().resize({ width: THUMB_WIDTH, withoutEnlargement: true }).webp({ quality: 82 }).toFile(thumb);
    result.stats.imagesEncoded++;
  }
  // transparência real: canal alfa com pixels quase invisíveis
  let alpha = false;
  if (meta.hasAlpha) {
    const st = await sharp(buf).stats();
    alpha = (st.channels[3]?.min ?? 255) < 16;
  }
  result.media[name] = { src: `/media/${stem}.webp`, thumb: `/media/${stem}-thumb.webp`, w, h, name, alpha };
  result.stats.images++;
}

async function processAudio(vaultDir: string, audioDir: string, rel: string, result: MediaResult): Promise<void> {
  const name = path.posix.basename(rel);
  const ext = path.extname(rel).toLowerCase();
  const buf = await fs.readFile(path.join(vaultDir, rel));
  const stem = `${slugify(baseName(rel)) || 'audio'}-${hash8(buf)}`;
  const outExt = ext === '.wav' ? '.mp3' : ext;
  const outFile = path.join(audioDir, `${stem}${outExt}`);

  if (!(await exists(outFile))) {
    if (ext === '.wav') {
      if (!ffmpegPath) throw new Error('ffmpeg-static indisponível');
      await run(ffmpegPath, ['-y', '-loglevel', 'error', '-i', path.join(vaultDir, rel), '-ac', '1', '-b:a', '96k', outFile]);
    } else {
      await fs.writeFile(outFile, buf);
    }
    result.stats.audioEncoded++;
  }
  result.audio[name] = { src: `/media/audio/${stem}${outExt}`, name };
  result.stats.audio++;
}

async function pruneUnused(dir: string, keep: Set<string>, pattern: RegExp): Promise<void> {
  if (!(await exists(dir))) return;
  for (const entry of await fs.readdir(dir, { withFileTypes: true })) {
    if (entry.isFile() && pattern.test(entry.name) && !keep.has(entry.name)) await fs.rm(path.join(dir, entry.name));
  }
}

export async function buildMedia(vaultDir: string, files: string[], publicDir: string): Promise<MediaResult> {
  const outDir = path.join(publicDir, 'media');
  const audioDir = path.join(outDir, 'audio');
  await fs.mkdir(audioDir, { recursive: true });

  const result: MediaResult = {
    media: {},
    audio: {},
    stats: { images: 0, imagesEncoded: 0, audio: 0, audioEncoded: 0 },
  };
  const ext = (f: string) => path.extname(f).toLowerCase();

  await pool(
    files.filter((f) => IMAGE_EXT.has(ext(f))),
    4,
    async (rel) => {
      try {
        await processImage(vaultDir, outDir, rel, result);
      } catch (err) {
        console.warn(`  aviso: imagem ignorada ${rel}: ${(err as Error).message}`);
      }
    },
  );
  await pool(
    files.filter((f) => AUDIO_EXT.has(ext(f))),
    2,
    async (rel) => {
      try {
        await processAudio(vaultDir, audioDir, rel, result);
      } catch (err) {
        console.warn(`  aviso: áudio ignorado ${rel}: ${(err as Error).message.split('\n')[0]}`);
      }
    },
  );

  const keepImg = new Set(Object.values(result.media).flatMap((m) => [m.src, m.thumb].map((s) => path.posix.basename(s))));
  const keepAudio = new Set(Object.values(result.audio).map((a) => path.posix.basename(a.src)));
  await pruneUnused(outDir, keepImg, /-[0-9a-f]{8}(-thumb)?\.webp$/);
  await pruneUnused(audioDir, keepAudio, /-[0-9a-f]{8}\.(mp3|ogg|m4a)$/);
  return result;
}
