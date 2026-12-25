/**
 * Desenha nos retratos da landing o que antes eram filtros de CSS (ver src/lib/assado.ts): a placa só move a textura.
 * Jogador: `<id>` (figura com sombra, ou no tom de ausente/morto) e `<id>-camada<n>`.
 * Filha: `<id>` (silhueta com contorno, se não revelada), `-foco` (contorno ciano), `-apaga` (preto que escurece quem
 * saiu do foco) e `-reflexo` (metade de baixo, ondulada). Os números de `px` são os mesmos que estavam no CSS.
 */
import { createHash } from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import sharp, { type Sharp } from 'sharp';
import { assado, CAIXA, FOLGA_FILHA, folgaCamada } from '../../src/lib/assado';

/** mude quando mudar o desenho: refaz tudo */
const VERSAO = 2;
/** largura do arco e altura das Filhas (px de CSS) em que os filtros foram desenhados */
const ARCO = 460;
const FILHA = 450;

type Status = 'ativo' | 'ausente' | 'morto';
type Camada = { src: string; largura: number; desfoque?: number; esfumar?: boolean };
type Jogador = { id: string; status: Status; recorte?: string; escala?: number; esfumar?: boolean; camadas?: Camada[] };
type Filha = { id: string; revelado: boolean; morto: boolean; recorte?: string; brilho?: string };
interface Tela { d: Buffer; w: number; h: number }

const cru = (t: Tela) => sharp(t.d, { raw: { width: t.w, height: t.h, channels: 4 } });
const ler = async (img: Sharp): Promise<Tela> => {
  const { data, info } = await img.ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return { d: data, w: info.width, h: info.height };
};
const vazia = (w: number, h: number): Tela => ({ d: Buffer.alloc(w * h * 4), w, h });
/** põe `t` numa tela w×h, na posição x,y */
const por = (t: Tela, w: number, h: number, x: number, y: number) => {
  const s = vazia(w, h);
  for (let j = Math.max(0, -y); j < t.h && j + y < h; j++) {
    const de = Math.max(0, -x);
    const ate = Math.min(t.w, w - x);
    if (ate > de) t.d.copy(s.d, ((j + y) * w + x + de) * 4, (j * t.w + de) * 4, (j * t.w + ate) * 4);
  }
  return s;
};
const borrar = async (t: Tela, sigma: number) => (sigma < 0.3 ? t : ler(cru(t).blur(sigma)));

/** a silhueta de `t` numa cor só */
function tinta(t: Tela, [r, g, b]: number[]) {
  const s = vazia(t.w, t.h);
  for (let i = 0; i < t.d.length; i += 4) {
    s.d[i] = r;
    s.d[i + 1] = g;
    s.d[i + 2] = b;
    s.d[i + 3] = t.d[i + 3];
  }
  return s;
}
function apagar(t: Tela, opacidade: number) {
  const d = Buffer.from(t.d);
  for (let i = 3; i < d.length; i += 4) d[i] = Math.round(d[i] * opacidade);
  return { ...t, d };
}

// as mesmas contas das funções de filtro do CSS, uma de cada vez porque o CSS corta em 0..255 a cada passo
type Passo = (img: Sharp) => Sharp;
const saturate = (s: number): Passo => (img) =>
  img.recomb([
    [0.213 + 0.787 * s, 0.715 - 0.715 * s, 0.072 - 0.072 * s],
    [0.213 - 0.213 * s, 0.715 + 0.285 * s, 0.072 - 0.072 * s],
    [0.213 - 0.213 * s, 0.715 - 0.715 * s, 0.072 + 0.928 * s],
  ]);
const sepia = (q: number): Passo => {
  const k = 1 - q;
  return (img) =>
    img.recomb([
      [0.393 + 0.607 * k, 0.769 - 0.769 * k, 0.189 - 0.189 * k],
      [0.349 - 0.349 * k, 0.686 + 0.314 * k, 0.168 - 0.168 * k],
      [0.272 - 0.272 * k, 0.534 - 0.534 * k, 0.131 + 0.869 * k],
    ]);
};
const brightness = (b: number): Passo => (img) => img.linear([b, b, b, 1], [0, 0, 0, 0]);
const contrast = (c: number): Passo => (img) => img.linear([c, c, c, 1], [127.5 * (1 - c), 127.5 * (1 - c), 127.5 * (1 - c), 0]);
async function cor(t: Tela, ...passos: Passo[]) {
  for (const p of passos) t = await ler(p(cru(t)));
  return t;
}

/** drop-shadow: a silhueta borrada, deslocada, por trás */
async function sombra(t: Tela, dy: number, sigma: number, [r, g, b]: number[], forca: number) {
  // borrão largo não tem detalhe: feito num quarto do tamanho, sai igual e muito mais rápido
  const k = sigma > 8 ? 4 : 1;
  const alfa = sharp(await cru(t).extractChannel(3).raw().toBuffer(), { raw: { width: t.w, height: t.h, channels: 1 } });
  const [w, h] = [Math.ceil(t.w / k), Math.ceil(t.h / k)];
  const pequena = await alfa.resize(w, h, { fit: 'fill' }).blur(Math.max(0.3, sigma / k)).extractChannel(0).raw().toBuffer();
  const mancha = await sharp(pequena, { raw: { width: w, height: h, channels: 1 } }).resize(t.w, t.h, { fit: 'fill' }).extractChannel(0).raw().toBuffer();
  const s = vazia(t.w, t.h);
  const desce = Math.round(dy);
  for (let y = 0; y < t.h; y++) {
    const yy = y - desce;
    const linha = yy >= 0 && yy < t.h ? yy * t.w : -1;
    for (let x = 0; x < t.w; x++) {
      const i = (y * t.w + x) * 4;
      const a = t.d[i + 3] / 255;
      const as = linha < 0 ? 0 : (mancha[linha + x] / 255) * forca * (1 - a);
      const o = a + as;
      if (!o) continue;
      s.d[i] = Math.round((t.d[i] * a + r * as) / o);
      s.d[i + 1] = Math.round((t.d[i + 1] * a + g * as) / o);
      s.d[i + 2] = Math.round((t.d[i + 2] * a + b * as) / o);
      s.d[i + 3] = Math.round(o * 255);
    }
  }
  return s;
}

/** some nas bordas da caixa (x, y, w, h); fora dela não sobra nada, como na máscara do CSS */
function esfumar(t: Tela, cx: number, cy: number, cw: number, ch: number, m: { topo: number; base: number; lado: number }) {
  const rampa = (v: number, a: number, b: number) => Math.max(0, Math.min(1, Math.min(v / a, (1 - v) / b)));
  for (let y = 0; y < t.h; y++)
    for (let x = 0; x < t.w; x++) {
      const i = (y * t.w + x) * 4 + 3;
      if (t.d[i]) t.d[i] = Math.round(t.d[i] * rampa((y + 0.5 - cy) / ch, m.topo, m.base) * rampa((x + 0.5 - cx) / cw, m.lado, m.lado));
    }
  return t;
}

async function figura(p: Jogador, arq: Buffer): Promise<Tela> {
  const { width, height } = await sharp(arq).metadata();
  const escala = p.escala ?? 1;
  const cabe = Math.min(CAIXA.largura, (CAIXA.altura * width) / height); // object-fit: contain
  const R = Math.min(width / cabe, 760 * Math.min(1.35, escala)); // px da imagem por largura de arco
  const css = R / (ARCO * escala);
  const [cw, ch] = [Math.round(CAIXA.largura * R), Math.round(CAIXA.altura * R)];
  const [lado, topo, base] = [CAIXA.lado * R, CAIXA.topo * R, CAIXA.base * R].map(Math.round);
  const fig = await ler(sharp(arq).resize(Math.round(cabe * R)));
  let t = por(fig, cw + 2 * lado, ch + topo + base, lado + Math.round((cw - fig.w) / 2), topo + ch - fig.h);
  if (p.status === 'ativo') t = await sombra(t, 30 * css, 40 * css, PRETO, 0.45);
  else if (p.status === 'ausente') t = await borrar(apagar(await cor(t, saturate(0.35), brightness(0.85)), 0.85), 0.4 * css);
  else t = await cor(t, sepia(0.75), saturate(0.6), contrast(1.05), brightness(0.8));
  return p.esfumar ? esfumar(t, lado, topo, cw, ch, { topo: 0.07, base: 0.14, lado: 0.06 }) : t;
}

async function camada(p: Jogador, c: Camada, arq: Buffer): Promise<Tela> {
  const { width } = await sharp(arq).metadata();
  const css = Math.min(width / ((c.largura / 100) * ARCO), 1.65);
  const img = await ler(sharp(arq).resize(Math.round((c.largura / 100) * ARCO * css)));
  // a sombra é cortada pela máscara das esfumadas: desenha com folga e devolve só a caixa
  const folga = Math.round(folgaCamada({ largura: c.largura }, p.status) * img.w);
  let t = await borrar(por(img, img.w + 2 * folga, img.h + 2 * folga, folga, folga), (c.desfoque ?? 0) * css);
  if (p.status === 'ativo') t = await sombra(t, 24 * css, 30 * css, PRETO, 0.5);
  else if (p.status === 'ausente') t = apagar(await cor(t, saturate(0.55), brightness(0.9)), 0.85);
  else t = await cor(t, sepia(0.6), saturate(0.7), brightness(0.85));
  if (!c.esfumar) return t;
  return por(esfumar(t, folga, folga, img.w, img.h, { topo: 0.12, base: 0.12, lado: 0.12 }), img.w, img.h, -folga, -folga);
}

const PRETO = [0, 0, 0];
const OSSO = [236, 231, 220];
const CIANO = [55, 248, 251];

/** ruído suave de duas oitavas, -0.5..0.5 (fx, fy em ciclos por ponto) */
function ruido(semente: number, fx: number, fy: number) {
  const g = (x: number, y: number) => {
    const s = Math.sin(x * 127.1 + y * 311.7 + semente * 74.7) * 43758.5453;
    return s - Math.floor(s) - 0.5;
  };
  const uma = (x: number, y: number) => {
    const [x0, y0] = [Math.floor(x), Math.floor(y)];
    const f = (v: number) => v * v * (3 - 2 * v);
    const [a, b] = [f(x - x0), f(y - y0)];
    return (g(x0, y0) * (1 - a) + g(x0 + 1, y0) * a) * (1 - b) + (g(x0, y0 + 1) * (1 - a) + g(x0 + 1, y0 + 1) * a) * b;
  };
  return (x: number, y: number) => (uma(x * fx, y * fy) + 0.5 * uma(x * fx * 2, y * fy * 2)) / 1.5;
}

/** a metade de baixo da figura, como a água a devolve; o CSS só vira de cabeça para baixo */
async function reflexo(f: Filha, fig: Tela, brilho: Tela | null): Promise<Tela> {
  const css = fig.h / FILHA;
  let t = fig;
  if (!f.revelado) t = await sombra(tinta(t, PRETO), 0, css, OSSO, 0.4);
  if (f.morto && f.revelado) t = await cor(t, saturate(0));
  if (brilho) t = await ler(cru(t).composite([{ input: await cru(apagar(brilho, 0.65)).png().toBuffer(), blend: 'screen' }]));
  const [nx, ny] = [ruido(4, 0.004 / css, 0.07 / css), ruido(9, 0.004 / css, 0.07 / css)];
  const meio = Math.round(t.h / 2);
  const s = vazia(t.w, t.h - meio);
  for (let y = meio; y < t.h; y++) {
    // máscara: inteira na linha d'água, 40% a 22% da altura, nada a 50%
    const v = (t.h - y) / t.h;
    const m = v < 0.22 ? 1 - (0.6 * v) / 0.22 : Math.max(0, 0.4 * (1 - (v - 0.22) / 0.28));
    for (let x = 0; x < t.w; x++) {
      const sx = Math.round(x + 16 * css * nx(x, y));
      const sy = Math.min(t.h - 1, Math.round(y + 16 * css * ny(x, y)));
      if (sx < 0 || sx >= t.w) continue;
      const [de, para] = [(sy * t.w + sx) * 4, ((y - meio) * t.w + x) * 4];
      t.d.copy(s.d, para, de, de + 3);
      s.d[para + 3] = Math.round(t.d[de + 3] * m);
    }
  }
  return borrar(s, 0.7 * css);
}

async function filha(f: Filha, arq: Buffer, brilho: Buffer | null): Promise<Record<string, Tela>> {
  // a silhueta não precisa de tanta resolução; a pintada fica inteira
  const fig = await ler(sharp(arq).resize({ height: f.revelado ? 1400 : 1050, withoutEnlargement: true }));
  const css = fig.h / FILHA;
  const [fx, fy] = [Math.round(fig.w * FOLGA_FILHA), Math.round(fig.h * FOLGA_FILHA)];
  const folgada = por(fig, fig.w + 2 * fx, fig.h + 2 * fy, fx, fy);
  const pecas: Record<string, Tela> = {};
  const contorno = async (c: number[]) => sombra(await sombra(tinta(folgada, PRETO), 0, css, c, c === CIANO ? 0.55 : 0.5), -3 * css, 14 * css, c, 0.12);
  if (!f.revelado) {
    pecas[''] = await contorno(OSSO);
    pecas.foco = await contorno(CIANO);
  }
  // a morta queima num canvas, que escurece sozinho
  if (!(f.revelado && f.morto)) pecas.apaga = tinta(pecas[''] ?? folgada, PRETO);
  const meia = await ler(cru(fig).resize({ height: 700 }));
  pecas.reflexo = await reflexo(f, meia, brilho && (await ler(sharp(brilho).resize(meia.w, meia.h, { fit: 'fill' }))));
  return pecas;
}

/** devolve quantas peças foram redesenhadas; o que não mudou vem do cache */
export async function assarRetratos(raiz: string): Promise<{ total: number; novas: number }> {
  const pasta = path.join(raiz, 'public/media/assado');
  await fs.mkdir(pasta, { recursive: true });
  const json = async (f: string) => JSON.parse(await fs.readFile(f, 'utf8'));
  const cache: Record<string, string> = await json(path.join(pasta, 'cache.json')).catch(() => ({}));
  const { personagens } = (await json(path.join(raiz, 'content/personagens.json'))) as { personagens: Jogador[] };
  const { filhas } = (await json(path.join(raiz, 'content/antagonistas.json'))) as { filhas: Filha[] };
  const abrir = (src: string) => fs.readFile(path.join(raiz, 'public', src));
  const agora: Record<string, string> = {};
  let novas = 0;

  /** `pecas` devolve { sufixo: tela }; a chave junta os arquivos de origem e tudo o que muda o desenho */
  const tarefa = async (id: string, fontes: Buffer[], dados: unknown, nomes: string[], pecas: () => Promise<Record<string, Tela>>) => {
    const h = createHash('sha1').update(JSON.stringify([VERSAO, CAIXA, FOLGA_FILHA, dados]));
    fontes.forEach((b) => h.update(b));
    const chave = h.digest('hex').slice(0, 12);
    const arquivos = nomes.map((n) => path.basename(assado(id, n)));
    const prontas = await Promise.all(arquivos.map((a) => cache[a] === chave && fs.access(path.join(pasta, a)).then(() => true, () => false)));
    arquivos.forEach((a) => (agora[a] = chave));
    if (prontas.every(Boolean)) return;
    for (const [n, t] of Object.entries(await pecas())) {
      await cru(t).webp({ quality: 84, alphaQuality: 88 }).toFile(path.join(pasta, path.basename(assado(id, n))));
      novas++;
    }
  };

  const fila = [
    ...personagens.filter((p) => p.recorte).map((p) => async () => {
      const arq = await abrir(p.recorte!);
      await tarefa(p.id, [arq], [p.status, p.escala, p.esfumar], [''], async () => ({ '': await figura(p, arq) }));
      for (const [i, c] of (p.camadas ?? []).entries()) {
        const b = await abrir(c.src);
        await tarefa(p.id, [b], [p.status, c.largura, c.desfoque, c.esfumar], [`camada${i}`], async () => ({ [`camada${i}`]: await camada(p, c, b) }));
      }
    }),
    ...filhas.filter((f) => f.recorte).map((f) => async () => {
      const arq = await abrir(f.recorte!);
      const brilho = f.brilho ? await abrir(f.brilho) : null;
      const nomes = [...(f.revelado ? [] : ['', 'foco']), ...(f.revelado && f.morto ? [] : ['apaga']), 'reflexo'];
      await tarefa(f.id, brilho ? [arq, brilho] : [arq], [f.revelado, f.morto], nomes, () => filha(f, arq, brilho));
    }),
  ];
  // quatro por vez: a conversão para webp é nativa e aproveita os núcleos
  await Promise.all(Array.from({ length: 4 }, async () => { for (let t = fila.shift(); t; t = fila.shift()) await t(); }));
  // quem saiu ou mudou de estado não deixa arquivo velho (o contorno de uma filha já revelada, por exemplo)
  for (const a of await fs.readdir(pasta)) if (a !== 'cache.json' && !agora[a]) await fs.rm(path.join(pasta, a));
  await fs.writeFile(path.join(pasta, 'cache.json'), JSON.stringify(agora));
  return { total: Object.keys(agora).length, novas };
}
