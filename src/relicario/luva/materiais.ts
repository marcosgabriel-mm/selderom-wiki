import { AdditiveBlending, BufferAttribute, BufferGeometry, Color, DoubleSide, MeshStandardMaterial, ShaderMaterial, Vector3 } from 'three';
import { RUIDO } from '../comum/modelo';

export const ALMA = new Color('#37f8fb');
const OSSO = new Color('#f4ead2');

/** a pedra: vidro por fora, luz funda por dentro. `uLuz` é o último toque */
export function pedra() {
  const u = { uLuz: { value: 0 }, uTempo: { value: 0 }, uAlma: { value: ALMA }, uOsso: { value: OSSO } };
  const m = new MeshStandardMaterial({ color: '#03282b', roughness: 0.09, metalness: 0, envMapIntensity: 1.3 });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vGema;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvGema = position;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vGema; uniform float uLuz, uTempo; uniform vec3 uAlma, uOsso;\n${RUIDO}`)
      .replace(
        '#include <emissivemap_fragment>',
        `float fr = clamp(dot(normalize(vViewPosition), normal), 0.0, 1.0);
        // o que se mexe lá dentro anda devagar, e corre quando ela toca
        vec3 qg = normal * 1.6 + vec3(uTempo * 0.11, uTempo * 0.07, 0.0);
        float ng = rn(qg * 2.2 + 2.0 * rn(qg * 1.3));
        float fio = pow(1.0 - abs(ng * 2.0 - 1.0), 5.0);
        // a meia-lua clara da arte: a luz bate no fundo do lado de baixo
        float lua = smoothstep(0.25, 0.95, dot(normal, normalize(vec3(0.45, -0.62, 0.64))));
        vec3 dentro = uAlma * (0.055 + 0.13 * lua + 0.10 * fio * fr);
        dentro += uAlma * uLuz * (0.55 + 1.5 * pow(fr, 2.5)) + uOsso * uLuz * uLuz * pow(fr, 6.0) * 1.4;
        totalEmissiveRadiance += dentro;`,
      );
  };
  return { m, u };
}

/** a mão que falta: só a beirada e os veios, onde o couro acaba */
export function maoDeLuz() {
  return new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    uniforms: { uSurge: { value: 0 }, uTempo: { value: 0 }, uAlma: { value: ALMA }, uOsso: { value: OSSO } },
    vertexShader: `
      #include <common>
      #include <skinning_pars_vertex>
      varying vec3 vN, vV, vR;
      void main(){
        #include <beginnormal_vertex>
        #include <skinbase_vertex>
        #include <skinnormal_vertex>
        #include <begin_vertex>
        vR = position;
        #include <skinning_vertex>
        vec4 m = modelViewMatrix * vec4(transformed, 1.0);
        vN = normalMatrix * objectNormal; vV = -m.xyz;
        gl_Position = projectionMatrix * m;
      }`,
    fragmentShader: `${RUIDO}
      varying vec3 vN, vV, vR; uniform float uSurge, uTempo; uniform vec3 uAlma, uOsso;
      void main(){
        float fr = 1.0 - clamp(dot(normalize(vN), normalize(vV)), 0.0, 1.0);
        // linhas de pauta correndo pela pele, do punho para a ponta
        float n = rn(vR * 5.0 + vec3(0.0, -uTempo * 0.5, 0.0));
        float y = vR.y + 0.05 * n;
        float veio = pow(0.5 + 0.5 * sin(y * 74.0 - uTempo * 2.6), 14.0);
        // sobe do punho: a frente é mais clara
        float frente = mix(1.2, 2.9, uSurge);
        float ha = smoothstep(frente, frente - 0.12, y);
        float borda = exp(-pow((y - frente + 0.10) / 0.05, 2.0)) * step(0.01, uSurge) * (1.0 - smoothstep(0.92, 1.0, uSurge));
        vec3 c = uAlma * (0.02 + 1.05 * pow(fr, 2.7) + 0.13 * veio * (0.3 + fr) + 0.05 * n) + uOsso * pow(fr, 6.0) * 0.6;
        c = c * ha + uOsso * borda * 0.8;
        gl_FragColor = vec4(c * step(0.001, uSurge), 1.0);
        #include <colorspace_fragment>
      }`,
  });
}

// ---------------------------------------------------------------- a pauta
/** a distância entre duas linhas e o tamanho da volta */
const VAO = 0.082;
export const pauta = {
  uPonta: { value: [0, 1, 2, 3, 4].map(() => new Vector3()) },
  uVibra: { value: [0, 0, 0, 0, 0] },
  uCresce: { value: 0 },
  uSome: { value: 1 },
  uTempo: { value: 0 },
  uRaio: { value: 1.12 },
  uVento: { value: 0 },
  uAlma: { value: ALMA },
  uOsso: { value: OSSO },
};
/** sai da ponta do dedo, sobe, contorna a luva por trás e passa na frente. A mesma conta está em `caminho`, aqui embaixo */
const CAMINHO = `
  uniform vec3 uPonta[5]; uniform float uVibra[5]; uniform float uCresce, uSome, uTempo, uRaio, uVento;
  float linha(float v[5], float L){ int a = int(floor(clamp(L, 0.0, 4.0))); int b = min(a + 1, 4); return mix(v[a], v[b], fract(clamp(L, 0.0, 4.0))); }
  vec3 caminho(float L, float u){
    int a = int(floor(clamp(L, 0.0, 4.0))); int b = min(a + 1, 4);
    vec3 ponta = mix(uPonta[a], uPonta[b], fract(clamp(L, 0.0, 4.0)));
    float r = uRaio * smoothstep(0.0, 0.34, u) * (1.0 + 0.14 * u);
    float f = 0.785398 + u * 8.325 + uVento;
    vec3 h = vec3(r * sin(f), 1.62 - 2.45 * pow(u, 1.25) + (2.0 - L) * ${VAO} + 0.03 * sin(u * 9.0 + uTempo * 0.7), r * cos(f));
    vec3 p = mix(ponta + vec3(0.0, u * 1.5, 0.0), h, smoothstep(0.0, 0.2, u));
    p.y += linha(uVibra, L) * 0.034 * sin(uTempo * 46.0 + L * 2.0) * sin(u * 21.0) * smoothstep(0.02, 0.2, u);
    return p;
  }`;
export function caminho(L: number, u: number, s: Vector3) {
  const liso = (a: number, b: number, x: number) => {
    const k = Math.min(1, Math.max(0, (x - a) / (b - a)));
    return k * k * (3 - 2 * k);
  };
  const r = pauta.uRaio.value * liso(0, 0.34, u) * (1 + 0.14 * u);
  const f = 0.785398 + u * 8.325 + pauta.uVento.value;
  const p = pauta.uPonta.value[L];
  const k = liso(0, 0.2, u);
  const h = 1.62 - 2.45 * u ** 1.25 + (2 - L) * VAO + 0.03 * Math.sin(u * 9 + pauta.uTempo.value * 0.7);
  return s.set(p.x * (1 - k) + r * Math.sin(f) * k, (p.y + u * 1.5) * (1 - k) + h * k, p.z * (1 - k) + r * Math.cos(f) * k);
}

const SEG = 150;
export function linhas() {
  const g = new BufferGeometry();
  const v = new Float32Array(5 * (SEG + 1) * 2 * 3);
  const idx: number[] = [];
  let n = 0;
  for (let i = 0; i < 5; i++)
    for (let j = 0; j <= SEG; j++) {
      v.set([j / SEG, -1, i, j / SEG, 1, i], n * 3);
      n += 2;
      if (j < SEG) idx.push(n - 2, n - 1, n, n - 1, n + 1, n);
    }
  g.setAttribute('position', new BufferAttribute(v, 3));
  g.setIndex(idx);
  const m = new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: DoubleSide,
    blending: AdditiveBlending,
    uniforms: pauta,
    vertexShader: `${CAMINHO}
      varying float vU, vL, vF, vV;
      void main(){
        float u = position.x, L = position.z;
        vec4 a = viewMatrix * vec4(caminho(L, u), 1.0), b = viewMatrix * vec4(caminho(L, u + 0.004), 1.0);
        vec2 t = b.xy / -b.z - a.xy / -a.z;
        t = length(t) > 1e-6 ? normalize(t) : vec2(1.0, 0.0);
        a.xy += vec2(-t.y, t.x) * position.y * 0.019;
        vU = u; vL = position.y; vV = linha(uVibra, L);
        // o que está atrás da luva fica mais fraco
        vF = smoothstep(-1.3, 0.9, caminho(L, u).z);
        gl_Position = projectionMatrix * a;
      }`,
    fragmentShader: `
      varying float vU, vL, vF, vV; uniform float uCresce, uSome; uniform vec3 uAlma, uOsso;
      void main(){
        float d = abs(vL);
        float corpo = smoothstep(0.24, 0.10, d), halo = pow(1.0 - d, 3.0);
        float ha = smoothstep(uCresce, uCresce - 0.02, vU) * smoothstep(1.0, 0.80, vU);
        float cabeca = exp(-pow((vU - uCresce + 0.02) / 0.02, 2.0)) * step(uCresce, 0.99);
        vec3 c = mix(uAlma, uOsso, 0.35 + 0.4 * vV) * corpo * (0.62 + 1.1 * vV) + uAlma * halo * (0.13 + 0.9 * vV);
        c = c * ha * mix(0.22, 1.0, vF) + uOsso * cabeca * halo * 1.6;
        gl_FragColor = vec4(c * uSome, 1.0);
        #include <colorspace_fragment>
      }`,
  });
  const o = { g, m };
  return o;
}

/** as notas que correm nela: cabeça, haste e, às vezes, a bandeirola */
export function notas(quantas: number) {
  const g = new BufferGeometry();
  const v = new Float32Array(quantas * 4 * 3);
  const s = new Float32Array(quantas * 4 * 3);
  const idx: number[] = [];
  // três frases que se parecem e nunca são iguais
  const frases = [[0, 3, 5, 4], [1, 4, 6, 4], [0, 4, 7, 5]];
  for (let i = 0; i < quantas; i++) {
    const nota = frases[Math.floor(i / 4) % 3][i % 4] + (Math.floor(i / 12) % 2);
    const lugar = (Math.floor(i / 4) + (i % 4) * 0.21) / (quantas / 4);
    for (let k = 0; k < 4; k++) {
      v.set([k % 2 ? 1 : -1, k > 1 ? 1 : -1, 0], (i * 4 + k) * 3);
      s.set([lugar, 4 - nota / 2, i % 4 === 3 ? 0 : i % 2 ? 1 : 0], (i * 4 + k) * 3);
    }
    idx.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 1, i * 4 + 3, i * 4 + 2);
  }
  g.setAttribute('position', new BufferAttribute(v, 3));
  g.setAttribute('aN', new BufferAttribute(s, 3));
  g.setIndex(idx);
  const m = new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: DoubleSide,
    blending: AdditiveBlending,
    uniforms: pauta,
    vertexShader: `${CAMINHO}
      attribute vec3 aN; varying vec2 vP; varying float vA, vTipo, vV;
      void main(){
        float u = 0.22 + 0.78 * fract(aN.x - uTempo * 0.012);
        vec3 p = caminho(aN.y, u), q = caminho(aN.y, u + 0.006);
        vec4 a = viewMatrix * vec4(p, 1.0), b = viewMatrix * vec4(q, 1.0);
        // a nota fica em pé na pauta e nunca espelha
        vec2 t = normalize(b.xy - a.xy + vec2(1e-5, 0.0)); if (t.x < 0.0) t = -t;
        t = normalize(vec2(max(t.x, 0.25), clamp(t.y, -0.45, 0.45)));
        vec2 e = (position.xy + vec2(0.0, 0.62)) * 0.125;
        float achata = clamp(abs(dot(normalize(q - p), normalize(cameraPosition - p))), 0.0, 1.0);
        e.x *= sqrt(1.0 - achata * achata);
        a.xy += t * e.x + vec2(-t.y, t.x) * e.y;
        vP = position.xy; vTipo = aN.z; vV = linha(uVibra, aN.y);
        vA = smoothstep(uCresce - 0.05, uCresce - 0.16, u) * smoothstep(0.22, 0.32, u) * smoothstep(0.98, 0.84, u) * smoothstep(0.93, 0.70, achata) * mix(0.18, 1.0, smoothstep(-1.2, 0.9, p.z));
        gl_Position = projectionMatrix * a;
      }`,
    fragmentShader: `
      varying vec2 vP; varying float vA, vTipo, vV; uniform float uSome; uniform vec3 uAlma, uOsso;
      void main(){
        vec2 h = vP - vec2(0.0, -0.62); float c = cos(0.38), s = sin(0.38);
        h = vec2(c * h.x + s * h.y, -s * h.x + c * h.y) / vec2(0.36, 0.25);
        float w = fwidth(vP.x) * 1.4;
        float cabeca = smoothstep(1.0 + w * 3.0, 1.0 - w * 3.0, length(h));
        float haste = smoothstep(0.045 + w, 0.045, abs(vP.x - 0.31)) * step(-0.60, vP.y) * step(vP.y, 0.86);
        float y = 0.86 - vP.y;
        float band = vTipo * smoothstep(0.10 + w, 0.08, abs(vP.x - 0.33 - 0.55 * sin(clamp(y, 0.0, 1.0) * 2.4) * (1.0 - 0.25 * y)) ) * step(0.0, y) * step(y, 0.85) * step(0.31, vP.x);
        float brilho = exp(-dot(vP - vec2(0.0, -0.55), vP - vec2(0.0, -0.55)) * 3.2) * 0.16 * smoothstep(1.0, 0.45, abs(vP.x)) * smoothstep(-1.0, -0.75, vP.y);
        float f = max(cabeca, max(haste, band * (1.0 - y)));
        gl_FragColor = vec4((mix(uAlma, uOsso, 0.62) * f * (0.8 + vV) + uAlma * brilho * (1.0 + 3.0 * vV)) * vA * uSome, 1.0);
        #include <colorspace_fragment>
      }`,
  });
  return { g, m };
}

/** a luz das pedras e da pauta no tampo */
export function luzNaMesa() {
  const u = { uPedras: { value: 0 }, uPauta: { value: 0 }, uLuzCor: { value: ALMA } };
  return {
    u,
    antes: 'uniform float uPedras, uPauta; uniform vec3 uLuzCor;',
    luz: `
      vec2 pz = vChao.xz - vec2(0.10, 0.85);
      soma += uLuzCor * uPedras * 0.55 / (0.35 + dot(pz, pz) * 1.6);
      // a volta da frente, desfocada
      float an = length(vChao.xz) - 1.18;
      soma += uLuzCor * uPauta * (0.42 * exp(-an * an * 5.0) * smoothstep(-0.9, 0.8, vChao.z) + 0.10 / (0.6 + dot(vChao.xz, vChao.xz)));`,
  };
}
