import { Color, DoubleSide, LinearSRGBColorSpace, MeshStandardMaterial, ShaderMaterial, SRGBColorSpace, Vector2, type Texture } from 'three';

/** o verde do orbe: só existe nas cenas dele */
export const VERDE = new Color('#19e58c');
/** a cor do escuro, antes do tone mapping: o tampo acaba nela */
export const FUNDO = new Color('#151517');
const VERDE_CLARO = new Color('#7dffd0');

export type Mapas = Record<string, Texture>;
export const NOMES = ['casca_cor', 'casca_normal', 'casca_sup', 'casca_luz', 'mec_cor', 'mec_normal', 'mec_sup', 'mec_luz', 'med_cor', 'med_normal', 'med_sup', 'med_luz', 'base_cor', 'base_normal', 'base_sup', 'mesa_cor', 'mesa_normal', 'mesa_sup'];

export function arruma(t: Mapas, anisotropia: number) {
  for (const [nome, tex] of Object.entries(t)) {
    tex.flipY = false;
    tex.colorSpace = nome.endsWith('_cor') ? SRGBColorSpace : LinearSRGBColorSpace;
    tex.anisotropy = anisotropia;
    tex.needsUpdate = true;
  }
}

const pele = (t: Mapas, k: string, normal = 1) =>
  new MeshStandardMaterial({
    map: t[`${k}_cor`],
    normalMap: t[`${k}_normal`],
    normalScale: new Vector2(normal, normal),
    aoMap: t[`${k}_sup`],
    roughnessMap: t[`${k}_sup`],
    metalnessMap: t[`${k}_sup`],
    roughness: 1,
    metalness: 1,
  });

/**
 * A pedra. A luz dos circuitos mora numa imagem de números: linha, halo e a hora em que ela chega ali.
 * `uCorre` é o relógio: passou da hora, o ponto acende. Antes disso a linha só respira.
 */
export function pedra(t: Mapas) {
  const u = { tLuz: { value: t.casca_luz }, uCorre: { value: 0 }, uRespira: { value: 0.3 }, uTempo: { value: 0 }, uVerde: { value: VERDE }, uClaro: { value: VERDE_CLARO } };
  const m = pele(t, 'casca', 1.15);
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform sampler2D tLuz;uniform float uCorre,uRespira,uTempo;uniform vec3 uVerde,uClaro;')
      .replace(
        '#include <emissivemap_fragment>',
        `vec3 luz = texture2D(tLuz, vMapUv).rgb;
        float hora = luz.b;
        float veio = 0.72 + 0.28 * sin(hora * 26.0 - uTempo * 1.3);
        float chegou = smoothstep(hora - 0.012, hora + 0.012, uCorre * 1.05 - 0.02);
        float frente = exp(-pow((uCorre * 1.05 - 0.02 - hora) * 26.0, 2.0)) * step(0.001, uCorre) * step(uCorre, 0.999);
        float forca = mix(uRespira * veio, 1.25, chegou) + frente * 2.6;
        totalEmissiveRadiance += mix(uVerde, uClaro, luz.r * 0.45 + frente * 0.5) * luz.r * forca * 1.5;
        totalEmissiveRadiance += uVerde * luz.g * luz.g * forca * 0.2;`,
      );
  };
  return { m, u };
}

/** `mec` é o mecanismo inteiro; `med`, só as faces de cima do medalhão */
export const metal = (t: Mapas, k: 'mec' | 'med') => pele(t, k);
export const suporte = (t: Mapas) => pele(t, 'base');

/** o tampo some no escuro antes de acabar */
export function tampo(t: Mapas) {
  const m = pele(t, 'mesa', 0.8);
  m.onBeforeCompile = (s) => {
    s.uniforms.uFundo = { value: FUNDO };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vChao;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvChao = (modelMatrix * vec4(position, 1.0)).xz;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vChao;uniform vec3 uFundo;')
      .replace('#include <opaque_fragment>', 'outgoingLight = mix(outgoingLight, uFundo, smoothstep(0.9, 3.6, length(vChao)));\n#include <opaque_fragment>');
  };
  return m;
}

/** esmalte e canal: apagado é vidro escuro, aceso é o verde do orbe */
export function esmalte(t: Mapas, k: 'mec' | 'med') {
  const m = pele(t, k);
  m.emissive = VERDE.clone();
  m.emissiveMap = t[`${k}_luz`];
  m.emissiveIntensity = 0;
  return m;
}

/** a pedra lapidada: veios que andam atrás da face, mais claros no fio de cada quina */
export function pedraDoMeio() {
  return new ShaderMaterial({
    side: DoubleSide,
    uniforms: { uEscala: { value: 1 }, uTempo: { value: 0 }, uForca: { value: 0.5 }, uVerde: { value: VERDE }, uClaro: { value: VERDE_CLARO } },
    vertexShader: `varying vec3 vP, vV; uniform float uEscala; void main(){ vP = position * uEscala; vec4 m = modelViewMatrix * vec4(position,1.0); vV = m.xyz; gl_Position = projectionMatrix * m; }`,
    fragmentShader: `
      varying vec3 vP, vV; uniform float uTempo, uForca; uniform vec3 uVerde, uClaro;
      float h(vec3 p){ p = fract(p * 0.3183 + .1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
      float n(vec3 x){ vec3 i = floor(x), f = fract(x); f = f*f*(3.0-2.0*f);
        return mix(mix(mix(h(i),h(i+vec3(1,0,0)),f.x),mix(h(i+vec3(0,1,0)),h(i+vec3(1,1,0)),f.x),f.y),
                   mix(mix(h(i+vec3(0,0,1)),h(i+vec3(1,0,1)),f.x),mix(h(i+vec3(0,1,1)),h(i+vec3(1,1,1)),f.x),f.y),f.z); }
      void main(){
        vec3 N = normalize(cross(dFdx(vV), dFdy(vV)));
        vec3 V = normalize(-vV);
        float olha = abs(dot(N, V));
        vec3 desvio = refract(-V, N, 0.62) * 0.09;
        vec3 q = (vP * 4.0 + desvio * 9.0);
        float a = n(q * 5.0 + uTempo * 0.12), b = n(q * 11.0 - uTempo * 0.17);
        float veio = pow(1.0 - abs(a * 2.0 - 1.0), 5.0) + 0.5 * pow(1.0 - abs(b * 2.0 - 1.0), 7.0);
        float brilho = pow(max(0.0, dot(reflect(-V, N), normalize(vec3(0.5, 0.75, 0.45)))), 18.0);
        vec3 c = uVerde * (0.05 + 0.3 * a * olha) + uClaro * veio * 0.55;
        c = c * (0.25 + uForca) + uVerde * pow(1.0 - olha, 2.0) * 0.6 * uForca;
        c += vec3(1.0, 0.93, 0.8) * brilho * 0.8;
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}
