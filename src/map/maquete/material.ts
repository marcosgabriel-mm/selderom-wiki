import { MeshDepthMaterial, MeshLambertMaterial, RGBADepthPacking, type WebGLProgramParametersWithUniforms } from 'three';
import { COMUM, type Uniformes } from './glsl';

/** a base do prédio acompanha o chão; o corpo cresce a partir dela com a onda */
const VERT_CABECA = /* glsl */ `
attribute vec2 aUv;
attribute vec4 aBorda, aBase;
attribute float aTipo;
varying vec2 vUvF, vMundo;
varying vec4 vBorda;
varying float vTipo, vSem, vMarco, vOnda, vAltP, vPerto;
${COMUM}
`;
const VERT_POS = /* glsl */ `
float oP = onda(aBase.xy);
float subiu = assenta(smoothstep(0.12, 1.0, oP));
vec3 transformed = position;
transformed.y = aBase.z * assenta(oP) + (position.y - aBase.z) * subiu;
`;
const VERT_VAR = /* glsl */ `
vUvF = aUv; vBorda = aBorda; vTipo = floor(aTipo); vSem = fract(aTipo); vMarco = aBase.w; vOnda = oP; vAltP = position.y - aBase.z; vMundo = position.xz;
vPerto = smoothstep(0.34, 0.12, length(aBase.xy - uMouse));
`;

function remendo(shader: WebGLProgramParametersWithUniforms, u: Uniformes) {
  Object.assign(shader.uniforms, u);
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', `#include <common>\n${VERT_CABECA}`)
    .replace('#include <begin_vertex>', `${VERT_POS}\n${VERT_VAR}`);
  shader.fragmentShader = shader.fragmentShader
    .replace(
      '#include <common>',
      /* glsl */ `#include <common>
varying vec2 vUvF, vMundo;
varying vec4 vBorda;
varying float vTipo, vSem, vMarco, vOnda, vAltP, vPerto;
${COMUM}
float gJanela = 0.0, gTraco = 0.0;`,
    )
    .replace(
      '#include <color_fragment>',
      /* glsl */ `#include <color_fragment>
if (vOnda < 0.13) discard;
float beiraP = min(min(vBorda.x, vBorda.y), min(vBorda.z, vBorda.w));
float px = fwidth(beiraP) + 1e-5;
gTraco = 1.0 - smoothstep(0.0025, 0.0025 + px * 1.3, beiraP);
// de longe a face fica menor que o traço: o contorno se recolhe em vez de pintar tudo de preto
gTraco *= smoothstep(3.5, 11.0, min(vBorda.x + vBorda.z, vBorda.y + vBorda.w) / px);
float sujo = 0.80 + 0.32 * ruido(vUvF * 30.0 + vSem * 40.0);
diffuseColor.rgb *= sujo * (0.86 + 0.28 * vSem);
if (vTipo < 0.5) {
  // paredes: janelas em grade, algumas acesas
  vec2 cel = vec2(0.052, 0.062) * uEscala;
  vec2 g = vUvF / cel, id = floor(g), f = fract(g) - 0.5;
  float folga = smoothstep(0.012, 0.02, beiraP);
  float nitido = smoothstep(0.7, 0.25, max(fwidth(g.x), fwidth(g.y)));
  float jan = step(abs(f.x), 0.19) * step(abs(f.y), 0.27) * folga;
  float acesa = step(0.52, h21(id + floor(vSem * 91.0)));
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.018, 0.016, 0.014), jan * nitido * 0.9);
  gJanela = mix(0.10, jan, nitido) * acesa;
  diffuseColor.rgb *= 0.62 + 0.38 * smoothstep(0.0, 0.07 * uEscala, vAltP); // pé da parede escuro
} else if (vTipo < 1.5) {
  // telha: fiadas de tinta
  float fi = vUvF.y / (0.020 * uEscala);
  float l = 1.0 - smoothstep(0.10, 0.10 + fwidth(fi) * 1.2, abs(fract(fi) - 0.5));
  diffuseColor.rgb *= 1.0 - 0.34 * l * smoothstep(0.8, 0.3, fwidth(fi));
} else if (vTipo < 2.5) {
  // pedra: juntas
  vec2 q = vUvF / (vec2(0.050, 0.026) * uEscala); q.x += 0.5 * mod(floor(q.y), 2.0);
  vec2 f = abs(fract(q) - 0.5);
  float j = smoothstep(0.42, 0.47, max(f.x, f.y));
  diffuseColor.rgb *= 1.0 - 0.36 * j * smoothstep(0.7, 0.25, fwidth(q.y));
}
// contorno de nanquim em tudo que não é luz
float eLuz = step(2.5, vTipo) * step(vTipo, 3.5) + step(4.5, vTipo);
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.012, 0.010, 0.008), gTraco * 0.88 * (1.0 - eLuz));`,
    )
    .replace(
      '#include <emissivemap_fragment>',
      /* glsl */ `
vec3 brasa = vec3(1.0, 0.56, 0.20);
float pisca = 0.86 + 0.14 * sin(uTempo * (1.5 + vSem * 3.0) + vSem * 60.0);
totalEmissiveRadiance += brasa * gJanela * 1.15 * pisca * smoothstep(0.7, 1.0, vOnda);
if (vTipo > 2.5 && vTipo < 3.5) totalEmissiveRadiance += diffuseColor.rgb * 2.2 * pisca;
if (vTipo > 4.5) totalEmissiveRadiance += diffuseColor.rgb * 1.7 * (0.8 + 0.2 * sin(uTempo * 1.7));
// recém-saído do papel: o traço ainda é luz
float fr = frente(vOnda);
totalEmissiveRadiance += uAlma * fr * (0.12 + 1.1 * gTraco);
if (uClarao.w > 0.002) totalEmissiveRadiance += diffuseColor.rgb * vec3(0.85, 0.96, 1.0) * clarao(vMundo) * (0.55 + 0.45 * normal.y);
totalEmissiveRadiance += uAlma * varredura(vMundo) * (0.13 + 0.12 * gTraco);
float eleito = step(-0.5, uMarco) * step(abs(vMarco - uMarco), 0.5);
// sob o mouse ou escolhida: o azul entra pela tinta, sem contorno
float azul = max(eleito * (0.85 + 0.15 * sin(uTempo * 2.2)), vPerto * 0.6);
// o que já brilha por conta própria (a mão, as joias) só fica mais forte: o azul apagaria a cor dela
float acesaPropria = step(4.5, vTipo);
totalEmissiveRadiance += diffuseColor.rgb * azul * 1.6 * acesaPropria;
azul *= 1.0 - acesaPropria;
totalEmissiveRadiance += mix(uAlma, uCorFoco, eleito) * azul * (0.05 + 0.55 * dot(diffuseColor.rgb, vec3(0.3, 0.6, 0.1)) + 0.10 * gTraco);
// rebote do chão: telha escura de costas para a lua e para o lampião não vira um buraco
totalEmissiveRadiance += diffuseColor.rgb * vec3(1.0, 0.84, 0.62) * (0.07 + 0.26 * step(0.5, vTipo) * step(vTipo, 1.5)) * (1.0 - eLuz);
// longe do lampião o contorno segura a silhueta
totalEmissiveRadiance += vec3(0.62, 0.66, 0.66) * gTraco * 0.03 * smoothstep(1.0, 4.0, length(vMundo - uLampiao)) * step(0.0, vMarco);`,
    );
}

export function materialMaquete(u: Uniformes) {
  const m = new MeshLambertMaterial({ vertexColors: true });
  m.onBeforeCompile = (s) => remendo(s, u);
  m.customProgramCacheKey = () => 'selderom-maquete';
  const d = new MeshDepthMaterial({ depthPacking: RGBADepthPacking });
  d.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>\n${VERT_CABECA}`)
      .replace('#include <begin_vertex>', `${VERT_POS}\n${VERT_VAR}`);
  };
  d.customProgramCacheKey = () => 'selderom-maquete-sombra';
  return { m, d };
}
