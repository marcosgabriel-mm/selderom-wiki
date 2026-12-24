import { Color, Vector2, Vector4 } from 'three';
import { SOBRA } from '../medidas';

export { SOBRA };

/**
 * Uniformes compartilhados por tudo o que está sobre a folha (chão, prédios, árvores).
 * Um objeto só por cena: mudar `uErgue.value` ergue a maquete inteira.
 */
export function criarUniformes() {
  return {
    uTempo: { value: 0 },
    /** 0 enrolado .. 1 aberto */
    uAbre: { value: 0 },
    /** 0 papel liso .. 1 relevo de pé */
    uErgue: { value: 0 },
    /** de onde a onda parte (x, z da cena) e até onde vai */
    uCentro: { value: new Vector2() },
    uAlcance: { value: 11 },
    /** lampião no chão (x, z) */
    uLampiao: { value: new Vector2() },
    /** varredura: x, z, raio atual, força */
    uPulso: { value: new Vector4(0, 0, 0, 0) },
    uAlma: { value: new Color('#37f8fb') },
    /** cor do lugar escolhido: alma, ou sangue quando é a cratera */
    uCorFoco: { value: new Color('#37f8fb') },
    /** construção em destaque (índice do marco; -1 nenhuma) */
    uMarco: { value: -1 },
    /** tamanho do desenho das paredes e telhas (1 nas cidades, menor no mundo) */
    uEscala: { value: 1 },
    uMetade: { value: new Vector2(8, 6) },
    /** lugar sob o mouse (ou escolhido): x, z, raio, força. É a única coisa que fica azul */
    uFoco: { value: new Vector4(0, 0, 1, 0) },
    /** clarão de um raio: x, z, alcance, força. Não é luz do three de propósito: mudar o número de luzes recompila tudo */
    uClarao: { value: new Vector4(0, 0, 1, 0) },
    /** o mouse no chão (x, z), sem o atraso do lampião */
    uMouse: { value: new Vector2(99, 99) },
  };
}
export type Uniformes = ReturnType<typeof criarUniformes>;

export const COMUM = /* glsl */ `
uniform float uTempo, uAbre, uErgue, uAlcance, uMarco, uEscala;
uniform vec2 uCentro, uLampiao, uMetade, uMouse;
uniform vec4 uPulso, uFoco, uClarao;
uniform vec3 uAlma, uCorFoco;
float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float ruido(vec2 p){
  vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
  return mix(mix(h21(i), h21(i+vec2(1,0)), f.x), mix(h21(i+vec2(0,1)), h21(i+vec2(1,1)), f.x), f.y);
}
float fbm(vec2 p){ return ruido(p)*0.55 + ruido(p*2.03+7.1)*0.28 + ruido(p*4.1+3.7)*0.17; }
/** 0..1: quanto o ponto já se ergueu; a onda sai de uCentro */
float onda(vec2 p){
  float d = length(p - uCentro) / uAlcance;
  return clamp((uErgue * 1.45 - d) / 0.45, 0.0, 1.0);
}
float assenta(float t){ float s = t - 1.0; return s*s*(2.2*s + 1.2) + 1.0; } // passa um pouco e volta
/** a crista da onda: onde o papel está virando coisa */
float frente(float t){ return smoothstep(0.0, 0.12, t) * (1.0 - smoothstep(0.35, 0.95, t)); }
float foco(vec2 p){ vec2 d = (p - uFoco.xy) / uFoco.z; return uFoco.w * exp(-dot(d, d)); }
float clarao(vec2 p){ vec2 d = (p - uClarao.xy) / uClarao.z; return uClarao.w * exp(-dot(d, d)); }
float varredura(vec2 p){
  float d = length(p - uPulso.xy) - uPulso.z;
  return uPulso.w * (exp(-abs(d) * 16.0) + 0.35 * smoothstep(-1.4, 0.0, d) * step(d, 0.0));
}
`;

/** Folha enrolando nas pontas: espiral que cresce conforme o papel volta para o rolo. */
export const RAIO_MIOLO = 0.13;
export const ESPESSURA = 0.022;
export const ROLO = /* glsl */ `
const float R0 = ${RAIO_MIOLO.toFixed(3)};
const float ESP = ${ESPESSURA.toFixed(3)};
float corte(){ return uAbre * (uMetade.x - ${SOBRA.toFixed(3)}); }
/** devolve a posição (y para cima) e a normal de um ponto da folha */
vec3 enrola(vec2 p, out vec3 n, out float s){
  float L = corte();
  s = abs(p.x) - L;
  n = vec3(0.0, 1.0, 0.0);
  if (s <= 0.0) return vec3(p.x, 0.0, p.y);
  float R = sqrt(R0*R0 + (uMetade.x - L) * ESP / 3.14159);
  float r = sqrt(max(R*R - s * ESP / 3.14159, R0*R0*0.5));
  float th = 6.28318 / ESP * (R - r);
  float lado = sign(p.x);
  n = vec3(-sin(th) * lado, cos(th), 0.0);
  return vec3(lado * (L + r * sin(th)), R - r * cos(th), p.y);
}
`;
/** raio do rolo em JS (para posicionar as varas) */
export function rolo(abre: number, metade: number) {
  const L = abre * (metade - SOBRA);
  return { L, R: Math.sqrt(RAIO_MIOLO ** 2 + ((metade - L) * ESPESSURA) / Math.PI) };
}
/** o quanto a onda já passou por um ponto da folha (igual ao GLSL `onda`) */
export function onda(u: Uniformes, x: number, z: number) {
  const d = Math.hypot(x - u.uCentro.value.x, z - u.uCentro.value.y) / u.uAlcance.value;
  return Math.min(1, Math.max(0, (u.uErgue.value * 1.45 - d) / 0.45));
}
