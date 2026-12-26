import { AdditiveBlending, Color, MeshDepthMaterial, MeshStandardMaterial, NormalBlending, RGBADepthPacking, ShaderMaterial, Vector3 } from 'three';
import { RUIDO, type Mapas } from '../comum/modelo';

/** o violeta da pedra: só existe na página dela */
const VIOLETA = new Color('#4a2f7d');
const CLARO = new Color('#b9b2e6');
/** as duas luzes de dentro */
export const LUZ = new Color('#dfeaff');

export const uniformes = () => ({
  uFenda: { value: 0 },
  uAbre: { value: 0 },
  uTempo: { value: 0 },
  uLargo: { value: 1 },
  uForca: { value: 0 },
  uSobe: { value: 0 },
  uDedo: { value: new Vector3(0, -9, 0) },
  uFrente: { value: new Vector3(0, 0, 1) },
  uL1: { value: new Vector3() },
  uL2: { value: new Vector3() },
  uOlho: { value: 0 },
  uClarao: { value: 0 },
});
export type Uniformes = ReturnType<typeof uniformes>;

/** onde cada lasca está: encaixada, ou solta em volta do vão */
const SOLTA = `
  attribute vec3 aMeio; attribute vec4 aSorte; attribute float aCorte;
  uniform float uFenda, uAbre, uTempo, uLargo, uSobe; uniform vec3 uDedo, uFrente;
  vec3 qr(vec4 q, vec3 v){ return v + 2.0 * cross(q.xyz, cross(q.xyz, v) + q.w * v); }
  void poe(vec3 v, out vec3 fora, out vec4 q){
    float eu = clamp(uAbre * 1.35 - aSorte.w * 0.35, 0.0, 1.0);
    eu = eu * eu * (3.0 - 2.0 * eu);
    vec3 d = normalize(vec3(aMeio.x, aMeio.y * 0.5, aMeio.z) + 1e-4);
    float vai = 0.86 + 0.62 * fract(aSorte.w * 7.31);
    vec3 longe = vec3(d.x * vai * uLargo, 0.12 + aMeio.y * 1.06 + d.y * 0.2, d.z * vai);
    float gira = eu * (uTempo * 0.055 + 0.5);
    float c = cos(gira), s = sin(gira);
    longe.xz = mat2(c, -s, s, c) * longe.xz;
    longe.y += eu * 0.035 * sin(uTempo * 0.6 + aSorte.w * 40.0);
    // nada na frente das duas luzes
    vec3 dc = longe - vec3(0.0, 0.12, 0.0);
    float fr = dot(dc, uFrente);
    vec3 lado = dc - uFrente * fr;
    float ll = length(lado);
    longe += lado / max(ll, 0.01) * max(0.0, 0.86 * uLargo - ll) * smoothstep(-0.1, 0.35, fr);
    // a lasca sai do caminho do dedo
    vec3 foge = longe - uDedo;
    float perto = exp(-dot(foge, foge) * 5.0) * eu;
    longe += normalize(foge + 1e-4) * perto * 0.34;
    vec3 treme = (vec3(fract(aSorte.w * 13.7), fract(aSorte.w * 5.1), fract(aSorte.w * 9.3)) - 0.5);
    vec3 m = aMeio * (1.0 + uFenda * 0.05) + treme * uFenda * 0.024;
    m = mix(m, longe, eu);
    float ang = eu * (1.1 + 2.6 * fract(aSorte.w * 3.7) + uTempo * 0.12 * (aSorte.w - 0.5)) + uFenda * 0.05 * (aSorte.w - 0.5) + perto * 0.6;
    q = vec4(normalize(aSorte.xyz) * sin(ang * 0.5), cos(ang * 0.5));
    fora = m + qr(q, v) * mix(1.0, 0.82, eu) + vec3(0.0, uSobe, 0.0);
  }`;

/**
 * O vidro negro. A normal vem no espaço do objeto; dentro, o raio desviado anda pela fumaça violeta
 * e passa perto (ou longe) das duas luzes. Por isso elas mudam de lugar atrás de cada veia.
 */
export function vidro(t: Mapas, u: Uniformes, leve: boolean) {
  const m = new MeshStandardMaterial({ roughness: 1, metalness: 0, color: '#ffffff', envMapIntensity: 1.5 });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u, { tNormal: { value: t.cristal_normal }, tSup: { value: t.cristal_sup }, uVioleta: { value: VIOLETA }, uClaro: { value: CLARO }, uLuz: { value: LUZ } });
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>\n${SOLTA}\nvarying vec3 vOnde, vOlhar; varying vec2 vFolha; varying float vCorte; flat varying vec4 vGiro;`)
      .replace('#include <beginnormal_vertex>', 'vec3 solta; vec4 gq; poe(position, solta, gq); vec3 objectNormal = qr(gq, normal);')
      .replace(
        '#include <begin_vertex>',
        `vec3 transformed = solta; vOnde = aMeio + position; vFolha = uv; vCorte = aCorte; vGiro = gq;
        vec3 camObj = (inverse(modelMatrix) * vec4(cameraPosition, 1.0)).xyz;
        vOlhar = qr(vec4(-gq.xyz, gq.w), solta - camObj);`,
      );
    s.fragmentShader = s.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>\n${RUIDO}
        varying vec3 vOnde, vOlhar; varying vec2 vFolha; varying float vCorte; flat varying vec4 vGiro;
        uniform mat3 normalMatrix; uniform sampler2D tNormal, tSup; uniform vec3 uVioleta, uClaro, uLuz, uL1, uL2; uniform float uTempo, uAbre, uForca, uOlho, uClarao, uFenda;
        vec3 qr(vec4 q, vec3 v){ return v + 2.0 * cross(q.xyz, cross(q.xyz, v) + q.w * v); }
        vec3 folha, nObj;`,
      )
      .replace(
        '#include <map_fragment>',
        `folha = texture2D(tSup, vFolha).rgb;
        vec3 nCorte = normalize(cross(dFdx(vOnde), dFdy(vOnde)));
        if (dot(nCorte, vOlhar) > 0.0) nCorte = -nCorte;
        nObj = vCorte > 0.5 ? normalize(nCorte + 0.16 * (vec3(rn(vOnde * 9.0), rn(vOnde * 9.0 + 7.0), rn(vOnde * 9.0 + 13.0)) - 0.5)) : normalize(texture2D(tNormal, vFolha).rgb * 2.0 - 1.0);
        diffuseColor.rgb = vCorte > 0.5 ? vec3(0.012, 0.009, 0.02) : mix(vec3(0.004, 0.0035, 0.008), vec3(0.17, 0.165, 0.21), folha.r * folha.r);`,
      )
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vCorte > 0.5 ? 0.09 : clamp(folha.g, 0.05, 1.0);')
      .replace('#include <normal_fragment_maps>', 'normal = normalize(normalMatrix * qr(vGiro, nObj));')
      .replace(
        '#include <emissivemap_fragment>',
        `vec3 rd = normalize(vOlhar);
        rd = normalize(mix(rd, refract(rd, nObj, 0.72), 0.85));
        float fundo = mix(1.15, 0.34, uAbre);
        float janela = vCorte > 0.5 ? 0.75 : folha.b;
        vec3 dentro = vec3(0.0); float passa = 1.0;
        const int N = ${leve ? 4 : 7};
        float dt = fundo / float(N);
        for (int i = 0; i < N; i++) {
          vec3 q = vOnde + rd * dt * (float(i) + 0.35);
          vec3 w = q * vec3(2.6, 1.7, 2.6);
          float a = rn(w + vec3(0.0, uTempo * 0.05, uTempo * 0.03));
          float b = rn(w * 2.3 + a * 2.2 - vec3(uTempo * 0.04));
          float d = smoothstep(0.42, 0.95, a * 0.6 + b * 0.55);
          float claro = pow(b, 4.0);
          dentro += passa * dt * d * (uVioleta * 1.5 + uClaro * claro * 1.9) * (0.17 + 0.75 * uForca + 0.28 * uAbre);
          passa *= 1.0 - 0.5 * d * dt;
        }
        // a distância do raio a cada luz
        vec3 a1 = uL1 - vOnde, a2 = uL2 - vOnde;
        float t1 = max(0.0, dot(a1, rd)), t2 = max(0.0, dot(a2, rd));
        float d1 = length(a1 - rd * t1), d2 = length(a2 - rd * t2);
        vec2 g = vec2(0.0011 / (d1 * d1 + 0.0009) * exp(-t1 * 1.7), 0.0011 / (d2 * d2 + 0.0009) * exp(-t2 * 1.7));
        float luzes = (g.x + g.y) * uOlho * (1.0 - uAbre);
        dentro += uLuz * luzes * (0.5 + 1.2 * uForca);
        dentro *= mix(janela, 1.0, 0.25);
        // as rachaduras: a quebra acende antes de abrir
        float raiz = smoothstep(0.78, 0.08, length(vOnde * vec3(1.0, 0.62, 1.0)));
        float racha = vCorte * (uFenda * (1.0 - uAbre) * 2.0 + uClarao) * (0.05 + raiz * raiz * 1.5);
        dentro += mix(uVioleta * 3.0, uLuz, raiz) * racha * (0.35 + 0.65 * rn(vOnde * 6.0));
        float beira = pow(1.0 - abs(dot(nObj, normalize(vOlhar))), 3.0);
        dentro += uClaro * beira * (0.03 + 0.06 * uForca + 0.10 * uAbre);
        totalEmissiveRadiance += dentro;`,
      );
  };
  return m;
}

/** a sombra acompanha as lascas */
export function sombra(u: Uniformes) {
  const m = new MeshDepthMaterial({ depthPacking: RGBADepthPacking });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${SOLTA}`).replace('#include <begin_vertex>', 'vec3 transformed; vec4 gq; poe(position, transformed, gq);');
  };
  return m;
}

/** O Tenebriun: um buraco com borda de fios claros e as duas luzes, como na arte da mesa. */
export function vao(u: Uniformes) {
  return new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: NormalBlending,
    uniforms: { ...u, uNasce: { value: 0 }, uO1: { value: new Vector3() }, uO2: { value: new Vector3() }, uPisca: { value: 1 }, uLuz: { value: LUZ } },
    vertexShader: `varying vec2 vP; void main(){ vP = position.xy; vec4 m = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0); m.xy += position.xy; gl_Position = projectionMatrix * m; }`,
    fragmentShader: `${RUIDO}
      varying vec2 vP; uniform float uNasce, uTempo, uPisca; uniform vec3 uLuz, uO1, uO2;
      float fio(float a, float r, float k, float s){
        vec2 c = vec2(cos(a), sin(a)) * k;
        float n = rn(vec3(c, r * 2.6 - uTempo * s + 3.0)) + 0.5 * rn(vec3(c * 2.1, r * 5.0 - uTempo * s * 1.6));
        return pow(1.0 - abs(n / 1.5 * 2.0 - 1.0), 9.0);
      }
      vec3 olho(vec2 p, vec3 o, float k){
        vec2 d = p - o.xy;
        float r = length(d) / o.z;
        float nucleo = smoothstep(0.062, 0.038, r) * 2.2 + 0.0030 / (r * r + 0.004) * smoothstep(0.42, 0.05, r);
        // a cauda: um arco que se desfaz para trás
        vec2 q = d / o.z; q.y += k * 0.9 * q.x * q.x;
        float ao = smoothstep(0.0, 0.03, -q.x * sign(k)) * smoothstep(0.34, 0.02, abs(q.x));
        float cauda = ao * smoothstep(0.013, 0.0, abs(q.y)) * 0.9;
        return uLuz * (nucleo * uPisca + cauda);
      }
      void main(){
        float r = length(vP) / max(uNasce, 0.001);
        float a = atan(vP.y, vP.x);
        float torto = r + 0.05 * (rn(vec3(cos(a) * 2.0, sin(a) * 2.0, uTempo * 0.25)) - 0.5);
        float torce = a + 1.1 * exp(-r * 1.6) + uTempo * 0.03;
        float f = fio(torce, r, 4.5, 0.32) + 0.8 * fio(torce * 1.0 + 1.7, r, 9.0, 0.5);
        float borda = exp(-pow((torto - 0.60) / 0.055, 2.0));
        float dentro = smoothstep(0.62, 0.50, torto);
        float veu = smoothstep(0.98, 0.60, torto) * (1.0 - dentro);
        vec3 azul = mix(vec3(0.10, 0.13, 0.36), uLuz, clamp(f * f, 0.0, 1.0));
        f *= f * 0.9;
        vec3 c = azul * f * (0.6 * pow(smoothstep(0.24, 0.62, torto), 2.0) * dentro + 0.8 * veu * veu);
        c += mix(vec3(0.30, 0.34, 0.62), uLuz, 0.6) * borda * (0.12 + 1.1 * f + 0.55 * rn(vec3(a * 3.0, uTempo * 0.6, 1.0)));
        c += olho(vP, uO1, 1.0) + olho(vP, uO2, -1.0);
        float alfa = clamp(dentro + veu * (0.25 + f) + borda, 0.0, 1.0) * smoothstep(1.0, 0.86, r) * smoothstep(0.0, 0.25, uNasce);
        gl_FragColor = vec4(c, alfa);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}

/** faíscas que caem em espiral para o vão: ela responde às almas */
export function faiscas(u: Uniformes) {
  return new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    uniforms: { ...u, uPuxa: { value: 0 }, uLuz: { value: LUZ }, uTela: { value: 1 } },
    vertexShader: `attribute vec4 aS; uniform float uTempo, uPuxa, uTela, uSobe; varying float vA;
      void main(){
        float t = fract(aS.x + uTempo * (0.05 + 0.05 * aS.y));
        float r = mix(2.6, 0.30, t * t * (0.6 + 0.4 * t));
        float a = aS.z * 6.2831 + t * 5.0 + 2.4 / (r + 0.35);
        vec3 p = vec3(cos(a) * r, (aS.w - 0.5) * 1.9 * (1.0 - t * 0.85) + 0.12 + uSobe, sin(a) * r);
        vA = uPuxa * smoothstep(0.0, 0.25, t) * smoothstep(1.0, 0.86, t);
        vec4 m = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * m;
        gl_PointSize = uTela * (0.010 + 0.016 * aS.y) / -m.z;
      }`,
    fragmentShader: `uniform vec3 uLuz; varying float vA; void main(){ float d = length(gl_PointCoord - 0.5) * 2.0; gl_FragColor = vec4(uLuz * vA * pow(max(0.0, 1.0 - d), 2.2), 1.0); }`,
  });
}
