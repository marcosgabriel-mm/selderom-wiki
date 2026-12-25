/**
 * A coisa que esperava de pé na Igreja de Solis (S015 a S017), redesenhada a partir da miniatura do vault (Skrarag.png, 138 px,
 * pequena demais para usar). Máscara em V que sobe e vira chifre, ombros de foices voltadas para cima, manto comprido.
 * As pecas vão de trás para a frente: cada uma tapa a anterior e tem um lustro e um fio de luz de um lado só.
 * `figura` é o mapa de luz em cinza (a sala é que decide a cor), `corpo` a silhueta e `olhos` só as fendas da máscara.
 */
export const [L, A] = [1000, 1500];

/** curva de Bézier cúbica amostrada, com a normal em cada ponto */
function curva(p, n = 28) {
  return Array.from({ length: n + 1 }, (_, i) => {
    const t = i / n;
    const u = 1 - t;
    const f = (k) => u ** 3 * p[0][k] + 3 * u * u * t * p[1][k] + 3 * u * t * t * p[2][k] + t ** 3 * p[3][k];
    const d = (k) => 3 * u * u * (p[1][k] - p[0][k]) + 6 * u * t * (p[2][k] - p[1][k]) + 3 * t * t * (p[3][k] - p[2][k]);
    const m = Math.hypot(d(0), d(1)) || 1;
    return { t, x: f(0), y: f(1), nx: -d(1) / m, ny: d(0) / m };
  });
}
/** faixa entre dois desvios da curva: de(t) e ate(t), em pixels para o lado da normal */
function faixa(c, de, ate) {
  const p = (q, v) => `${(q.x + q.nx * v).toFixed(1)} ${(q.y + q.ny * v).toFixed(1)}`;
  return `M${c.map((q) => p(q, de(q.t))).join('L')}L${[...c].reverse().map((q) => p(q, ate(q.t))).join('L')}Z`;
}
const cinza = (v) => `rgb(${[0, 0, 0].map(() => Math.round(v * 255)).join()})`;
function sorteio(s) {
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

export function skrarag() {
  const r = sorteio(71);
  const pecas = [];
  const filtros = [];
  /** borrão com a área justa: um filtro do tamanho da folha em cada peça levava meio minuto */
  const borrao = (c, folga, s) => {
    const [xs, ys] = [c.map((q) => q.x), c.map((q) => q.y)];
    const [x0, y0] = [Math.min(...xs) - folga, Math.min(...ys) - folga];
    filtros.push(`<filter id="b${filtros.length}" filterUnits="userSpaceOnUse" x="${x0}" y="${y0}" width="${Math.max(...xs) + folga - x0}" height="${Math.max(...ys) + folga - y0}"><feGaussianBlur stdDeviation="${s}"/></filter>`);
    return `filter="url(#b${filtros.length - 1})"`;
  };
  /**
   * Uma foice: larga na base, ponta fina. `lado` diz em que borda corre o fio de luz (1 ou -1).
   * luz = força do fio; corpo = cinza do meio.
   */
  const foice = (pontos, larga, lado, luz = 0.8, corpo = 0.05, forma = (t) => 1 - t ** 1.5) => {
    const c = curva(pontos);
    const w = (t) => larga * forma(t);
    const afina = (t) => Math.sin(Math.PI * Math.min(1, t * 0.92 + 0.06)) ** 0.8;
    pecas.push(
      `<path d="${faixa(c, (t) => -w(t), w)}" fill="${cinza(corpo)}"/>`,
      `<path d="${faixa(c, (t) => lado * w(t) * 0.95, (t) => lado * w(t) * (0.95 - 0.85 * afina(t)))}" fill="${cinza(luz * 0.3)}" ${borrao(c, larga + 28, 9)}/>`,
      `<path d="${faixa(c, (t) => lado * w(t) * 0.99, (t) => lado * w(t) * (0.99 - 0.24 * afina(t)))}" fill="${cinza(luz)}" ${borrao(c, larga + 6, 1.3)}/>`,
    );
  };
  const fio = (pontos, larga, tom) => pecas.push(`<path d="${faixa(curva(pontos), (t) => -larga * (1 - t), (t) => larga * (1 - t))}" fill="${cinza(tom)}"/>`);
  const x = (v, l) => 500 + v * l;
  const e = (l, ...p) => p.map(([a, b]) => [x(a, l), b]);
  const dois = (f) => [-1, 1].forEach(f);

  // raízes finas que saem de trás da cabeça e dos ombros
  dois((l) => {
    for (let i = 0; i < 12; i++) {
      const [a, b] = [40 + r() * 60, 420 + i * 34];
      const [dx, dy] = [190 + r() * 210, -210 + r() * 130 + i * 20];
      fio(e(l, [a, b], [a + dx * 0.9, b + 30], [a + dx * 0.5, b + dy * 0.7], [a + dx, b + dy]), 9 + r() * 5, 0.03);
    }
  });
  // foices de trás: as mais longas, quase sem luz
  dois((l) => {
    foice(e(l, [120, 640], [330, 650], [440, 520], [430, 250]), 40, -l, 0.3, 0.03);
    foice(e(l, [140, 760], [380, 800], [500, 690], [488, 470]), 44, -l, 0.4, 0.03);
  });
  // manto: panos do lado de fora para dentro
  dois((l) => {
    for (let i = 0; i < 6; i++) {
      const abre = 330 - i * 54;
      foice(e(l, [190 - i * 26, 600 + i * 16], [215 - i * 24, 900], [abre * 0.82, 1120], [abre + 30 * r(), 1500]), 74 - i * 5, -l, 0.2 + 0.07 * (i % 3), 0.035 + 0.006 * i, (t) => 0.62 + 0.5 * t);
    }
  });
  foice([[500, 560], [500, 860], [500, 1150], [500, 1510]], 46, 1, 0.12, 0.03, (t) => 0.7 + 0.5 * t);
  // pescoço e cabeça: cabelo escuro entre os chifres
  pecas.push(`<path d="M418 390C384 440 344 470 318 570L380 660H620L682 570C656 470 616 440 582 390Z" fill="${cinza(0.02)}"/>`);
  pecas.push(`<path d="M424 402C408 306 448 246 506 244C566 246 594 308 576 402C560 470 440 470 424 402Z" fill="${cinza(0.03)}"/>`);
  for (let i = 0; i < 9; i++) fio([[448 + i * 13, 330], [440 + i * 15, 260], [410 + i * 22, 232 - r() * 40], [392 + i * 27, 214 + r() * 60]], 7, i % 3 ? 0.04 : 0.12);
  // braços e as lâminas do antebraço
  dois((l) => {
    foice(e(l, [150, 590], [262, 700], [300, 860], [232, 1080]), 58, l, 0.34, 0.05, (t) => 1 - 0.75 * t);
    foice(e(l, [250, 880], [350, 860], [400, 770], [392, 640]), 26, -l, 0.55);
    foice(e(l, [262, 960], [370, 960], [446, 880], [450, 770]), 24, -l, 0.45);
    for (let i = 0; i < 4; i++) foice(e(l, [218 + i * 12, 1040 - i * 8], [232 + i * 18, 1100], [226 + i * 20, 1160], [186 + i * 26, 1220 - i * 16]), 11, l, 0.5);
  });
  // ombros: foices da frente
  dois((l) => {
    foice(e(l, [70, 660], [260, 690], [402, 600], [398, 392]), 54, -l, 0.62);
    foice(e(l, [60, 600], [230, 610], [330, 520], [318, 312]), 46, -l, 0.78);
    foice(e(l, [50, 548], [180, 556], [248, 470], [236, 330]), 34, -l, 0.6);
    // gola: abas compridas que caem do peito
    foice(e(l, [30, 600], [90, 700], [120, 820], [96, 1010]), 40, l, 0.42, 0.05);
  });
  // chifres: nascem da máscara, abrem e se fecham em cima
  dois((l) => foice(e(l, [22, 610], [250, 470], [262, 210], [118, 6]), 64, -l, 0.95, 0.06, (t) => (0.55 + 1.5 * t * (1 - t) * 1.35) * (1 - t ** 3.2)));
  // a máscara em V
  pecas.push(
    `<path d="M500 520C540 470 560 440 566 410C572 520 548 640 500 742C452 640 428 520 434 410C440 440 460 470 500 520Z" fill="${cinza(0.085)}"/>`,
    `<path d="M500 520C540 470 560 440 566 410C566 452 546 500 500 552C454 500 434 452 434 410C440 440 460 470 500 520Z" fill="${cinza(0.55)}" filter="url(#fio)"/>`,
    `<path d="M500 560L506 742L500 760L494 742Z" fill="${cinza(0.5)}" filter="url(#fio)"/>`,
  );
  // o corpo é a mesma pilha sem as luzes borradas, que passariam da silhueta
  const corpo = pecas.filter((p) => !p.includes('filter='));
  const olhos = [];
  dois((l) => {
    for (const [a, b, c, d, g] of [[13, 604, 48, 514, 8], [9, 644, 38, 572, 6.5], [6, 680, 27, 624, 5]]) olhos.push(faixa(curva([[x(a, l), b], [x(a + 5, l), b - 26], [x(c - 4, l), d + 26], [x(c, l), d]], 14), (t) => -g * Math.sin(Math.PI * t), (t) => g * Math.sin(Math.PI * t)));
  });
  const svg = (d) =>
    Buffer.from(
      `<svg xmlns="http://www.w3.org/2000/svg" width="${L}" height="${A}"><defs>${filtros.join('')}<filter id="fio" filterUnits="userSpaceOnUse" x="380" y="380" width="240" height="420"><feGaussianBlur stdDeviation="1.3"/></filter><filter id="mao" filterUnits="userSpaceOnUse" x="0" y="0" width="1000" height="1500"><feTurbulence type="fractalNoise" baseFrequency="0.006 0.009" numOctaves="3" seed="12"/><feDisplacementMap in="SourceGraphic" scale="24" xChannelSelector="R" yChannelSelector="G"/></filter></defs><g filter="url(#mao)">${d}</g></svg>`,
    );
  return { figura: svg(pecas.join('')), corpo: svg(corpo.join('')), olhos: svg(olhos.map((p) => `<path d="${p}" fill="#fff"/>`).join('')) };
}
