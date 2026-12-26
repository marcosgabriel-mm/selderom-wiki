#!/usr/bin/env node
/**
 * Receitas de recorte das artes em nanquim de NPCs e vilões: do desenho gerado (vault/Imagens/Geradas) ao site.
 * Uso: node scripts/nanquim.mjs [id ...]        (sem id, refaz todas)
 * Saída: public/recortes/<id>/figura.webp; as Filhas em public/recortes/filhas/<id>.webp (e <id>-brilho.webp).
 * Depois: node scripts/cartas.mjs <id ...>. Se for Filha, também npm run content (reflexo e contorno da landing).
 *
 * `tol`: tolerância do recorte. `vaos`: fundo preso dentro da figura; `--fora` protege pele, cabelo, pano e metal
 * que têm quase a cor do fundo. `lamina` devolve um trecho comido (o florete da Sonata passa sobre o fundo e é do
 * mesmo cinza). `abre`: pontos (x:y) onde sobrou fundo ou sombra de chão que `vaos` não pode apagar sem ferir metal ou pele.
 * `ilhas`: abre todo vão da cor exata do fundo já no recorte, e a beira sai limpa; `fora` (x,y,l,a;...) protege cabelo branco e prata.
 * `some`: quantos px da direita se desfazem, para o que a arte cortou na borda (a corda do Eddie).
 * `veu`: fumaça quase da cor do fundo; a área é recortada à parte, com tolerância baixa, e volta translúcida. `tom`: dose do scripts/tom.mjs, para quem sai desbotado ao lado dos outros.
 * `familia: true`: as Filhas ficam na mesma tela do retrato de família (1050×1400, figura no chão, igual a scripts/filhas.mjs).
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import sharp from 'sharp';

const GERADAS = 'vault/Imagens/Geradas';
const RECEITAS = {
  elise: {
    arte: 'elise-investigadora-com-o-caderno.png',
    tol: 17,
    vaos: ['--tol=9', '--min=24', '--fora=280,20,310,440;290,320,130,130'],
  },
  sonata: {
    arte: 'sonata-com-o-florete-e-o-orbe-verde.png',
    saida: 'public/recortes/filhas/sonata.webp',
    tol: 30,
    vaos: ['--tol=30', '--min=6', '--fora=440,150,160,140;225,660,240,350;400,760,560,400;470,340,170,80'],
    lamina: '790,1027 938,1141 938,1144 790,1040',
    familia: true,
  },
  resonance: {
    arte: 'resonance-cercada-de-olhos.png',
    saida: 'public/recortes/filhas/resonance.webp',
    tol: 40,
    vaos: ['--tol=40', '--min=5', '--fora=90,330,200,180;440,180,130,90;515,300,140,200;400,100,220,110'],
    familia: true,
    brilho: 'public/recortes/filhas/resonance-brilho.webp',
  },
  theo: {
    arte: 'theo-no-salto-com-a-adaga.png',
    tol: 44,
    abre: '752:1338,821:1341,860:1345,890:1341,917:1343,763:1230', // a sombra no chão, entre os dedos e junto da bota
    vaos: ['--tol=30', '--min=6', '--fora=570,130,300,420;765,1030,120,120'],
  },
  weisel: {
    arte: 'weisel-entre-as-partituras-de-cinco-dedos.png',
    tol: 30,
    vaos: ['--tol=30', '--min=6', '--fora=10,370,190,180;380,100,120,120;248,436,50,92'],
    veu: { area: '225,25 340,25 340,150 365,185 400,199 400,206 340,198 225,198', tol: 7, alfa: 0.55 }, // a fumaça
    tom: ['--preto=0', '--branco=1', '--cor=1.3'],
  },
  mia: {
    arte: 'mia-com-a-chave-no-ombro.png',
    tol: 30,
    vaos: ['--tol=30', '--min=6', '--fora=500,90,130,130;500,35,90,45;490,190,60,60;180,240,120,110;690,580,120,120'],
    tom: ['--preto=0.03', '--cor=1.15'],
  },
  't-2': {
    arte: 't-2-erguendo-o-martelo.png',
    tol: 30,
    abre: '549:448,750:699', // entre o cabo do martelo e o corpo
    vaos: ['--tol=30', '--min=6', '--fora=0,0,1081,560;480,560,601,895;370,635,120,130;0,1200,480,255'],
    tom: ['--preto=0.04', '--cor=1.2'],
  },
};
// artes de 25/12/2026 (scripts/gerar.mjs): fundo bem liso, então `ilhas` abre os vãos já no recorte e `vaos` quase nunca é preciso
Object.assign(RECEITAS, {
  mathew: { arte: 'mathew-no-meio-do-soco.png', tol: 30, ilhas: true, tom: ['--preto=0.05', '--branco=1', '--cor=1.05'] },
  eddie: { arte: 'eddie-segurando-a-corda.png', tol: 30, ilhas: true, some: 110, tom: ['--preto=0.05', '--branco=1', '--cor=1.1'] },
  mariah: { arte: 'mariah-com-a-espada-erguida.png', tol: 30, ilhas: true, fora: '320,0,460,210', abre: '606:481', tom: ['--preto=0.07', '--branco=1', '--cor=1.3'] },
  edgar: { arte: 'edgar-de-capa-e-mao-aberta.png', tol: 30, ilhas: true, fora: '535,15,110,65', tom: ['--preto=0.07', '--branco=1', '--cor=1.25'] },
  lucien: { arte: 'lucien-andando-de-espada-baixa.png', tol: 30, ilhas: true, fora: '130,180,200,110;50,835,260,370', abre: '786:89,791:108,794:141,782:121,752:190,622:164', tom: ['--preto=0.06', '--branco=0.95', '--cor=1.25'], vaos: ['--tol=1', '--fios=560,10,260,210'] },
  karl: { arte: 'karl-com-as-runas-no-ar.png', tol: 30, ilhas: true, tom: ['--preto=0.07', '--branco=1', '--cor=1.12'] },
  marcus: { arte: 'marcus-com-o-cristal-de-gelo.png', tol: 30, ilhas: true, fora: '400,15,190,170;520,460,90,110;790,180,85,70', tom: ['--preto=0.08', '--branco=1', '--cor=1.25'] },
  rycard: { arte: 'rycard-parando-a-briga.png', tol: 30, ilhas: true, tom: ['--preto=0.06', '--branco=1', '--cor=1.05'] },
  'rycard-pose': { arte: 'rycard-enxugando-a-caneca.png', saida: 'public/recortes/rycard/pose.webp', tol: 30, ilhas: true, abre: '430:77,423:103,413:111,413:147,404:196', tom: ['--preto=0.06', '--branco=1', '--cor=1.05'] },
  luca: { arte: 'luca-com-a-coqueteleira.png', tol: 30, ilhas: true, tom: ['--preto=0.09', '--branco=1', '--cor=1.2'], vaos: ['--tol=1', '--fios=310,5,240,250'] },
  melissa: { arte: 'melissa-com-as-borboletas-no-ar.png', tol: 30, ilhas: true, tom: ['--preto=0.07', '--branco=1', '--cor=1.15'] },
  'melissa-pose': { arte: 'melissa-erguendo-o-frasco.png', saida: 'public/recortes/melissa/pose.webp', tol: 30, ilhas: true, abre: '484:47,607:135,385:166,372:196,570:257,285:260,568:262,259:272,197:305,203:318,206:326,246:339,194:397,233:406', tom: ['--preto=0.07', '--branco=1', '--cor=1.15'], vaos: ['--tol=1', '--fios=560,40,90,250'] },
  wilhen: { arte: 'wilhen-apontando-com-os-livros.png', tol: 30, ilhas: true, tom: ['--preto=0.06', '--branco=1', '--cor=1.08'] },
  // segunda foto dos jogadores (`pose` na ficha)
  'paimon-pose': { arte: 'paimon-em-pose-com-a-carta-acesa.png', saida: 'public/recortes/paimon/pose.webp', tol: 30, ilhas: true, tom: ['--preto=0.05', '--branco=0.78', '--cor=1.2'] },
  'ophilia-pose': { arte: 'ophilia-em-pose-apoiada-no-arco.png', saida: 'public/recortes/ophilia/pose.webp', tol: 30, ilhas: true, fora: '290,500,70,160;345,625,30,30;385,490,35,40;335,900,90,300' },
  'morgana-pose': { arte: 'morgana-em-pose-com-a-moeda-e-o-florete.png', saida: 'public/recortes/morgana/pose.webp', tol: 30, ilhas: true, tom: ['--preto=0.08', '--branco=0.96', '--cor=1.5'] },
  'zadrak-pose': { arte: 'zadrak-em-pose-com-a-chama-no-dedo.png', saida: 'public/recortes/zadrak/pose.webp', tol: 30, ilhas: true, tom: ['--preto=0.05', '--branco=0.84', '--cor=1.15'] },
  'nico-pose': { arte: 'nico-em-pose-com-o-cajado-nos-ombros.png', saida: 'public/recortes/nico/pose.webp', tol: 30, ilhas: true, tom: ['--preto=0.06', '--branco=0.86', '--cor=1.2'] },
  // Edbell, Ardyn e a Casa das Sombras
  elric: { arte: 'elric-puxando-a-alavanca.png', tol: 26, ilhas: true, fora: '404,188,44,46', tom: ['--preto=0.05', '--branco=1', '--cor=1.1'] },
  arlena: { arte: 'arlena-soltando-o-dirigivel.png', tol: 26, ilhas: true, tom: ['--preto=0.06', '--branco=1', '--cor=1.15'] },
  arvelt: { arte: 'arvelt-com-o-cajado-e-a-mao-erguida.png', tol: 26, ilhas: true, fora: '400,310,190,200', tom: ['--preto=0.05', '--branco=1', '--cor=1.1'] },
  tivran: { arte: 'tivran-mostrando-o-caminho.png', tol: 26, ilhas: true, tom: ['--preto=0.05', '--branco=1', '--cor=1.15'] },
  'tivran-pose': { arte: 'tivran-com-a-mao-no-chapeu.png', saida: 'public/recortes/tivran/pose.webp', tol: 26, ilhas: true, tom: ['--preto=0.05', '--branco=1', '--cor=1.15'] },
  'elric-pose': { arte: 'elric-com-o-relogio-aberto.png', saida: 'public/recortes/elric/pose.webp', tol: 26, ilhas: true, tom: ['--preto=0.05', '--branco=1', '--cor=1.1'] },
  'arlena-pose': { arte: 'arlena-ajeitando-os-oculos.png', saida: 'public/recortes/arlena/pose.webp', tol: 26, ilhas: true, tom: ['--preto=0.06', '--branco=1', '--cor=1.15'] },
  'arvelt-pose': { arte: 'arvelt-apoiado-no-cajado.png', saida: 'public/recortes/arvelt/pose.webp', tol: 26, ilhas: true, fora: '660,185,96,100', tom: ['--preto=0.05', '--branco=1', '--cor=1.1'] },
  // segunda imagem de quem não joga: a pessoa em paz (`outra`, em npcs.json)
  'seraphina-pose': { arte: 'seraphina-com-o-lampiao-e-a-cesta.png', saida: 'public/recortes/seraphina/pose.webp', tol: 30, ilhas: true, tom: ['--preto=0.06', '--branco=1', '--cor=1.15'] },
  'weisel-pose': { arte: 'weisel-ajustando-os-oculos.png', saida: 'public/recortes/weisel/pose.webp', tol: 30, ilhas: true, tom: ['--preto=0.05', '--branco=1', '--cor=1.25'] },
  'mia-pose': { arte: 'mia-com-a-chave-atras-do-pescoco.png', saida: 'public/recortes/mia/pose.webp', tol: 30, ilhas: true, tom: ['--preto=0.05', '--branco=1', '--cor=1.15'] },
  't-2-pose': { arte: 't-2-com-o-passarinho-no-ombro.png', saida: 'public/recortes/t-2/pose.webp', tol: 30, ilhas: true, tom: ['--preto=0.05', '--branco=1', '--cor=1.2'] },
  'mathew-pose': { arte: 'mathew-estalando-os-dedos.png', saida: 'public/recortes/mathew/pose.webp', tol: 30, ilhas: true, tom: ['--preto=0.05', '--branco=1', '--cor=1.05'] },
  'eddie-pose': { arte: 'eddie-olhando-o-ceu.png', saida: 'public/recortes/eddie/pose.webp', tol: 30, ilhas: true, tom: ['--preto=0.05', '--branco=1', '--cor=1.1'] },
  'mariah-pose': { arte: 'mariah-com-a-espada-no-chao.png', saida: 'public/recortes/mariah/pose.webp', tol: 30, ilhas: true, tom: ['--preto=0.07', '--branco=1', '--cor=1.3'] },
  'edgar-pose': { arte: 'edgar-de-bracos-cruzados.png', saida: 'public/recortes/edgar/pose.webp', tol: 30, ilhas: true, fora: '490,20,130,75;510,125,90,60;405,64,58,62', tom: ['--preto=0.07', '--branco=1', '--cor=1.25'] },
  'lucien-pose': { arte: 'lucien-calcando-a-luva.png', saida: 'public/recortes/lucien/pose.webp', tol: 30, ilhas: true, tom: ['--preto=0.06', '--branco=0.95', '--cor=1.25'] },
  'karl-pose': { arte: 'karl-olhando-uma-runa.png', saida: 'public/recortes/karl/pose.webp', tol: 30, ilhas: true, tom: ['--preto=0.07', '--branco=1', '--cor=1.12'] },
  'marcus-pose': { arte: 'marcus-com-o-floco-de-gelo.png', saida: 'public/recortes/marcus/pose.webp', tol: 30, ilhas: true, fora: '484,26,124,92;500,470,110,130', tom: ['--preto=0.08', '--branco=1', '--cor=1.25'] },
  'luca-pose': { arte: 'luca-com-a-bandeja.png', saida: 'public/recortes/luca/pose.webp', tol: 30, ilhas: true, tom: ['--preto=0.09', '--branco=1', '--cor=1.2'] },
  'wilhen-pose': { arte: 'wilhen-com-o-relogio-de-bolso.png', saida: 'public/recortes/wilhen/pose.webp', tol: 30, ilhas: true, tom: ['--preto=0.06', '--branco=1', '--cor=1.08'] },
  'theo-pose': { arte: 'theo-ajeitando-a-luva.png', saida: 'public/recortes/theo/pose.webp', tol: 30, ilhas: true, tom: ['--preto=0.05', '--branco=1', '--cor=1.1'] },
  // e as três do Desconhecido, no fecho da página delas
  'elise-pose': { arte: 'elise-de-livro-e-brasa-na-mao.png', saida: 'public/recortes/elise/pose.webp', tol: 26, ilhas: true },
  'sonata-pose': { arte: 'sonata-apoiada-no-florete.png', saida: 'public/recortes/sonata/pose.webp', tol: 26, ilhas: true, fora: '455,165,100,110;468,640,72,860;340,700,140,340' },
  'resonance-pose': { arte: 'resonance-de-maos-juntas.png', saida: 'public/recortes/resonance/pose.webp', tol: 30, ilhas: true },
});
const LARGURA = 1050;
const ALTURA = 1400;
const ALTO = 1600; // as coordenadas das receitas valem na arte já reduzida a esta altura

const pedidas = process.argv.slice(2);
const tmp = fs.mkdtempSync('/tmp/nanquim-');
for (const [id, r] of Object.entries(RECEITAS)) {
  if (pedidas.length && !pedidas.includes(id)) continue;
  let arte = `${GERADAS}/${r.arte}`;
  if ((await sharp(arte).metadata()).height > ALTO) {
    // o recortar.mjs reduz o que passa disto; reduzindo antes, o vaos.mjs compara imagens do mesmo tamanho
    await sharp(arte).resize({ height: ALTO }).png().toFile(`${tmp}/${id}.png`);
    arte = `${tmp}/${id}.png`;
  }
  const saida = r.saida ?? `public/recortes/${id}/figura.webp`;
  const node = (...a) => execFileSync(process.execPath, a, { stdio: ['ignore', 'ignore', 'inherit'] });
  node('scripts/recortar.mjs', arte, `${tmp}/${id}-a.webp`, String(r.tol), '--fino', ...(r.ilhas ? ['--ilhas=0.00001'] : []), ...(r.fora ? [`--fora=${r.fora}`] : []), ...(r.abre ? [`--vaos=${r.abre}`] : []));
  if (r.vaos) node('scripts/vaos.mjs', arte, `${tmp}/${id}-a.webp`, `${tmp}/${id}-b.webp`, ...r.vaos);
  else fs.renameSync(`${tmp}/${id}-a.webp`, `${tmp}/${id}-b.webp`);
  const { width, height } = await sharp(arte).metadata();
  if (r.tom) node('scripts/tom.mjs', `${tmp}/${id}-b.webp`, `${tmp}/${id}-c.webp`, ...r.tom);
  let figura = await sharp(`${tmp}/${id}-${r.tom ? 'c' : 'b'}.webp`).png().toBuffer();
  if (r.some) {
    const forma = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><defs><linearGradient id="g" gradientUnits="userSpaceOnUse" x1="${width - r.some}" x2="${width - 6}"><stop stop-color="#fff"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient></defs><rect width="${width}" height="${height}" fill="url(#g)"/></svg>`);
    figura = await sharp(figura).composite([{ input: forma, blend: 'dest-in' }]).png().toBuffer();
  }
  if (r.lamina) {
    const forma = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><polygon points="${r.lamina}" fill="#fff"/></svg>`);
    const aco = await sharp(arte).ensureAlpha().composite([{ input: forma, blend: 'dest-in' }]).png().toBuffer();
    figura = await sharp(figura).composite([{ input: aco }]).png().toBuffer();
  }
  if (r.veu) {
    node('scripts/recortar.mjs', arte, `${tmp}/${id}-v.webp`, String(r.veu.tol));
    const forma = (alfa) => Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><polygon points="${r.veu.area}" fill="#fff" fill-opacity="${alfa}"/></svg>`);
    const veu = await sharp(`${tmp}/${id}-v.webp`).composite([{ input: forma(r.veu.alfa), blend: 'dest-in' }]).png().toBuffer();
    figura = await sharp(figura).composite([{ input: forma(1), blend: 'dest-out' }]).png().toBuffer();
    figura = await sharp(figura).composite([{ input: veu }]).png().toBuffer();
  }
  fs.mkdirSync(saida.replace(/\/[^/]+$/, ''), { recursive: true });
  if (!r.familia) {
    await sharp(figura).webp({ quality: 88, alphaQuality: 90 }).toFile(saida);
    console.log(`${id} → ${saida} (${width}×${height})`);
    continue;
  }

  // assenta no chão da tela da família
  const { data, info } = await sharp(figura).raw().toBuffer({ resolveWithObject: true });
  let [x0, y0, x1, y1] = [width, height, 0, 0];
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++)
      if (data[(y * info.width + x) * 4 + 3] > 40) [x0, y0, x1, y1] = [Math.min(x0, x), Math.min(y0, y), Math.max(x1, x), Math.max(y1, y)];
  const caixa = { left: x0, top: y0, width: x1 - x0 + 1, height: y1 - y0 + 1 };
  const s = Math.min((ALTURA * 0.985) / caixa.height, (LARGURA * 0.99) / caixa.width);
  const [fw, fh] = [Math.round(caixa.width * s), Math.round(caixa.height * s)];
  const assentar = async (buf) =>
    sharp({ create: { width: LARGURA, height: ALTURA, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
      .composite([{ input: await sharp(buf).extract(caixa).resize(fw, fh).png().toBuffer(), left: Math.round((LARGURA - fw) / 2), top: ALTURA - fh }]);
  await (await assentar(figura)).webp({ quality: 84, alphaQuality: 90, effort: 6 }).toFile(saida);

  if (r.brilho) {
    // só o vermelho das íris, com o clarão já desenhado na imagem: em CSS, o drop-shadow era refeito a cada quadro
    const so = Buffer.alloc(width * height * 4);
    for (let i = 0; i < width * height; i++) {
      const [R, G, B, A] = data.subarray(i * 4, i * 4 + 4);
      const v = Math.min(1, Math.max(0, (R - Math.max(G, B) * 1.8 - 4) / 36)) * (A / 255);
      so.set([255, 44 + Math.round(30 * v), 48, Math.round(v * 255)], i * 4);
    }
    const olhos = await (await assentar(await sharp(so, { raw: { width, height, channels: 4 } }).png().toBuffer())).png().toBuffer();
    const alfa = await sharp(olhos).extractChannel(3).blur(11).linear(1.5, 0).raw().toBuffer();
    const clarao = await sharp({ create: { width: LARGURA, height: ALTURA, channels: 3, background: '#a3242c' } }).joinChannel(alfa, { raw: { width: LARGURA, height: ALTURA, channels: 1 } }).png().toBuffer();
    await sharp(clarao).composite([{ input: olhos }]).webp({ quality: 80, alphaQuality: 90, effort: 6 }).toFile(r.brilho);
  }
  console.log(`${id} → ${saida} (figura ${fw}×${fh})`);
}
fs.rmSync(tmp, { recursive: true });
