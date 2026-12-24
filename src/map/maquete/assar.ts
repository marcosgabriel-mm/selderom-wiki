import {
  DataTexture,
  FloatType,
  GLSL3,
  LinearFilter,
  LinearMipmapLinearFilter,
  Mesh,
  NearestFilter,
  OrthographicCamera,
  PlaneGeometry,
  RedFormat,
  Scene,
  ShaderMaterial,
  Vector2,
  WebGLRenderTarget,
  type Texture,
  type WebGLRenderer,
} from 'three';
import { live } from '../../landing/store';
import { FAIXA, FUNDO, LARGURA, medidas } from '../medidas';
import type { PlantaViva } from '../planta';
import { COMUM } from './glsl';

export { medidas };

/**
 * Tudo o que na folha é parado (fibra do papel, beira queimada, tinta, encosta, oclusão, sombra da lua)
 * é desenhado uma vez só, em três texturas. O shader de cada quadro só lê: foi o que devolveu o FPS.
 * As cores vão em raiz quadrada (8 bits sem faixas no escuro); quem lê eleva ao quadrado.
 *
 * A pintura vai em tiras, uma por vez, esperando a placa terminar cada uma: feita de um fôlego só,
 * ela segurava a página por segundos. E fica guardada: voltar a um mapa não pinta de novo.
 */
export interface Assado {
  /** papel com a arte, antes de subir. a = tem papel aqui */
  plana: Texture;
  /** a mesma folha depois do relevo. a = água */
  erguida: Texture;
  /** rg = normal (x, z), b = oclusão, a = sombra da lua */
  relevo: Texture;
  pronto: Promise<void>;
  /** alguém está esperando por este mapa: passa na frente e pinta em tiras maiores */
  apressa: () => void;
}

/** de onde vem a lua (o mesmo vetor da luz direcional das cenas) */
export const LUA = [-7, 5.2, -5] as const;

/** ordem dos passes: a altura primeiro, depois quem lê dela */
const PASSE = { plana: 0, erguida: 1, relevo: 2, altura: 3 } as const;

const FRAG = /* glsl */ `
precision highp float;
precision highp sampler2D;
${COMUM}
uniform sampler2D uArte, uLimpo, uChao, uCosta, uAlt, uAltura, uNormal;
uniform vec2 uArteMetade;
uniform float uCidade;
uniform int uPasse;
in vec2 vUv;
out vec4 saida;

vec3 pergaminho(vec2 p){
  float m = fbm(p * 0.55), f = fbm(p * vec2(9.0, 2.2) + 11.0);
  vec3 c = mix(vec3(0.50, 0.375, 0.22), vec3(0.70, 0.575, 0.385), m);
  c *= 0.86 + 0.24 * f;
  float mancha = smoothstep(0.62, 0.78, fbm(p * 0.9 + 31.0));
  return c * (1.0 - 0.28 * mancha);
}
float cru(ivec2 i){ return texelFetch(uAlt, clamp(i, ivec2(0), textureSize(uAlt, 0) - 1), 0).r; }
/** altura com B-spline cúbica: sem os degraus do bilinear na normal */
float altura(vec2 p){
  vec2 borda = (uArteMetade - abs(p)) / 0.35;
  float b = min(borda.x, borda.y);
  if (b <= 0.0) return 0.0;
  vec2 t = (p / (2.0 * uArteMetade) + 0.5) * vec2(textureSize(uAlt, 0)) - 0.5;
  ivec2 i = ivec2(floor(t)); vec2 f = fract(t);
  vec4 wx = vec4((1.0-f.x)*(1.0-f.x)*(1.0-f.x), 3.0*f.x*f.x*f.x - 6.0*f.x*f.x + 4.0, -3.0*f.x*f.x*f.x + 3.0*f.x*f.x + 3.0*f.x + 1.0, f.x*f.x*f.x) / 6.0;
  vec4 wy = vec4((1.0-f.y)*(1.0-f.y)*(1.0-f.y), 3.0*f.y*f.y*f.y - 6.0*f.y*f.y + 4.0, -3.0*f.y*f.y*f.y + 3.0*f.y*f.y + 3.0*f.y + 1.0, f.y*f.y*f.y) / 6.0;
  float s = 0.0;
  for (int y = 0; y < 4; y++) for (int x = 0; x < 4; x++) s += wx[x] * wy[y] * cru(i + ivec2(x - 1, y - 1));
  return s * min(1.0, b);
}
/** no mundo, pedra e morro ganham grão que a malha não tem */
float grao(vec2 p, float h){ return (1.0 - uCidade) * step(0.02, abs(h)) * (0.030 * fbm(p * 5.0) + 0.012 * fbm(p * 17.0)) * smoothstep(0.05, 0.5, abs(h) + 0.12); }

// a altura já calculada fica numa textura do tamanho da folha: 24 bits em rgb, o grão em a
const float GRAO = 0.05;
vec4 guarda(float h, float g){
  vec3 e = fract(clamp((h + ${FUNDO.toFixed(1)}) / ${FAIXA.toFixed(1)}, 0.0, 0.99999) * vec3(1.0, 255.0, 65025.0));
  return vec4(e - e.yzz * vec3(1.0 / 255.0, 1.0 / 255.0, 0.0), g / GRAO);
}
vec4 lida(ivec2 i){ return texelFetch(uAltura, clamp(i, ivec2(0), textureSize(uAltura, 0) - 1), 0); }
float alturaDe(vec4 t){ return dot(t.rgb, vec3(1.0, 1.0 / 255.0, 1.0 / 65025.0)) * ${FAIXA.toFixed(1)} - ${FUNDO.toFixed(1)}; }
float alturaEm(vec2 p){ return alturaDe(lida(ivec2((p / (2.0 * uMetade) + 0.5) * vec2(textureSize(uAltura, 0))))); }
float comGrao(ivec2 i){ vec4 t = lida(i); return alturaDe(t) + t.a * GRAO; }

void main(){
  vec2 p = (vUv - 0.5) * 2.0 * uMetade;
  if (uPasse == ${PASSE.altura}) {
    float h = altura(p);
    saida = guarda(h, grao(p, h));
    return;
  }
  ivec2 aqui = ivec2(gl_FragCoord.xy);
  if (uPasse == ${PASSE.relevo}) {
    float h = alturaDe(lida(aqui));
    float texel = 2.0 * uMetade.x / float(textureSize(uAltura, 0).x);
    int d = max(1, int(0.016 / texel + 0.5));
    vec3 n = normalize(vec3(comGrao(aqui - ivec2(d, 0)) - comGrao(aqui + ivec2(d, 0)), 2.0 * float(d) * texel, comGrao(aqui - ivec2(0, d)) - comGrao(aqui + ivec2(0, d))));
    float o = 0.0;
    for (int k = 0; k < 14; k++) {
      float a = float(k) * 2.39996, r = 0.05 + 0.55 * float(k) / 14.0;
      o += clamp((alturaEm(p + vec2(cos(a), sin(a)) * r) - h) / r, 0.0, 1.6);
    }
    vec3 l = normalize(vec3(${LUA.map((v) => v.toFixed(2)).join(', ')}));
    float sombra = 1.0;
    for (int k = 1; k <= 26; k++) {
      float t = float(k) * 0.075;
      sombra = min(sombra, 1.0 - clamp((alturaEm(p + l.xz * t) - (h + 0.012 + l.y * t)) * 9.0 / (0.4 + t), 0.0, 1.0));
    }
    saida = vec4(n.xz * 0.5 + 0.5, 1.0 - clamp(o / 14.0 * 1.25, 0.0, 0.8), sombra);
    return;
  }
  vec2 beira = uMetade - abs(p);
  float gasto = fbm(p * 3.1) * 0.13 + fbm(p * 14.0) * 0.05;
  vec3 papel = pergaminho(p) * mix(0.25, 1.0, smoothstep(gasto, gasto + 0.22, beira.y));
  vec2 uvA = clamp(p / (2.0 * uArteMetade) + 0.5, 0.0, 1.0);
  vec2 dA = uArteMetade - abs(p);
  float naArte = smoothstep(0.0, 0.5, min(dA.x, dA.y) - 0.22 * fbm(p * 2.3));
  vec3 arte = texture(uArte, uvA).rgb;
  if (uPasse == ${PASSE.plana}) {
    saida = vec4(sqrt(mix(papel, arte, naArte)), smoothstep(-0.004, 0.004, beira.y - gasto));
    return;
  }
  vec3 chaoPx = texture(uChao, uvA).rgb;
  vec3 limpo = mix(arte, texture(uLimpo, uvA).rgb, uCidade);
  float agua = smoothstep(0.35, 0.65, chaoPx.r) * naArte;
  // água da cidade vira tinta funda; no mundo a arte do mar continua embaixo
  vec3 funda = mix(vec3(0.010, 0.060, 0.068), vec3(0.030, 0.150, 0.155), smoothstep(1.0, 0.4, chaoPx.r));
  vec3 cor = mix(limpo, mix(limpo * vec3(0.34, 0.47, 0.48), funda, uCidade), agua);
  cor = mix(cor, cor * 0.72 + vec3(0.05, 0.036, 0.02), chaoPx.g * uCidade * (1.0 - agua) * 0.75);
  vec3 nn;
  nn.xz = texelFetch(uNormal, aqui, 0).rg * 2.0 - 1.0;
  nn.y = sqrt(max(0.0, 1.0 - dot(nn.xz, nn.xz)));
  // encostas: a tinta escorre e o papel mostra as camadas
  float h = alturaDe(lida(aqui));
  float ladeira = smoothstep(0.86, 0.42, nn.y) * step(0.004, abs(h)) * (1.0 - agua);
  float estrato = 0.72 + 0.28 * sin(h * 190.0 + fbm(p * 7.0) * 5.0);
  cor = mix(cor, cor * vec3(0.42, 0.36, 0.30) * estrato, ladeira * 0.8);
  if (uCidade < 0.5) {
    float seco = 1.0 - agua;
    // manchas de capim e de terra batida
    float capim = smoothstep(0.42, 0.7, fbm(p * 1.3 + 3.0)) * smoothstep(0.5, 0.2, h) * step(0.18, arte.r - arte.b);
    cor = mix(cor, cor * vec3(0.72, 0.80, 0.56), capim * 0.55 * seco);
    // hachura de nanquim nas encostas, no sentido em que a água desce
    float incl = smoothstep(0.93, 0.70, nn.y);
    vec2 dir = normalize(nn.xz + 1e-4);
    float risco = ruido(vec2(dot(p, vec2(-dir.y, dir.x)) * 62.0, dot(p, dir) * 7.0));
    cor *= 1.0 - 0.45 * incl * smoothstep(0.52, 0.72, risco) * seco;
    // a cratera: terra queimada na beira, estratos na parede e o fundo ainda em brasa
    vec2 pc = (p - vec2(3.18, -2.78)) / vec2(0.82, 0.68);
    float dc = length(pc);
    if (dc < 2.2) {
      float cava = smoothstep(0.10, -0.06, h) * step(dc, 1.6);
      vec3 rocha = mix(vec3(0.34, 0.25, 0.18), vec3(0.11, 0.075, 0.065), smoothstep(-0.05, -0.75, h));
      rocha *= (0.70 + 0.30 * sin(h * 95.0 + fbm(p * 6.0) * 4.0)) * (0.75 + 0.5 * fbm(p * 24.0));
      float veio = 1.0 - smoothstep(0.0, 0.07, abs(fbm(p * 7.0 + 5.0) - 0.5));
      rocha += vec3(0.75, 0.10, 0.05) * veio * smoothstep(-0.42, -0.80, h);
      cor = mix(cor, rocha, cava);
      float raioQ = ruido(vec2(atan(pc.y, pc.x) * 9.0, dc * 1.5));
      float queima = smoothstep(2.1, 1.0, dc + 0.6 * raioQ) * (1.0 - cava) * seco;
      cor = mix(cor, cor * vec3(0.34, 0.27, 0.23), queima * 0.8);
    }
    // neve no alto e no norte
    float neve = smoothstep(0.52, 0.80, h + 0.22 * fbm(p * 6.0) - 0.10) * smoothstep(0.35, 0.75, nn.y) * smoothstep(-0.9, -1.6, p.y) * step(p.x, -1.0);
    cor = mix(cor, vec3(0.80, 0.82, 0.80), neve * 0.9);
    // lavoura: retalhos com o risco do arado
    float roca = smoothstep(0.25, 0.33, chaoPx.b) * seco;
    vec3 tom = mix(vec3(0.27, 0.25, 0.10), mix(vec3(0.52, 0.38, 0.13), vec3(0.36, 0.33, 0.17), step(0.72, chaoPx.b)), step(0.53, chaoPx.b));
    cor = mix(cor, tom * 0.72 * (0.6 + 0.7 * fbm(p * 30.0)), roca * 0.85);
    // estrada: tracejado de tinta
    cor = mix(cor, vec3(0.10, 0.055, 0.030), smoothstep(0.15, 0.7, chaoPx.g) * 0.78 * seco);
    // costa: raso mais claro, espuma e as linhas de maré dos mapas antigos
    if (agua > 0.02) {
      float d = texture(uCosta, uvA).r * 0.63 + 0.06 * (fbm(p * 5.0) - 0.5);
      cor *= 1.0 + 0.85 * smoothstep(0.34, 0.0, d);
      float mare = smoothstep(0.30, 0.46, abs(fract(d / 0.105) - 0.5)) * smoothstep(0.42, 0.08, d);
      cor = mix(cor, vec3(0.62, 0.66, 0.58), mare * 0.34 * agua);
    }
  }
  saida = vec4(sqrt(mix(papel, cor, naArte)), agua);
}`;

/** um mapa sendo pintado: cada chamada de `passo` faz uma tira e devolve falso quando acabou */
interface Servico {
  urgente: boolean;
  /** pinta uma tira; `linhas` diz quantas cabem na vez deste passe. `feito` recebe o que foi pintado */
  passo: (linhas: (passe: number) => number, feito: (passe: number, n: number) => void) => boolean;
  fim: () => void;
}
interface Forno {
  mat: ShaderMaterial;
  cena: Scene;
  camera: OrthographicCamera;
  compilado: Promise<unknown>;
  fila: Servico[];
  aceso: boolean;
  /** linhas por milissegundo que a placa pinta em cada passe (cada um tem o seu peso) */
  ritmo: Map<number, number>;
}

/** o shader da pintura é um só por renderizador: compilar é caro, desenhar não */
const fornos = new WeakMap<WebGLRenderer, Forno>();
function forno(gl: WebGLRenderer): Forno {
  let f = fornos.get(gl);
  if (!f) {
    const mat = new ShaderMaterial({
      glslVersion: GLSL3,
      uniforms: {
        uArte: { value: null },
        uLimpo: { value: null },
        uChao: { value: null },
        uCosta: { value: null },
        uAlt: { value: null },
        uAltura: { value: null },
        uNormal: { value: null },
        uArteMetade: { value: new Vector2() },
        uMetade: { value: new Vector2() },
        uCidade: { value: 0 },
        uPasse: { value: 0 },
      },
      vertexShader: /* glsl */ `out vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy * 2.0, 0.0, 1.0); }`,
      fragmentShader: FRAG,
      depthTest: false,
      depthWrite: false,
    });
    const quad = new Mesh(new PlaneGeometry(1, 1), mat);
    quad.frustumCulled = false;
    const cena = new Scene();
    cena.add(quad);
    const camera = new OrthographicCamera();
    // compila com um alvo ligado: a chave do programa depende dele
    const amostra = new WebGLRenderTarget(1, 1, { depthBuffer: false });
    const antes = gl.getRenderTarget();
    gl.setRenderTarget(amostra);
    const compilado = gl.compileAsync(cena, camera).then(() => amostra.dispose());
    gl.setRenderTarget(antes);
    f = { mat, cena, camera, compilado, fila: [], aceso: false, ritmo: new Map() };
    fornos.set(gl, f);
  }
  return f;
}

/** resolve quando a placa terminou tudo o que foi pedido até aqui, sem prender a página */
function placaLivre(ctx: WebGL2RenderingContext) {
  const cerca = ctx.fenceSync(ctx.SYNC_GPU_COMMANDS_COMPLETE, 0);
  ctx.flush();
  return new Promise<void>((ok) => {
    if (!cerca) return ok();
    const ver = () => {
      if (!ctx.isContextLost() && ctx.clientWaitSync(cerca, 0, 0) === ctx.TIMEOUT_EXPIRED) return void setTimeout(ver, 1);
      ctx.deleteSync(cerca);
      ok();
    };
    setTimeout(ver, 1);
  });
}
export const proximoQuadro = () => new Promise<void>((ok) => {
  // aba escondida não tem quadro: segue pelo relógio
  if (document.hidden) setTimeout(ok, 30);
  else requestAnimationFrame(() => ok());
});

async function trabalhar(gl: WebGLRenderer, f: Forno) {
  if (f.aceso) return;
  f.aceso = true;
  await f.compilado;
  const ctx = gl.getContext() as WebGL2RenderingContext;
  while (f.fila.length && !ctx.isContextLost()) {
    const s = f.fila.find((x) => x.urgente) ?? f.fila[0];
    const urgente = s.urgente;
    if (!urgente) await proximoQuadro();
    // com alguém esperando, tiras de uns 14 ms; no silêncio, 5 ms por quadro
    const alvo = urgente ? 14 : 5;
    let pintado: [number, number] | null = null;
    const t = performance.now();
    const resta = s.passo(
      (passe) => Math.round(Math.min(512, Math.max(24, (f.ritmo.get(passe) ?? 6) * alvo))),
      (passe, n) => void (pintado = [passe, n]),
    );
    await placaLivre(ctx);
    // o ritmo só se aprende com pressa, quando a cena não está desenhando: no silêncio a espera inclui o
    // quadro dela, a tira parecia lenta, encolhia até o mínimo e a pintura se arrastava por minutos
    if (urgente && pintado) {
      const [passe, n] = pintado as [number, number];
      const antes = f.ritmo.get(passe) ?? 6;
      f.ritmo.set(passe, Math.min(antes * 1.8, Math.max(antes * 0.5, n / Math.max(1, performance.now() - t))));
    }
    if (!resta) {
      f.fila.splice(f.fila.indexOf(s), 1);
      s.fim();
    }
  }
  f.aceso = false;
}

function assar(gl: WebGLRenderer, planta: PlantaViva): Assado {
  const cidade = planta.id !== 'selderom';
  const { mx, mz } = medidas(planta);
  const lado = live.tier === 'high' ? 2048 : 1280;
  const alvo = (w: number) => new WebGLRenderTarget(w, Math.round((w * mz) / mx), { depthBuffer: false, generateMipmaps: false, minFilter: LinearMipmapLinearFilter, magFilter: LinearFilter, anisotropy: 4 });
  // nas cidades a arte plana só aparece enquanto o papiro abre: metade do tamanho basta
  const [plana, erguida, relevo] = [alvo(cidade ? lado / 2 : lado), alvo(lado), alvo(lado)];
  const altura = new WebGLRenderTarget(lado, erguida.height, { depthBuffer: false, generateMipmaps: false, minFilter: NearestFilter, magFilter: NearestFilter });
  const alt = new DataTexture(planta.relevo.alt, planta.relevo.w, planta.relevo.h, RedFormat, FloatType);
  alt.minFilter = alt.magFilter = NearestFilter;
  alt.needsUpdate = true;

  const f = forno(gl);
  const origem = [alt, planta.arte, planta.chao, planta.costa, planta.limpo === planta.arte ? null : planta.limpo].filter((t): t is Texture => !!t);
  const passes: [number, WebGLRenderTarget][] = [[PASSE.altura, altura], [PASSE.relevo, relevo], [PASSE.erguida, erguida], [PASSE.plana, plana]];
  let subidas = 0;
  let qual = 0;
  let y = 0;

  const passo: Servico['passo'] = (linhas, feito) => {
    // primeiro sobem as imagens, uma por vez
    if (subidas < origem.length) {
      gl.initTexture(origem[subidas++]);
      return true;
    }
    const [passe, rt] = passes[qual];
    const u = f.mat.uniforms;
    u.uArte.value = planta.arte;
    u.uLimpo.value = planta.limpo;
    u.uChao.value = planta.chao;
    u.uCosta.value = planta.costa;
    u.uAlt.value = alt;
    u.uAltura.value = passe === PASSE.altura ? null : altura.texture;
    u.uNormal.value = passe === PASSE.erguida ? relevo.texture : null;
    u.uArteMetade.value.set(LARGURA / 2, planta.prof / 2);
    u.uMetade.value.set(mx, mz);
    u.uCidade.value = cidade ? 1 : 0;
    u.uPasse.value = passe;
    const n = Math.min(linhas(passe), rt.height - y);
    feito(passe, n);
    rt.scissorTest = true;
    rt.scissor.set(0, y, rt.width, n);
    y += n;
    // os níveis menores só na última tira
    if (y >= rt.height && passe !== PASSE.altura) rt.texture.generateMipmaps = true;
    const [antes, limpa] = [gl.getRenderTarget(), gl.autoClear];
    gl.autoClear = false;
    gl.setRenderTarget(rt);
    gl.render(f.cena, f.camera);
    gl.setRenderTarget(antes);
    gl.autoClear = limpa;
    if (y < rt.height) return true;
    y = 0;
    return ++qual < passes.length;
  };

  const servico: Servico = { urgente: false, passo, fim: () => undefined };
  const pronto = new Promise<void>((ok) => {
    servico.fim = () => {
      // as imagens de origem já cumpriram o papel: saem da memória da placa (voltam se outro renderizador precisar)
      for (const t of origem) t.dispose();
      altura.dispose();
      ok();
    };
  });
  f.fila.push(servico);
  void trabalhar(gl, f);
  return { plana: plana.texture, erguida: erguida.texture, relevo: relevo.texture, pronto, apressa: () => void (servico.urgente = true) };
}

const guardados = new WeakMap<WebGLRenderer, Map<string, Assado>>();

/** As três texturas da folha: existem na hora (em branco); `pronto` avisa quando estão pintadas. Uma vez por renderizador. */
export function assadoDe(gl: WebGLRenderer, planta: PlantaViva): Assado {
  let daqui = guardados.get(gl);
  if (!daqui) guardados.set(gl, (daqui = new Map()));
  let a = daqui.get(planta.id);
  if (!a) daqui.set(planta.id, (a = assar(gl, planta)));
  return a;
}
