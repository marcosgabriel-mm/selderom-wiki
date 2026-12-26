import { AdditiveBlending, BufferAttribute, BufferGeometry, Color, DoubleSide, Matrix4, ShaderMaterial, Vector3, type Texture } from 'three';
import { RUIDO } from '../comum/modelo';

export const ALMA = new Color('#37f8fb');
/** a ponta da alma, na arte da mesa, é quase osso */
export const OSSO = new Color('#f4ead2');

export interface Medidas {
  eixo: number[];
  gancho: number;
  z0: number;
  z1: number;
  a0: number;
  a1: number;
  meio: number;
}

/** o que há dentro: almas que sobem e batem no vidro */
export function vidro() {
  return new ShaderMaterial({
    side: DoubleSide,
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    uniforms: { uTempo: { value: 0 }, uCheio: { value: 1 }, uPorta: { value: 0 }, uAlma: { value: ALMA }, uOsso: { value: OSSO } },
    vertexShader: `varying vec3 vP, vV; void main(){ vP = position; vec4 m = modelViewMatrix * vec4(position, 1.0); vV = m.xyz; gl_Position = projectionMatrix * m; }`,
    fragmentShader: `${RUIDO}
      varying vec3 vP, vV; uniform float uTempo, uCheio, uPorta; uniform vec3 uAlma, uOsso;
      void main(){
        float a = atan(vP.z, vP.x);
        vec3 q = vec3(cos(a + uTempo * 0.35 + vP.y) * 1.7, vP.y * 2.1 - uTempo * 0.42, sin(a + uTempo * 0.35 + vP.y) * 1.7);
        float n = rn(q + 2.0 * rn(q * 0.8 + 5.0));
        float m = rn(q * 2.7 + n * 2.5);
        float fio = pow(1.0 - abs(n * 2.0 - 1.0), 4.0);
        float brasa = smoothstep(0.35, 0.95, n * 0.65 + m * 0.5);
        vec3 c = uAlma * (0.06 + 0.42 * brasa + 0.5 * fio) + uOsso * pow(m * n, 2.0) * 1.7;
        // a folha da frente sai do caminho quando a portinhola abre
        float frente = smoothstep(0.55, 0.50, abs(a - 1.5707963));
        c *= uCheio * (1.0 - 0.92 * frente * uPorta);
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}

/** a luz que sai pelo recorte das chapas e corre na mesa quando ele balança */
export function luzNaMesa(folha: Texture, d: Medidas) {
  const u = {
    tFolha: { value: folha },
    /** do mundo para o espaço do lampião */
    uPara: { value: new Matrix4() },
    uFonte: { value: new Vector3() },
    uCheia: { value: 0 },
    uPorta: { value: 0 },
    uCor: { value: ALMA },
    uEla: { value: new Vector3(0, -9, 0) },
    uDela: { value: 0 },
  };
  return {
    u,
    antes: 'uniform sampler2D tFolha; uniform mat4 uPara; uniform vec3 uFonte, uCor, uEla; uniform float uCheia, uPorta, uDela;',
    luz: `
      vec3 pl = (uPara * vec4(vChao, 1.0)).xyz;
      vec3 rl = pl - uFonte;
      // em que chapa o raio sai
      float an = atan(rl.z, rl.x) - 1.5707963;
      float k = floor(an / 1.0471976 + 0.5);
      float fa = 1.5707963 + k * 1.0471976;
      vec2 df = vec2(cos(fa), sin(fa)), lf = vec2(-df.y, df.x);
      float tomba = ${((d.a1 - d.a0) / (d.z1 - d.z0)).toFixed(5)};
      // dot(p.xz, df) = a0 + (y - z0) * tomba
      float s = (${d.a0.toFixed(4)} + (uFonte.y - (${d.z0.toFixed(4)})) * tomba - dot(uFonte.xz, df)) / (dot(rl.xz, df) - rl.y * tomba);
      vec3 pc = uFonte + rl * s;
      vec2 uvf = vec2(0.5 + dot(pc.xz, lf) / 0.6, 0.5 - (pc.y - (${d.meio.toFixed(4)})) * 1.002 / 1.16);
      float longe = length(rl);
      float furo = textureLod(tFolha, uvf, clamp(longe * 0.75 - 0.2, 0.0, 5.0)).r * step(abs(uvf.x - 0.5), 0.5) * step(abs(uvf.y - 0.5), 0.5);
      // a porta aberta joga um painel inteiro de luz
      float aberta = abs(mod(k, 6.0)) < 0.5 ? uPorta : 0.0;
      float quadro = smoothstep(0.47, 0.40, abs(uvf.x - 0.5)) * smoothstep(0.5, 0.42, abs(uvf.y - 0.5));
      furo = mix(furo, quadro, aberta);
      // a bandeja tapa o que cairia perto do pé
      float tapa = smoothstep(1.25, 1.75, length(rl.xz) / max(0.2, -rl.y) * 1.45);
      soma += uCor * furo * tapa * uCheia * 26.0 / (longe * longe);
      // a sobra: o ar em volta também clareia
      soma += uCor * uCheia * 0.5 / (0.6 + longe * longe);
      vec3 de = uEla - vChao;
      soma += mix(uCor, vec3(1.0, 0.95, 0.85), 0.45) * uDela * 1.6 * max(0.0, de.y) / pow(0.08 + dot(de, de), 1.5);`,
  };
}

const SEG = 56;
/** fitas: cada alma é uma tira que o shader pendura no próprio caminho. `aTipo`: 0 vai embora, 1 é a que fica, 2 é a fumaça que escapa pelas bocas */
export function fitas(quantas: number, vazam: number) {
  const n = quantas + 1 + vazam;
  const g = new BufferGeometry();
  const s = new Float32Array(n * (SEG + 1) * 2 * 3);
  const r = new Float32Array(n * (SEG + 1) * 2 * 4);
  const idx: number[] = [];
  let v = 0;
  for (let i = 0; i < n; i++) {
    const tipo = i < quantas ? 0 : i === quantas ? 1 : 2;
    const sorte = tipo === 2 ? [(i - quantas - 1) % 6, Math.random(), Math.random(), Math.random()] : [i / quantas, Math.random(), Math.random(), Math.random()];
    for (let j = 0; j <= SEG; j++) {
      for (const lado of [-1, 1]) {
        s.set([j / SEG, lado, tipo], v * 3);
        r.set(sorte, v * 4);
        v++;
      }
      if (j < SEG) {
        const a = v - 2;
        idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
      }
    }
  }
  g.setAttribute('position', new BufferAttribute(s, 3));
  g.setAttribute('aS', new BufferAttribute(r, 4));
  g.setIndex(idx);
  return g;
}

/** quando cada alma sai, em segundos depois que a porta cede */
export const SAI_ELA = 3.3;
export function almas() {
  return new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: DoubleSide,
    blending: AdditiveBlending,
    uniforms: {
      uT: { value: 0 },
      uTempo: { value: 0 },
      uLargo: { value: 1 },
      uVaza: { value: 1 },
      uSome: { value: 1 },
      /** onde ela para, no espaço do lampião */
      uPousa: { value: new Vector3(0.95, 0.1, 1.3) },
      uAlma: { value: ALMA },
      uOsso: { value: OSSO },
    },
    vertexShader: `
      attribute vec4 aS; uniform float uT, uTempo, uLargo, uVaza, uSome; uniform vec3 uPousa;
      varying float vU, vL, vA, vTipo, vSorte;
      vec3 caminho(float u, float tipo){
        if (tipo > 1.5) {
          // da boca de uma chapa, enrola e se desfaz
          float f = 1.5707963 + aS.x * 1.0471976;
          vec3 d = vec3(cos(f), 0.0, sin(f)), l = vec3(-d.z, 0.0, d.x);
          float e = u * 1.15;
          return d * (0.42 + 0.62 * e - 0.10 * e * e) + l * (0.20 * sin(e * 4.2 + aS.y * 6.28) * e + (aS.z - 0.5) * 0.5 * e) + vec3(0.0, -0.08 + 0.16 * sin(e * 3.1 + aS.w * 6.28) * e + 0.34 * e * e, 0.0);
        }
        // do meio, pela porta, para a roda, para o alto
        float v = u * (0.9 + 0.3 * aS.y);
        vec3 porta = vec3((aS.z - 0.5) * 0.22, -0.10 + (aS.w - 0.5) * 0.5, 0.0) + vec3(0.0, 0.0, 1.0) * v * 1.35;
        porta += vec3(sin(v * 7.0 + aS.w * 6.28), cos(v * 6.0 + aS.z * 6.28), 0.0) * 0.05 * v;
        float w = max(0.0, v - 0.55);
        float ang = 1.5707963 - w * (2.1 + 0.9 * aS.w);
        float raio = (0.92 + 0.55 * aS.z) * uLargo + 0.10 * sin(w * 3.0 + aS.y * 6.28);
        float sobe = -0.25 + (aS.w - 0.5) * 0.9 + 0.16 * w + 0.085 * w * w * w * (0.6 + 0.8 * aS.y);
        vec3 roda = vec3(cos(ang) * raio, sobe + 0.09 * sin(w * 4.4 + aS.x * 30.0), sin(ang) * raio);
        vec3 p = mix(porta, roda, smoothstep(0.35, 1.05, v));
        if (tipo > 0.5) {
          // ela dá uma volta e para na frente de quem olha
          float x = max(0.0, u - 3.0);
          vec3 fica = uPousa + vec3(0.20 * sin(u * 0.95), 0.27 * sin(u * 0.62 + 1.0) + 0.05 * sin(u * 1.9), 0.20 * cos(u * 0.95));
          p = mix(p, fica, smoothstep(2.6, 4.6, u));
        }
        return p;
      }
      void main(){
        float j = position.x, lado = position.y, tipo = position.z;
        float idade, comp, larg;
        if (tipo > 1.5) {
          float ciclo = fract(uTempo * (0.11 + 0.05 * aS.y) + aS.z);
          idade = ciclo * 1.9; comp = 1.0; larg = 0.060;
          vA = uVaza * smoothstep(0.0, 0.2, ciclo) * smoothstep(1.0, 0.5, ciclo) * 0.42;
        } else if (tipo > 0.5) {
          idade = uT - ${SAI_ELA.toFixed(1)}; comp = mix(1.3, 5.2, smoothstep(3.0, 8.0, idade)); larg = 0.085;
          vA = smoothstep(0.0, 0.3, idade) * 1.5;
        } else {
          idade = uT - aS.x * 3.6 - aS.y * 0.35; comp = 0.95 + 0.5 * aS.z; larg = 0.046 + 0.034 * aS.w;
          vA = smoothstep(0.0, 0.3, idade) * smoothstep(6.6, 4.6, idade);
        }
        vA *= uSome;
        float u = idade - j * comp;
        // a cauda ainda está lá dentro
        vA *= smoothstep(-0.02, 0.12, u);
        u = max(u, 0.0);
        vec3 p = caminho(u, tipo), q = caminho(u + 0.02, tipo);
        vec4 mp = modelViewMatrix * vec4(p, 1.0), mq = modelViewMatrix * vec4(q, 1.0);
        vec2 t = mq.xy / -mq.z - mp.xy / -mp.z;
        // vista de ponta, a fita vira um nó: some antes disso
        if (tipo > 1.5) vA *= smoothstep(0.0004, 0.0022, length(t));
        t = length(t) > 1e-6 ? normalize(t) : vec2(0.0, 1.0);
        float forma = tipo > 1.5 ? pow(sin(3.14159 * clamp(j, 0.0, 1.0)), 0.7) * (0.35 + 1.2 * (1.0 - j)) : sqrt(clamp(j * 11.0, 0.0, 1.0)) * pow(1.0 - j, 0.8) * (1.0 + 0.35 * sin(j * 16.0 - uTempo * 5.0 + aS.y * 9.0) * j);
        mp.xy += vec2(-t.y, t.x) * lado * larg * forma;
        vU = j; vL = lado; vTipo = tipo; vSorte = aS.y * 17.0 + aS.x;
        gl_Position = projectionMatrix * mp;
      }`,
    fragmentShader: `${RUIDO}
      varying float vU, vL, vA, vTipo, vSorte; uniform float uTempo; uniform vec3 uAlma, uOsso;
      void main(){
        float d = 1.0 - abs(vL);
        float corpo = d * d * (3.0 - 2.0 * d);
        float n = rn(vec3(vU * 7.0 - uTempo * 1.4, vL * 1.6, vSorte));
        float fio = pow(1.0 - abs(n * 2.0 - 1.0), 2.0);
        float cabeca = smoothstep(0.20, 0.03, vU) * smoothstep(0.0, 0.035, vU) * step(vTipo, 1.5);
        float osso = vTipo > 1.5 ? smoothstep(0.75, 0.1, vU) : vTipo > 0.5 ? 0.55 : smoothstep(0.35, 1.0, vU) * 0.75;
        vec3 c = mix(uAlma, uOsso, osso);
        // as duas pontas se desfazem
        float ponta = smoothstep(0.0, vTipo > 1.5 ? 0.45 : 0.06, vU) * smoothstep(1.0, 0.55, vU);
        float f = corpo * (0.06 + 0.50 * fio * fio) * (1.0 - vU * 0.6) * ponta + cabeca * pow(d, 2.2) * 0.75;
        gl_FragColor = vec4(c * f * vA, 1.0);
        #include <colorspace_fragment>
      }`,
  });
}

/** onde ela está agora: a mesma conta do shader, para a luz que ela joga na mesa */
export function ondeEla(t: number, pousa: Vector3, saida: Vector3) {
  const u = t - SAI_ELA;
  return saida.set(pousa.x + 0.2 * Math.sin(u * 0.95), pousa.y + 0.27 * Math.sin(u * 0.62 + 1) + 0.05 * Math.sin(u * 1.9), pousa.z + 0.2 * Math.cos(u * 0.95));
}
