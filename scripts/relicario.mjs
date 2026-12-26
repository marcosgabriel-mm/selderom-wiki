#!/usr/bin/env node
/**
 * Leva um objeto do Blender para o site: comprime o modelo, converte os mapas e anota os pivôs.
 *
 *   blender -b --factory-startup -P scripts/relicario/orbe.py -- /tmp/orbe
 *   node scripts/relicario.mjs orbe-verde /tmp/orbe
 *
 * Sai em public/relicario/<id>/ (versionado): modelo.glb, os mapas grandes e os do celular em p/.
 * O gltf-transform vem do npx na hora: só quem mexe no modelo precisa dele.
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

const [, , id, origem] = process.argv;
if (!id || !origem) {
  console.error('uso: node scripts/relicario.mjs <id> <pasta que o Blender escreveu>');
  process.exit(1);
}
const raiz = path.resolve(import.meta.dirname, '..');
const destino = path.join(raiz, 'public/relicario', id);
fs.mkdirSync(path.join(destino, 'p'), { recursive: true });

/** largura no computador e no celular; `casca_luz` guarda números, não cor: não pode perder nada */
const LADOS = { casca: [4096, 2048], mec: [2048, 1024], med: [2048, 1024], base: [2048, 1024], mesa: [1024, 512] };
const jeito = (peca, tipo) => (peca === 'casca' && tipo === 'luz' ? { lossless: true, effort: 5 } : { quality: tipo === 'cor' ? 82 : tipo === 'normal' ? 78 : 74, smartSubsample: true, effort: 5 });
await Promise.all(
  fs
    .readdirSync(origem)
    .filter((f) => /^(casca|mec|med|base|mesa)_(cor|normal|sup|luz)\.png$/.test(f))
    .flatMap((f) => {
      const [peca, tipo] = f.slice(0, -4).split('_');
      return LADOS[peca].map((lado, i) =>
        sharp(path.join(origem, f), { limitInputPixels: false })
          .removeAlpha()
          .resize({ width: lado, withoutEnlargement: true })
          .webp(jeito(peca, tipo))
          .toFile(path.join(destino, i ? 'p' : '', `${peca}_${tipo}.webp`)),
      );
    }),
);

// a compressão mexe na matriz de cada peça; os pivôs de verdade são lidos antes dela
const cru = fs.readFileSync(path.join(origem, 'orbe.glb'));
const gltf = JSON.parse(cru.subarray(20, 20 + cru.readUInt32LE(12)).toString());
const curto = (v) => v.map((x) => +x.toFixed(5));
const pecas = Object.fromEntries(
  gltf.nodes.filter((n) => n.mesh !== undefined).map((n) => [n.name, { p: curto(n.translation ?? [0, 0, 0]), q: curto(n.rotation ?? [0, 0, 0, 1]), ...(n.extras?.giro !== undefined && { giro: +n.extras.giro.toFixed(5) }) }]),
);
const extra = JSON.parse(fs.readFileSync(path.join(origem, 'orbe.json'), 'utf8'));
fs.writeFileSync(path.join(destino, 'pecas.json'), JSON.stringify({ ...extra, pecas }));
execFileSync('npx', ['-y', '@gltf-transform/cli@4.5.1', 'meshopt', path.join(origem, 'orbe.glb'), path.join(destino, 'modelo.glb'), '--level', 'medium', '--quantize-texcoord', '16'], { stdio: 'inherit' });

const peso = (dir) => fs.readdirSync(dir).filter((f) => f.includes('.')).reduce((s, f) => s + fs.statSync(path.join(dir, f)).size, 0) / 1e6;
console.log(`computador ${peso(destino).toFixed(1)} MB · celular ${(peso(path.join(destino, 'p')) + fs.statSync(path.join(destino, 'modelo.glb')).size / 1e6).toFixed(1)} MB`);
