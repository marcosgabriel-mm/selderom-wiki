import { AdditiveBlending, BufferAttribute, BufferGeometry, Color, NormalBlending, Points, ShaderMaterial, Vector4 } from 'three';
import { personagens } from '../../data';
import { live } from '../../store';
import { HUD_FOV } from './common';

/**
 * Apoio comum dos efeitos de jogador: onde ficam o retrato (arco) e a coluna de texto,
 * para o efeito emoldurar sem cobrir o rosto nem atrapalhar a leitura, e um campo de
 * partículas macias (Points) com os atributos que os efeitos escrevem a cada frame.
 */

export interface Frame {
  /** arco do retrato no plano z=0 do HUD: centro x, centro y, raio x, raio y */
  arch: Vector4;
  /** caixa do texto: centro x, centro y, meia largura, meia altura */
  box: Vector4;
}

export const makeFrame = (): Frame => ({ arch: new Vector4(1e4, 0, 1, 1), box: new Vector4(1e4, 0, 1, 1) });

/** -1: retrato à esquerda (índice par), 1: à direita. */
export function sideOf(id: string): -1 | 1 {
  return personagens.findIndex((p) => p.id === id) % 2 === 0 ? -1 : 1;
}

/** Recalcula arco e caixa de texto (mundo do HUD) a partir do layout do CSS. */
export function updateFrame(f: Frame, side: -1 | 1, W: number, H: number, halfH: number) {
  const k = (2 * halfH) / H;
  if (W > 860) {
    const aw = Math.min(0.34 * W, 460);
    f.arch.set(side * 0.25 * W * k, 0, (aw / 2) * k, ((aw * 1.4) / 2) * k);
    const tw = Math.min(0.4 * W, 520);
    const cx = side < 0 ? 0.93 * W - tw / 2 : 0.07 * W + tw / 2;
    f.box.set((cx - W / 2) * k, 0, (tw / 2) * k, 0.34 * H * k);
  } else {
    const aw = Math.min(0.64 * W, 300);
    const ah = aw * 1.4;
    f.arch.set(0, (H / 2 - (0.12 * H + ah / 2)) * k, (aw / 2) * k, (ah / 2) * k);
    f.box.set(0, (H / 2 - 0.78 * H) * k, 0.47 * W * k, 0.2 * H * k);
  }
}

const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** 0.12 no centro do retrato, ~0.3 sobre o texto, 1 nas bordas. */
export function frameMask(f: Frame, x: number, y: number) {
  const dx = (x - f.arch.x) / f.arch.z;
  const dy = (y - f.arch.y) / f.arch.w;
  const a = smooth(0.7, 1.15, Math.sqrt(dx * dx + dy * dy));
  const n = Math.max(Math.abs(x - f.box.x) / f.box.z, Math.abs(y - f.box.y) / f.box.w);
  const t = smooth(0.8, 1.4, n);
  return (0.12 + 0.88 * a) * (0.3 + 0.7 * t);
}

/** Mesma máscara em GLSL (p em unidades do mundo, z=0). */
export const frameGlsl = /* glsl */ `
uniform vec4 uArch;
uniform vec4 uBox;
float frameMask(vec2 p){
  vec2 d = (p - uArch.xy) / uArch.zw;
  float a = smoothstep(0.7, 1.15, length(d));
  vec2 q = abs(p - uBox.xy) / uBox.zw;
  float t = smoothstep(0.8, 1.4, max(q.x, q.y));
  return (0.12 + 0.88 * a) * (0.3 + 0.7 * t);
}
`;

/** Velocidade do mouse no mundo do HUD, sem alocar. */
export class MouseMotion {
  x = 0;
  y = 0;
  vx = 0;
  vy = 0;
  /** módulo da velocidade, suavizado (unidades/s) */
  speed = 0;
  private ready = false;
  update(mx: number, my: number, dt: number) {
    if (this.ready && dt > 0) {
      const k = Math.min(1, dt * 14);
      const ivx = Math.max(-40, Math.min(40, (mx - this.x) / dt));
      const ivy = Math.max(-40, Math.min(40, (my - this.y) / dt));
      this.vx += (ivx - this.vx) * k;
      this.vy += (ivy - this.vy) * k;
    }
    this.ready = true;
    this.x = mx;
    this.y = my;
    this.speed = Math.sqrt(this.vx * this.vx + this.vy * this.vy);
  }
}

export interface Field {
  points: Points;
  mat: ShaderMaterial;
  pos: Float32Array;
  size: Float32Array;
  alpha: Float32Array;
  heat: Float32Array;
  /** marca os buffers como sujos após escrever */
  commit(): void;
  /** px por unidade de mundo a 1 de distância (depende do tamanho/dpr) */
  setPixels(heightPx: number, dpr: number): void;
  dispose(): void;
}

interface FieldOptions {
  color: string;
  hot: string;
  additive: boolean;
  frame: Frame;
  /** 1 = máscara cheia (padrão); 0 = ignora retrato e texto */
  maskAmount?: number;
}

/** Campo de partículas macias: position + aSize (diâmetro no mundo) + aAlpha + aHeat (cor fria→quente). */
export function createField(count: number, o: FieldOptions): Field {
  const geo = new BufferGeometry();
  const pos = new Float32Array(count * 3);
  const size = new Float32Array(count);
  const alpha = new Float32Array(count);
  const heat = new Float32Array(count);
  geo.setAttribute('position', new BufferAttribute(pos, 3));
  geo.setAttribute('aSize', new BufferAttribute(size, 1));
  geo.setAttribute('aAlpha', new BufferAttribute(alpha, 1));
  geo.setAttribute('aHeat', new BufferAttribute(heat, 1));
  const mat = new ShaderMaterial({
    uniforms: {
      uColor: { value: new Color(o.color) },
      uHot: { value: new Color(o.hot) },
      uK: { value: 600 },
      uWeight: { value: 0 },
      uMaskAmt: { value: o.maskAmount ?? 1 },
      uArch: { value: o.frame.arch },
      uBox: { value: o.frame.box },
    },
    vertexShader: /* glsl */ `
      attribute float aSize, aAlpha, aHeat;
      uniform float uK, uMaskAmt;
      varying float vA, vH;
      ${frameGlsl}
      void main(){
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = max(aSize * uK / (-mv.z), 0.0);
        vA = aAlpha * mix(1.0, frameMask(position.xy), uMaskAmt);
        vH = aHeat;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor, uHot;
      uniform float uWeight;
      varying float vA, vH;
      void main(){
        float d = length(gl_PointCoord - 0.5) * 2.0;
        if (d > 1.0) discard;
        float a = pow(1.0 - d, 1.5);
        gl_FragColor = vec4(mix(uColor, uHot, vH), a * vA * uWeight);
      }
    `,
    transparent: true,
    depthWrite: false,
    depthTest: false,
    blending: o.additive ? AdditiveBlending : NormalBlending,
  });
  const points = new Points(geo, mat);
  points.frustumCulled = false;
  points.renderOrder = 12;
  return {
    points,
    mat,
    pos,
    size,
    alpha,
    heat,
    commit() {
      (geo.attributes.position as BufferAttribute).needsUpdate = true;
      (geo.attributes.aSize as BufferAttribute).needsUpdate = true;
      (geo.attributes.aAlpha as BufferAttribute).needsUpdate = true;
      (geo.attributes.aHeat as BufferAttribute).needsUpdate = true;
    },
    setPixels(heightPx, dpr) {
      mat.uniforms.uK.value = (heightPx * dpr) / (2 * Math.tan(((HUD_FOV / 2) * Math.PI) / 180));
    },
    dispose() {
      geo.dispose();
      mat.dispose();
    },
  };
}

/** Distribuição em [-1,1] com mais densidade nas bordas. */
export const edgeBiased = () => {
  const u = Math.random() * 2 - 1;
  return Math.sign(u) * Math.pow(Math.abs(u), 0.5);
};

/** Fator de escala da quantidade pelo tier. */
export const tierScale = () => (live.tier === 'low' ? 0.5 : 1);
