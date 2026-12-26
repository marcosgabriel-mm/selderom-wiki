import { useFrame, useLoader } from '@react-three/fiber';
import { useEffect, useMemo, useRef, useState } from 'react';
import { AdditiveBlending, BufferAttribute, BufferGeometry, MathUtils, ShaderMaterial, TextureLoader, Vector3, type Points } from 'three';
import { sound } from '../../lib/audio';
import { cena, volta } from '../palco/estado';
import { luz, luzGLSL } from '../palco/luz';
import { ARTE, noMundo, QUARTO, type Sala } from '../palco/sala';
import { ALVO, apagar, CARTA, carta, FIGURAS, LEAO, naCarta, SOL } from './carta';
import { PINOS } from './pinos';
import { estante, FIOS } from './tinta';

const EIXO = new Vector3(0, 1, 0);
/** a cidade se solta da parede: fica entre a carta e quem olha, na frente da esfera de latão */
const SOLTA = 3.3;
const suave = (a: number, b: number, x: number) => MathUtils.smoothstep(x, a, b);
const chegar = (de: number, ate: number, dt: number, s: number) => (cena.reduzido ? ate : de + MathUtils.clamp(ate - de, -dt / s, dt / s));

const vertice = /* glsl */ `
attribute vec4 aVai;attribute vec2 aDado;
uniform vec2 uTela;uniform float uCidade,uCarta;varying float vA;
${luzGLSL}
const float F=${ARTE.f.toFixed(1)};
void main(){
  // cada grão sai na sua hora e faz a sua curva
  float t=clamp(uCidade*1.75-aDado.y*.75,0.,1.);t*=t*(3.-2.*t);
  vec2 d=aVai.zw-aVai.xy,lado=vec2(-d.y,d.x)*(aDado.y-.5)*1.1;
  vec2 q=aVai.xy+d*t+lado*sin(3.14159*t)*.6;
  float z=mix(${(CARTA.z - 0.03).toFixed(2)},${SOLTA.toFixed(1)},t);
  vec4 v=viewMatrix*modelMatrix*vec4((q.x-768.)/F*z,-(q.y-670.)/F*z,-z,1.);
  gl_Position=projectionMatrix*v;
  gl_PointSize=uTela.y*mix(.0085,.0068+.0045*aDado.x,t)/max(.4,-v.z);
  vA=uCarta*smoothstep(0.,.06,uCidade)*mix(.8,aDado.x,t)*(.86+.14*sin(uT*(1.+aDado.y*2.)+aDado.y*60.));
}`;
const fragmento = /* glsl */ `varying float vA;
void main(){float d=length(gl_PointCoord-.5)*2.;gl_FragColor=vec4(vec3(1.,.8,.46)*smoothstep(1.,.35,d)*vA,1.);}`;

/** O dia da biblioteca: a porta que fecha e abre, o relógio na hora de quem visita, as estrelas que a mão liga e a cidade que sai delas. */
export function Ceu({ base, paredes, baixo }: { base: string; paredes: Sala[]; baixo: boolean }) {
  const figuras = useLoader(TextureLoader, `${base}/figuras.webp`);
  const [geo, setGeo] = useState<BufferGeometry | null>(null);
  const pontos = useRef<Points>(null);
  const antes = useRef({ fechada: 0, relogio: -1, solta: 0 }).current;
  const { p, sol, meio } = useMemo(() => {
    const em = (x: number, y: number, z: number) => noMundo(x, y, z, new Vector3(), paredes[1].arte).applyAxisAngle(EIXO, -QUARTO);
    return { p: new Vector3(), sol: em(SOL.x, SOL.y, 3.7), meio: em(CARTA.x, CARTA.y, 3.45) };
  }, [paredes]);
  const mat = useMemo(() => {
    estante.uFiguras.value = figuras;
    return new ShaderMaterial({ vertexShader: vertice, fragmentShader: fragmento, uniforms: { ...luz, ...estante }, transparent: true, depthTest: false, depthWrite: false, blending: AdditiveBlending });
  }, [figuras]);
  useEffect(() => {
    let vivo = true;
    let g: BufferGeometry | null = null;
    fetch(`${base}/lys.bin`)
      .then((r) => r.arrayBuffer())
      .then((b) => {
        if (!vivo) return;
        const u = new Uint16Array(b);
        const n = Math.floor((u.length / 5) * (baixo ? 0.6 : 1));
        const [vai, dado, pos] = [new Float32Array(n * 4), new Float32Array(n * 2), new Float32Array(n * 3)];
        for (let i = 0; i < n; i++) {
          for (let k = 0; k < 4; k++) vai[i * 4 + k] = u[i * 5 + k] / 16;
          dado[i * 2] = u[i * 5 + 4] / 1000;
          dado[i * 2 + 1] = Math.random();
        }
        g = new BufferGeometry();
        g.setAttribute('position', new BufferAttribute(pos, 3));
        g.setAttribute('aVai', new BufferAttribute(vai, 4));
        g.setAttribute('aDado', new BufferAttribute(dado, 2));
        setGeo(g);
      });
    return () => {
      vivo = false;
      g?.dispose();
      apagar();
      carta.cidade = 0;
    };
  }, [base, baixo]);

  useFrame(({ camera, size }, dt0) => {
    const dt = Math.min(dt0, 0.05);
    const c = cena.agora;
    const t = luz.uT.value;

    // a porta da rua, e quem espera do outro lado trocando o pé de apoio
    estante.uFechada.value = suave(0, 1, c.fechada);
    if (antes.fechada > 0.5 && c.fechada <= 0.5 && c.devolve > 0.3) sound.porta();
    antes.fechada = c.fechada;
    estante.uPes.value = cena.reduzido ? 14 : 34 * Math.sin(t * 0.32) + 5 * Math.sin(t * 1.9);

    const agora = new Date();
    const minuto = agora.getMinutes() + agora.getSeconds() / 60;
    estante.uHora.value.set((((agora.getHours() % 12) + minuto / 60) / 12) * Math.PI * 2, (minuto / 60) * Math.PI * 2);

    // a carta: cada figura aparece inteira depois da última estrela dela, e acende o astro que anda com ela
    const f = estante.uFigura.value;
    f.x = chegar(f.x, carta.figura > 0 ? 1 : 0, dt, 1.5);
    f.y = chegar(f.y, carta.figura > 1 ? 1 : 0, dt, 1.2);
    f.z = chegar(f.z, f.x > 0.6 ? 1 : 0, dt, 1.6);
    f.w = chegar(f.w, f.y > 0.6 ? 1 : 0, dt, 1.4);
    carta.cidade = chegar(carta.cidade, carta.figura > 1 && f.w === 1 ? 1 : 0, dt, carta.figura > 1 ? 6.5 : 0.9);
    estante.uCidade.value = carta.cidade;
    estante.uCarta.value = c.estrelas;
    estante.uCeuDela.value = c.noite;

    // os fios que já passaram, e o que está na mão
    let k = 0;
    FIGURAS.forEach((pts, i) => {
      const quantas = i < carta.figura ? pts.length : i === carta.figura ? carta.passo : 0;
      for (let j = 1; j < pts.length; j++, k++) {
        const v = estante.uFios.value[k];
        if (j < quantas) v.set(...pts[j - 1], ...pts[j]);
        else v.set(0, 0, 0, 0);
      }
    });
    const solto = estante.uFios.value[FIOS - 1];
    const ultima = carta.passo > 0 ? FIGURAS[carta.figura]?.[carta.passo - 1] : undefined;
    if (carta.presa && ultima) solto.set(...ultima, carta.mao.x, carta.mao.y);
    else solto.set(0, 0, 0, 0);
    const pisca = cena.reduzido ? 1 : 0.75 + 0.45 * Math.sin(performance.now() / 260);
    // o morcego termina na estrela em que começou
    const daVez = carta.figura > 1 ? -1 : carta.figura ? LEAO.length + (carta.passo % (FIGURAS[1].length - 1)) : carta.passo;
    estante.uAstros.value.forEach((v, i, todos) => {
      const [fig, n] = i < LEAO.length ? [0, i] : [1, i - LEAO.length];
      const passou = carta.figura > fig || (carta.figura === fig && n < carta.passo);
      const alvo = i === daVez ? 0.5 + pisca : passou ? 0.55 : carta.figura === fig ? 0.2 : 0.1;
      todos[i] = v + (alvo - v) * (cena.reduzido ? 1 : 1 - Math.exp(-dt * 7));
    });

    // com o leão vem o dia; com o morcego, a noite; no fim quem ilumina a sala é a cidade
    const some = 1 - suave(0, 0.3, carta.cidade);
    luz.uSolEm.value.copy(sol);
    luz.uSol.value = c.estrelas * 0.42 * f.z * (1 - f.w) * some;
    luz.uLua.value = c.lua + c.estrelas * 0.7 * f.w * some;
    luz.uBrilhoEm.value.copy(meio);
    luz.uBrilhoCor.value.set(1, 0.74, 0.4);
    luz.uBrilho.value = c.estrelas * (0.1 + 0.02 * (carta.passo + carta.figura * LEAO.length) * some + 0.85 * suave(0.15, 0.8, carta.cidade));

    const vista = cena.aquecendo || Math.abs(volta(cena.olhar - QUARTO)) < 1.5;
    if (pontos.current) pontos.current.visible = vista && (cena.aquecendo || carta.cidade > 0.001);

    // o alvo da mão e os nomes, em cima do que está pintado
    const emTela = (x: number, y: number, z: number) => {
      noMundo(x, y, z, p, paredes[1].arte).applyAxisAngle(EIXO, -QUARTO).project(camera);
      return [((p.x + 1) / 2) * size.width, ((1 - p.y) / 2) * size.height];
    };
    const longe = c.estrelas < 0.9 || Math.abs(volta(cena.olhar - c.vira)) > 0.7;
    if (carta.no) {
      const [x0, y0] = emTela(ALVO.x, ALVO.y, CARTA.z);
      const [x1] = emTela(ALVO.x + ALVO.lado, ALVO.y, CARTA.z);
      Object.assign(carta.tela, { x: x0, y: y0, lado: x1 - x0 });
      carta.no.style.transform = `translate(${x0.toFixed(1)}px,${y0.toFixed(1)}px) scale(${((x1 - x0) / 100).toFixed(4)})`;
      carta.no.style.visibility = longe || carta.figura > 1 ? 'hidden' : 'visible';
    }
    const prontos = !longe && carta.cidade > 0.93;
    PINOS.forEach((pino, i) => {
      const el = carta.nomes[i];
      if (!el) return;
      if (prontos || antes.solta) {
        const [x, y] = emTela(...naCarta(pino.x, pino.y), SOLTA);
        el.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`;
      }
      el.classList.toggle('is-on', prontos);
    });
    antes.solta = prontos ? 1 : Math.max(0, antes.solta - dt);
  });
  return geo && <points ref={pontos} geometry={geo} material={mat} rotation-y={-QUARTO} frustumCulled={false} renderOrder={5} />;
}
