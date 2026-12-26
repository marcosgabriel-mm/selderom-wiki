import { Color, MeshPhysicalMaterial, MeshStandardMaterial, Vector2 } from 'three';
import { RUIDO, type Mapas } from '../comum/modelo';

export interface Medidas {
  face: number;
  apotema: number;
  borda: number;
  fundura: number;
  meia: number;
}

export const pele = (t: Mapas, k: string, normal = 1) =>
  new MeshStandardMaterial({ map: t[`${k}_cor`], normalMap: t[`${k}_normal`], normalScale: new Vector2(normal, normal), aoMap: t[`${k}_sup`], roughnessMap: t[`${k}_sup`], metalnessMap: t[`${k}_sup`], roughness: 1, metalness: 1 });

/** a face: um fio de luz corre pelo corpo da serpente, da cabeça à cauda */
export function face(t: Mapas) {
  const u = { tAltura: { value: t.face_altura }, uCorre: { value: -1 } };
  const m = pele(t, 'face');
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D tAltura;uniform float uCorre;').replace(
      '#include <emissivemap_fragment>',
      `vec3 cobra = texture2D(tAltura, vMapUv).rgb;
      float onda = exp(-pow((cobra.g - uCorre) * 11.0, 2.0)) * smoothstep(0.8, 1.0, cobra.b) * smoothstep(0.25, 0.8, cobra.r);
      totalEmissiveRadiance += vec3(1.0, 0.93, 0.8) * onda * 0.5 * diffuseColor.rgb;`,
    );
  };
  return { m, u };
}

/**
 * A cera. Uma poça que cresce, cede onde o anel aperta e guarda a marca. A altura é uma conta só, usada
 * no vértice (a forma) e no pixel (a normal): o relevo vem do mesmo mapa que o Blender usou no anel.
 */
export function cera(t: Mapas, d: Medidas, leve: boolean) {
  const u = {
    tAltura: { value: t.face_altura },
    uPoca: { value: 0 },
    uMarca: { value: 0 },
    uFria: { value: 0 },
    uTempo: { value: 0 },
    uCera: { value: new Color('#a3242c') },
    uAnel: { value: 0 },
  };
  const conta = (vertice: boolean) => `
    uniform sampler2D tAltura; uniform float uPoca, uMarca;
    ${RUIDO}
    float hexa(vec2 p){ p = abs(p); return max(p.x, p.x * 0.5 + p.y * 0.866025) - ${d.apotema.toFixed(4)}; }
    float beirada(vec2 p){
      float a = atan(p.y, p.x);
      float r = 0.70 + 0.085 * sin(a * 2.0 + 0.7) + 0.05 * sin(a * 3.0 + 2.1) + 0.032 * sin(a * 5.0 + 4.0) + 0.016 * sin(a * 9.0);
      // a cera que o anel expulsa alarga a poça
      return (r + 0.055 * uMarca) * uPoca;
    }
    float altura(vec2 p){
      float r = length(p) / max(beirada(p), 0.001);
      float corpo = pow(max(0.0, 1.0 - pow(r, 5.0)), 0.55);
      float h = 0.135 * corpo * smoothstep(0.0, 0.5, uPoca) + 0.012 * (rn(vec3(p * 5.0, 2.0)) - 0.5) * corpo;
      float x = hexa(p);
      // o gomo que sobe em volta do hexágono
      h += uMarca * 0.062 * exp(-pow((x - 0.055) / 0.055, 2.0)) * corpo * (0.75 + 0.5 * rn(vec3(p * 3.0, 7.0)));
      // a face virada para baixo: o que está à direita no anel marca à esquerda
      vec2 uv = vec2(0.5 - p.x / ${(2 * d.meia).toFixed(4)}, 0.5 - p.y / ${(2 * d.meia).toFixed(4)});
      // a malha é mais grossa que o mapa: no vértice, o relevo entra já borrado
      float perfil = ${vertice ? 'textureLod(tAltura, uv, 2.6)' : 'texture2D(tAltura, uv)'}.r;
      float base = mix(0.24, 0.036, uMarca);
      float anel = base + (1.0 - perfil) * ${d.fundura.toFixed(4)};
      float dentro = smoothstep(0.010, -0.012, x);
      return mix(h, min(h + 0.045 * uMarca, anel), dentro * smoothstep(0.0, 0.02, uMarca));
    }`;
  const m = new MeshPhysicalMaterial({ color: '#ffffff', roughness: 0.3, metalness: 0, clearcoat: leve ? 0 : 0.7, clearcoatRoughness: 0.12, alphaToCoverage: true });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${conta(true)}\nvarying vec2 vCera; varying float vAlto;`).replace(
      '#include <begin_vertex>',
      // o plano está deitado: x para a direita, y para longe
      'vCera = position.xy; vAlto = altura(position.xy); vec3 transformed = vec3(position.xy, vAlto);',
    );
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\n${conta(false)}\nvarying vec2 vCera; varying float vAlto; uniform mat3 normalMatrix; uniform float uFria, uTempo, uAnel; uniform vec3 uCera;`)
      .replace(
        '#include <map_fragment>',
        `float rr = length(vCera) / max(beirada(vCera), 0.001);
        if (rr > 1.0 || uPoca < 0.01) discard;
        diffuseColor.a = clamp((0.99 - rr) / max(fwidth(rr), 0.0001) + 0.5, 0.0, 1.0);
        float e = 0.0032;
        float h0 = altura(vCera), hx = altura(vCera + vec2(e, 0.0)), hy = altura(vCera + vec2(0.0, e));
        vec3 nCera = normalize(vec3((h0 - hx) / e, (h0 - hy) / e, 1.0));
        // vale: menor que a média em volta
        float g = 0.016;
        float media = 0.25 * (altura(vCera + vec2(g, 0.0)) + altura(vCera - vec2(g, 0.0)) + altura(vCera + vec2(0.0, g)) + altura(vCera - vec2(0.0, g)));
        float vale = clamp((media - h0) * 26.0, 0.0, 1.0), crista = clamp((h0 - media) * 26.0, 0.0, 1.0);
        float fino = 1.0 - smoothstep(0.0, 0.10, h0);
        float mancha = rn(vec3(vCera * 9.0, 1.0)) * 0.6 + rn(vec3(vCera * 23.0, 4.0)) * 0.4;
        vec3 morna = uCera * 0.62, gelada = uCera * (0.62 + 0.25 * mancha);
        diffuseColor.rgb = mix(morna, gelada, uFria);
        diffuseColor.rgb *= 1.0 - 0.62 * vale;
        diffuseColor.rgb = mix(diffuseColor.rgb, uCera * 1.35 + 0.02, crista * 0.35 * uFria);
        diffuseColor.rgb = mix(diffuseColor.rgb, uCera * 0.55, fino * 0.35);`,
      )
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(0.13, 0.34 + 0.2 * mancha, uFria);')
      .replace('#include <normal_fragment_maps>', 'normal = normalize(normalMatrix * nCera);')
      .replace('#include <clearcoat_normal_fragment_maps>', '#include <clearcoat_normal_fragment_maps>\n#ifdef USE_CLEARCOAT\nclearcoatNormal = normal;\n#endif')
      .replace(
        '#include <emissivemap_fragment>',
        `// quente, a luz atravessa a cera; o último calor fica no rastro da serpente
        vec2 fv = vec2(0.5 - vCera.x / ${(2 * d.meia).toFixed(4)}, 0.5 - vCera.y / ${(2 * d.meia).toFixed(4)});
        vec3 cobra = texture2D(tAltura, fv).rgb;
        float quente = 1.0 - uFria;
        totalEmissiveRadiance += uCera * (0.05 + 0.2 * vale) * quente * quente;
        float rastro = smoothstep(0.7, 1.0, cobra.b) * uMarca * (1.0 - uAnel);
        float sobe = smoothstep(cobra.g - 0.12, cobra.g + 0.12, uFria * 1.4 - 0.12);
        totalEmissiveRadiance += vec3(1.0, 0.30, 0.10) * rastro * (1.0 - sobe) * 0.85;`,
      )
      .replace('#include <aomap_fragment>', 'reflectedLight.indirectDiffuse *= 1.0 - 0.7 * vale; reflectedLight.indirectSpecular *= 1.0 - 0.8 * vale;');
  };
  return { m, u };
}

/** o fio de cera que cai: engrossa, e afina quando acaba */
export function fio() {
  return new MeshStandardMaterial({ color: '#a3242c', roughness: 0.12, metalness: 0, emissive: '#a3242c', emissiveIntensity: 0.18 });
}
