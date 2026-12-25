/**
 * As outras três paredes de um lugar, enquanto não existem pinturas próprias para elas.
 * Saem todas da mesma arte do vault (metades espelhadas), então combinam em luz, traço e perspectiva.
 * Quando chegar a imagem de verdade, ela entra em LUGARES (scripts/lugar.mjs) e isto aqui deixa de ser usado.
 */
import sharp from 'sharp';

const svg = (w, h, dentro) => Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">${dentro}</svg>`);
const n = (v) => v.toFixed(1);

/** Dobra uma metade da arte ao meio: vira um corredor simétrico. Devolve a imagem com w de largura, o horizonte
 * e de onde veio cada ponto (a coluna da dobra e o sentido), que é o que dá a profundidade. */
async function corredor(arte, { x, largura, lado, w, fuga }) {
  const { height: H } = await sharp(arte).metadata();
  const meio = Math.round(w / 2);
  const k = meio / largura;
  const h = Math.round(H * k);
  const metade = await sharp(arte).extract({ left: x, top: 0, width: largura, height: H }).resize(meio, h, { kernel: 'lanczos3', fit: 'fill' }).png().toBuffer();
  const outra = await sharp(metade).flop().png().toBuffer();
  const [esq, dir] = lado === 'dir' ? [outra, metade] : [metade, outra];
  const png = await sharp({ create: { width: w, height: h, channels: 3, background: '#000' } }).composite([{ input: esq, left: 0, top: 0 }, { input: dir, left: meio, top: 0 }]).png().toBuffer();
  return { png, w, h, k, horizonte: Math.round(fuga * k), dobra: lado === 'dir' ? x : x + largura, sinal: lado === 'dir' ? 1 : -1 };
}

/** Transepto do altar pequeno: a metade direita da nave, dobrada. */
export const altar = (arte, _, w, fuga) => corredor(arte, { x: 470, largura: 266, lado: 'dir', w, fuga });

/** O arco de dentro da pintura da cúpula, recortado com beira de aguada. `dentro` (svg nas medidas do arco original) muda o que há no vão. */
const ARCO = { x: 150, y: 262, w: 264, h: 664 };
async function arco(janela, lw, cor, dentro) {
  const k = lw / ARCO.w;
  const lh = Math.round(ARCO.h * k);
  let base = await sharp(janela).extract({ left: ARCO.x, top: ARCO.y, width: ARCO.w, height: ARCO.h }).resize(lw, lh, { kernel: 'lanczos3', fit: 'fill' }).modulate(cor).png().toBuffer();
  if (dentro) base = await sharp(base).composite([{ input: svg(lw, lh, `<g transform="scale(${k})">${dentro}</g>`) }]).removeAlpha().png().toBuffer();
  const mascara = svg(lw, lh, `<defs><filter id="f" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="${n(lw * 0.018)}"/></filter></defs>
    <path d="M${n(lw * 0.04)} ${lh}V${n(lh * 0.42)}Q${n(lw * 0.1)} ${n(lh * 0.16)} ${n(lw / 2)} ${n(lh * 0.03)}Q${n(lw * 0.9)} ${n(lh * 0.16)} ${n(lw * 0.96)} ${n(lh * 0.42)}V${lh}Z" fill="#fff" filter="url(#f)"/>`);
  return { lh, png: await sharp(base).joinChannel(await sharp(mascara).extractChannel(3).toBuffer()).png().toBuffer() };
}

/** Transepto do vitral: a metade esquerda, com a janela da Cúpula do Sol no fundo. */
export async function vitral(arte, janela, w, fuga) {
  const c = await corredor(arte, { x: 0, largura: 258, lado: 'esq', w, fuga });
  const lw = Math.round(w * 0.47);
  const a = await arco(janela, lw, { saturation: 0.72, brightness: 0.96 });
  const topo = Math.round(c.horizonte + c.k * 48 - a.lh);
  const png = await sharp(c.png).composite([{ input: a.png, left: Math.round((w - lw) / 2), top: topo }]).png().toBuffer();
  return { ...c, png, painel: [lw / 2, topo, topo + a.lh] };
}

/** A parede por onde se entra: o mesmo arco, com a flor de vidro só em cima e a porta aberta para a rua embaixo. */
export async function porta(arte, janela, w, fuga) {
  const c = await corredor(arte, { x: 0, largura: 250, lado: 'esq', w, fuga });
  const lw = Math.round(w * 0.5);
  // vão do arco: x 47 a 219; a verga fica em y 372
  const [e, d, v, b] = [47, 219, 372, 664];
  const telhados = [[0, 0.2], [0.24, 0.2], [0.24, 0.3], [0.3, 0.42], [0.36, 0.3], [0.36, 0.16], [0.46, 0.16], [0.46, 0.24], [0.5, 0.31], [0.54, 0.24], [0.54, 0.13], [0.64, 0.13], [0.64, 0.33], [0.68, 0.46], [0.72, 0.33], [0.72, 0.22], [1, 0.22]];
  const rua = `M${e} ${b}` + telhados.map(([x, y]) => `L${n(e + x * (d - e))} ${n(b - y * (b - v))}`).join('') + `L${d} ${b}Z`;
  const folha = (x0, s) => {
    const x = (k) => n(x0 + s * k);
    const linhas = [9, 18, 27].map((k) => `<path d="M${x(k)} ${v + k * 0.35}V${b}" stroke="#0b0705" stroke-width="1.1"/>`).join('');
    const ferro = [0.2, 0.55, 0.86].map((t) => `<path d="M${x(0)} ${n(v + (b - v) * t)}L${x(33)} ${n(v + 12 + (b - v - 12) * t)}" stroke="#6d4f2a" stroke-width="3"/>`).join('');
    return `<path d="M${x(0)} ${v}L${x(36)} ${v + 13}V${b}H${x(0)}Z" fill="#241710"/>${linhas}${ferro}<path d="M${x(36)} ${v + 13}V${b}" stroke="#f0c88c" stroke-width="1.4"/>`;
  };
  const dentro = `<defs>
      <linearGradient id="ceu" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#c9ccd8"/><stop offset=".5" stop-color="#fff3da"/><stop offset="1" stop-color="#ffdca2"/></linearGradient>
      <linearGradient id="verga" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#4a3423"/><stop offset=".3" stop-color="#6d4e33"/><stop offset="1" stop-color="#1d120b"/></linearGradient>
      <filter id="longe" x="-10%" y="-10%" width="120%" height="120%"><feGaussianBlur stdDeviation="1.6"/></filter>
      <filter id="luz" x="-60%" y="-60%" width="220%" height="220%"><feGaussianBlur stdDeviation="16"/></filter>
      <clipPath id="flor"><path d="M${e} ${v}V250Q62 196 133 158Q204 196 ${d} 250V${v}Z"/></clipPath><clipPath id="vao"><rect x="${e}" y="${v}" width="${d - e}" height="${b - v}"/></clipPath></defs>
    <rect width="264" height="664" fill="#120b10" opacity=".34"/>
    <path clip-path="url(#flor)" d="M0 0H264V664H0Z" fill="#241a26" opacity=".28"/>
    <g clip-path="url(#vao)"><rect x="${e}" y="${v}" width="${d - e}" height="${b - v}" fill="url(#ceu)"/><path d="${rua}" fill="#a98f78" filter="url(#longe)"/>${folha(e, 1)}${folha(d, -1)}</g>
    <rect x="${e - 9}" y="${v - 15}" width="${d - e + 18}" height="17" fill="url(#verga)"/><path d="M${e - 9} ${v - 15}H${d + 9}M${e - 9} ${v + 2}H${d + 9}" stroke="#140d08" stroke-width="1.6"/>
    <ellipse cx="133" cy="${n((v + b) / 2 + 30)}" rx="46" ry="120" fill="#fff0cf" opacity=".5" filter="url(#luz)"/>`;
  const a = await arco(janela, lw, { saturation: 0.55, brightness: 0.8 }, dentro);
  const topo = Math.round(c.horizonte + c.k * 92 - a.lh);
  const chao = svg(w, c.h, `<defs><filter id="g" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="${n(w * 0.03)}"/></filter></defs>
    <path d="M${n(w * 0.42)} ${topo + a.lh}H${n(w * 0.58)}L${n(w * 0.7)} ${n(topo + a.lh + w * 0.2)}H${n(w * 0.3)}Z" fill="#ffdfae" opacity=".42" filter="url(#g)"/>`);
  const png = await sharp(c.png).composite([{ input: a.png, left: Math.round((w - lw) / 2), top: topo }, { input: chao, blend: 'screen' }]).png().toBuffer();
  return { ...c, png, painel: [lw / 2, topo, topo + a.lh] };
}
