import {
  BufferGeometry,
  ConeGeometry,
  CylinderGeometry,
  DodecahedronGeometry,
  IcosahedronGeometry,
  MeshDepthMaterial,
  MeshLambertMaterial,
  RGBADepthPacking,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Acervo } from './acervo';
import { COMUM, type Uniformes } from './glsl';

/** modelos com raio 1 e o pé em y = 0 */
export function modelo(tipo: number): BufferGeometry {
  const lista: BufferGeometry[] = [];
  const poe = (g: BufferGeometry, y: number) => {
    const h = g.index ? g.toNonIndexed() : g;
    h.translate(0, y, 0);
    h.deleteAttribute('uv');
    lista.push(h);
  };
  if (tipo === 0) {
    const copa = new IcosahedronGeometry(1, 0);
    const p = copa.getAttribute('position');
    for (let i = 0; i < p.count; i++) {
      const k = 0.92 + 0.3 * Math.abs(Math.sin(p.getX(i) * 7.1 + p.getY(i) * 5.3 + p.getZ(i) * 9.7));
      p.setXYZ(i, p.getX(i) * k, p.getY(i) * k * 0.92, p.getZ(i) * k);
    }
    poe(copa, 1.15);
  } else if (tipo === 1) {
    poe(new ConeGeometry(0.95, 1.7, 5), 1.1);
    poe(new ConeGeometry(0.68, 1.4, 5), 2.1);
  } else if (tipo === 3) {
    const g = new IcosahedronGeometry(1, 0);
    g.scale(1.2, 0.75, 1.2);
    poe(g, 0.35);
  } else if (tipo === 4) {
    const g = new DodecahedronGeometry(1, 0);
    const p = g.getAttribute('position');
    // o mesmo canto aparece em várias faces: o deslocamento só depende da posição, para a pedra não abrir
    for (let i = 0; i < p.count; i++) {
      const k = 0.75 + 0.5 * Math.abs(Math.sin(p.getX(i) * 5.1 + p.getY(i) * 8.3 + p.getZ(i) * 3.7));
      p.setXYZ(i, p.getX(i) * k * 1.15, p.getY(i) * k * 0.8, p.getZ(i) * k);
    }
    poe(g, 0.2);
  } else {
    // galhos secos da Eterna Sombra
    for (const [rx, rz, l] of [[0, 0, 2.6], [0.6, 0.4, 1.8], [-0.7, 0.2, 1.6], [0.1, -0.8, 1.7]]) {
      const g = new CylinderGeometry(0.02, 0.17, l, 3, 1, true);
      g.translate(0, l / 2, 0);
      g.rotateX(rx);
      g.rotateZ(rz);
      poe(g, 0);
    }
  }
  const g = mergeGeometries(lista);
  g.computeVertexNormals();
  lista.forEach((x) => x.dispose());
  return g;
}

const CABECA = /* glsl */ `
attribute vec4 aInst;
attribute float aSem;
uniform float uPedra;
varying float vOnda, vSem, vY;
varying vec2 vMundo;
${COMUM}
`;
const POS = /* glsl */ `
float oA = onda(aInst.xz);
float cresce = assenta(smoothstep(0.25, 1.0, oA)) * step(0.02, oA);
float ga = aSem * 6.28, ca = cos(ga), sa = sin(ga);
vec3 lA = vec3(position.x * ca - position.z * sa, position.y * (0.85 + 0.4 * fract(aSem * 7.0)), position.x * sa + position.z * ca);
float brisa = (1.0 - uPedra) * sin(uTempo * 0.9 + aInst.x * 1.7 + aInst.z * 1.3) * 0.035 * lA.y;
vec3 transformed = vec3(aInst.x, aInst.y * assenta(oA), aInst.z) + vec3(lA.x + brisa, lA.y, lA.z) * aInst.w * cresce;
vOnda = oA; vSem = aSem; vY = position.y; vMundo = aInst.xz;
`;

const COR_TIPO = ['#7f7d57', '#4f6058', '#2b231d', '#77703f', '#7d7468'];

/** o material de um tipo de árvore e o da sombra dela */
export function materiaisBosque(tipo: number, u: Uniformes): [MeshLambertMaterial, MeshDepthMaterial] {
  const pedra = tipo === 4 ? 1 : 0;
  const m = new MeshLambertMaterial({ color: COR_TIPO[tipo], flatShading: true });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u, { uPedra: { value: pedra } });
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>\n${CABECA}`)
      .replace('#include <beginnormal_vertex>', `vec3 objectNormal = normal;`)
      .replace('#include <begin_vertex>', POS);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying float vOnda, vSem, vY;\nvarying vec2 vMundo;\n${COMUM}`)
      .replace(
        '#include <color_fragment>',
        /* glsl */ `if (vOnda < 0.26) discard;
diffuseColor.rgb *= (0.62 + 0.5 * vSem) * (0.45 + 0.55 * smoothstep(0.2, 1.7, vY));`,
      )
      .replace(
        '#include <emissivemap_fragment>',
        /* glsl */ `float beiraA = pow(1.0 - abs(dot(normalize(vViewPosition), normal)), 3.0);
diffuseColor.rgb *= 1.0 - 0.75 * beiraA; // contorno de tinta
totalEmissiveRadiance += uAlma * (frente(vOnda) * 0.30 + varredura(vMundo) * 0.16) * (0.3 + beiraA);`,
      );
  };
  m.customProgramCacheKey = () => 'selderom-arvore';
  const d = new MeshDepthMaterial({ depthPacking: RGBADepthPacking });
  d.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u, { uPedra: { value: pedra } });
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${CABECA}`).replace('#include <begin_vertex>', POS);
  };
  d.customProgramCacheKey = () => 'selderom-arvore-sombra';
  return [m, d];
}

/** Bosques: uma malha instanciada por tipo de árvore. */
export function Arvores({ acervo }: { acervo: Acervo }) {
  return (
    <>
      {acervo.bosques.map((p, i) => (
        <mesh key={i} geometry={p.g} material={p.m} customDepthMaterial={p.d} castShadow={p.sombra} receiveShadow frustumCulled={false} raycast={() => null} />
      ))}
    </>
  );
}
