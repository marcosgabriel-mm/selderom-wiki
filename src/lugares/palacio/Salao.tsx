import { useFrame, useLoader } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import { MathUtils, TextureLoader, Vector3 } from 'three';
import { sound } from '../../lib/audio';
import { cena } from '../palco/estado';
import { luz } from '../palco/luz';
import { noMundo, QUARTO, type Sala } from '../palco/sala';
import { heroi } from './heroi';
import { salao } from './tinta';

const EIXO = new Vector3(0, 1, 0);
const OURO = new Vector3(1, 0.76, 0.42);
const VINHO = new Vector3(0.95, 0.26, 0.2);
const suave = (a: number, b: number, x: number) => MathUtils.smoothstep(x, a, b);
/** em que ponto da linha do tempo do céu vem a pancada */
const PANCADA = 0.62;

/** As horas do palácio: a tarde pela porta, o ouro do trono, o céu que muda de cor e a luz que corre pelos heróis. */
export function Salao({ base, paredes }: { base: string; paredes: Sala[] }) {
  salao.uFora.value = useLoader(TextureLoader, `${base}/fora.webp`);
  const { trono, arco, nicho, vitral } = useMemo(() => {
    const em = (lado: number, x: number, y: number, z: number) => noMundo(x, y, z, new Vector3(), paredes[lado].arte).applyAxisAngle(EIXO, -lado * QUARTO);
    return { trono: em(0, 768, 590, 4.4), arco: em(1, 940, 470, 4), nicho: em(3, 768, 590, 4.7), vitral: em(3, 768, 380, 4.9) };
  }, [paredes]);
  const ceu = useRef({ t: 0, clarao: 0, tremor: 0 }).current;

  useFrame(({ camera }, dt0) => {
    const dt = Math.min(dt0, 0.05);
    const c = cena.agora;
    const t = luz.uT.value;
    salao.uTarde.value = c.tarde;
    salao.uTrono.value = c.trono;

    // o céu da sessão 21: a tinta avança sozinha, vem o clarão, e a fumaça fica
    const antes = ceu.t;
    if (c.ceu > 0.6) ceu.t = cena.reduzido ? 1 : Math.min(1, ceu.t + dt / 9);
    else if (c.ceu < 0.2) ceu.t = ceu.clarao = 0;
    if (antes < PANCADA && ceu.t >= PANCADA && !cena.reduzido) {
      ceu.clarao = ceu.tremor = 1;
      sound.pancada();
    }
    ceu.clarao *= Math.exp(-dt * 1.5);
    ceu.tremor *= Math.exp(-dt * 2.4);
    const fica = suave(0.1, 0.6, c.ceu);
    salao.uVeu.value = suave(0.06, PANCADA, ceu.t) * fica;
    salao.uClarao.value = ceu.clarao * fica;
    salao.uFumo.value = suave(PANCADA, 1, ceu.t) * fica;
    if (ceu.tremor > 0.01 && fica > 0) camera.position.y += Math.sin(t * 64) * 0.005 * ceu.tremor;
    luz.uDia.value = c.dia * (1 - 0.52 * salao.uVeu.value);

    // a estátua chega, a luz corre pelos pedestais e o sol do vitral nasce em cima dela
    const l = heroi.luz * suave(0.4, 0.8, c.herois);
    salao.uOuro.value = suave(0, 0.62, l);
    salao.uAlvorada.value = suave(0.42, 1, l);
    luz.uSolEm.value.copy(vitral);
    luz.uSol.value = 0.34 * suave(0.5, 1, l);

    // uma luz só sai das coisas: a de quem está em cena
    if (c.trono > 0.01) {
      luz.uBrilhoEm.value.copy(trono);
      luz.uBrilhoCor.value.copy(OURO);
      luz.uBrilho.value = c.trono * (0.62 + 0.04 * Math.sin(t * 1.3));
    } else if (fica > 0.01) {
      luz.uBrilhoEm.value.copy(arco);
      luz.uBrilhoCor.value.copy(VINHO);
      luz.uBrilho.value = 0.55 * salao.uVeu.value + 2.4 * salao.uClarao.value;
    } else {
      luz.uBrilhoEm.value.copy(nicho);
      luz.uBrilhoCor.value.copy(OURO);
      luz.uBrilho.value = c.herois * (0.16 + 0.3 * suave(0.3, 1, l));
    }
  });
  return null;
}
