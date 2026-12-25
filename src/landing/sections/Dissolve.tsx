import { useEffect, useRef, type RefObject } from 'react';

const W = 420;

/**
 * Retrato que vira cinza: conforme o scroll avança, a imagem se desfaz de baixo
 * para cima em pó preto, com uma borda de brasa, e as cinzas sobem.
 * Canvas 2D em resolução baixa (barato e sem shader).
 * `local` é o progresso enquanto ela está em foco; `passou` deixa a foto queimada; `apagar` escurece (0..1).
 */
const QUEIMA = 0.42;

export function Dissolve({ src, local, active, passou, apagar }: { src: string; local: RefObject<number>; active: boolean; passou: boolean; apagar: number }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const state = useRef<{
    img: ImageData | null;
    noise: Float32Array | null;
    out: ImageData | null;
    h: number;
    ash: { x: number; y: number; vx: number; vy: number; life: number }[];
  }>({ img: null, noise: null, out: null, h: 0, ash: [] });
  const parada = useRef(0);
  parada.current = passou ? QUEIMA : 0;
  const tinta = useRef(apagar);
  const ativo = useRef(active);
  ativo.current = active;

  useEffect(() => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      const h = Math.round((img.height / img.width) * W);
      const c = canvas.current;
      if (!c) return;
      c.width = W;
      c.height = h;
      const ctx = c.getContext('2d', { willReadFrequently: true })!;
      ctx.drawImage(img, 0, 0, W, h);
      const data = ctx.getImageData(0, 0, W, h);
      // tons de cinza frios: ela já não pertence a este mundo
      for (let i = 0; i < data.data.length; i += 4) {
        const l = data.data[i] * 0.3 + data.data[i + 1] * 0.59 + data.data[i + 2] * 0.11;
        data.data[i] = l * 0.92;
        data.data[i + 1] = l * 0.95;
        data.data[i + 2] = l;
      }
      state.current.img = data;
      state.current.out = ctx.createImageData(W, h);
      state.current.noise = valueNoise(W, h);
      state.current.h = h;
      draw();
    };
    img.src = src;
  }, [src]);

  // fora de foco: quadro parado no ponto atual (foto queimada), que escurece ou clareia aos poucos
  useEffect(() => {
    if (active) {
      tinta.current = 0;
      return;
    }
    let raf = requestAnimationFrame(function passo() {
      const falta = apagar - tinta.current;
      tinta.current = Math.abs(falta) < 0.01 ? apagar : tinta.current + falta * 0.12;
      draw();
      if (tinta.current !== apagar) raf = requestAnimationFrame(passo);
    });
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [passou, active, apagar]);

  useEffect(() => {
    if (!active) return;
    let raf = 0;
    const loop = () => {
      draw();
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [active]);

  function draw() {
    const s = state.current;
    const c = canvas.current;
    if (!s.img || !s.noise || !s.out || !c) return;
    const ctx = c.getContext('2d')!;
    const h = s.h;
    // limiar sobe com o scroll (de 0.15 até tudo virar pó)
    const queima = ativo.current ? local.current * QUEIMA : parada.current;
    const t = -0.15 + Math.min(1, queima * 1.15) * 1.35;
    const luz = 1 - tinta.current;
    const src = s.img.data;
    const dst = s.out.data;
    const band = 0.045;
    for (let y = 0; y < h; y++) {
      const bias = (y / h) * 0.55; // de baixo para cima
      for (let x = 0; x < W; x++) {
        const i = y * W + x;
        const k = i * 4;
        if (!src[k + 3]) continue; // fundo vazio: mais da metade da imagem
        const n = s.noise[i] * 0.45 + bias;
        const d = n - (1 - t);
        if (d > band) {
          dst[k + 3] = 0;
        } else if (d > 0) {
          // borda de brasa (só onde há figura: num recorte o fundo vazio não queima).
          // Fora de foco a brasa apaga e fica só a borda carbonizada.
          const e = 1 - d / band;
          if (ativo.current) {
            dst[k] = 255 * e + 40;
            dst[k + 1] = 120 * e * e + 20;
            dst[k + 2] = 70 * e * e;
          } else {
            const c = 14 + 26 * e;
            dst[k] = c;
            dst[k + 1] = c * 0.86;
            dst[k + 2] = c * 0.8;
          }
          dst[k + 3] = src[k + 3];
          if (src[k + 3] > 60 && Math.random() < 0.0009 && s.ash.length < 500) {
            s.ash.push({ x, y, vx: (Math.random() - 0.5) * 0.6, vy: -0.4 - Math.random() * 0.9, life: 1 });
          }
        } else {
          dst[k] = src[k] * luz;
          dst[k + 1] = src[k + 1] * luz;
          dst[k + 2] = src[k + 2] * luz;
          dst[k + 3] = src[k + 3];
        }
      }
    }
    ctx.putImageData(s.out, 0, 0);
    // cinzas
    ctx.fillStyle = '#0a0a0a';
    for (let i = s.ash.length - 1; i >= 0; i--) {
      const a = s.ash[i];
      a.x += a.vx + Math.sin(a.y * 0.05) * 0.3;
      a.y += a.vy;
      a.life -= 0.006;
      if (a.life <= 0) {
        s.ash.splice(i, 1);
        continue;
      }
      ctx.globalAlpha = a.life;
      ctx.fillRect(a.x, a.y, 2.2, 2.2);
    }
    ctx.globalAlpha = 1;
  }

  return <canvas ref={canvas} className="dissolve" />;
}

/** ruído de valor com 4 oitavas, normalizado 0..1 */
function valueNoise(w: number, h: number) {
  const out = new Float32Array(w * h);
  let amp = 1;
  let total = 0;
  for (let o = 0; o < 4; o++) {
    const cell = 64 >> o;
    const gw = Math.ceil(w / cell) + 2;
    const gh = Math.ceil(h / cell) + 2;
    const grid = new Float32Array(gw * gh).map(() => Math.random());
    for (let y = 0; y < h; y++) {
      const gy = y / cell;
      const y0 = Math.floor(gy);
      const fy = smooth(gy - y0);
      for (let x = 0; x < w; x++) {
        const gx = x / cell;
        const x0 = Math.floor(gx);
        const fx = smooth(gx - x0);
        const a = grid[y0 * gw + x0];
        const b = grid[y0 * gw + x0 + 1];
        const c = grid[(y0 + 1) * gw + x0];
        const d = grid[(y0 + 1) * gw + x0 + 1];
        out[y * w + x] += amp * (a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy);
      }
    }
    total += amp;
    amp *= 0.5;
  }
  for (let i = 0; i < out.length; i++) out[i] /= total;
  return out;
}

function smooth(t: number) {
  return t * t * (3 - 2 * t);
}
