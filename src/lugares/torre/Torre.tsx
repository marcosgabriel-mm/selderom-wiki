import { useFrame, useLoader } from '@react-three/fiber';
import { useEffect, useMemo } from 'react';
import { MathUtils, TextureLoader, Vector3 } from 'three';
import { cena, volta } from '../palco/estado';
import { luz } from '../palco/luz';
import { ARTE, noMundo, type Sala } from '../palco/sala';
import { acordar, fechar, porta, PORTA } from './arco';
import { MEIO, PLANO, sala } from './tinta';

const suave = (a: number, b: number, x: number) => MathUtils.smoothstep(x, a, b);
/** até onde a câmera vai quando a porta cede: a soleira */
const SOLEIRA = 5.75;
/** quanto dura o escuro antes de o olho abrir, em segundos */
const ESCURO = 3.2;

/** A madrugada na torre: a lua na janela, o salão no fim do corredor, os violinos que respondem ao Kael e a porta que é um deles. */
export function Torre({ base, paredes }: { base: string; paredes: Sala[] }) {
  const texturas = useLoader(TextureLoader, ['fora', 'folha', 'camara', 'pedra', 'pedestal'].map((n) => `${base}/${n}.webp`));
  useMemo(() => {
    texturas.forEach((t) => (t.anisotropy = 4));
    [sala.uFora.value, sala.uFolha.value, sala.uCamara.value, sala.uPedra.value, sala.uPedestal.value] = texturas;
  }, [texturas]);
  const { p, pedra } = useMemo(() => ({ p: new Vector3(), pedra: new Vector3(0, (7 / ARTE.f) * PLANO, -(PLANO + MEIO)) }), []);
  useEffect(() => () => fechar(), []);

  useFrame(({ camera, size }, dt0) => {
    const dt = Math.min(dt0, 0.05);
    const c = cena.agora;
    const t = luz.uT.value;
    const { reduzido } = cena;
    const emPe = size.width < size.height * 0.9;

    luz.uLustre.value.fill(c.velas * 0.62);
    sala.uAzul.value = 0.22 + 0.7 * c.lua;
    sala.uSalao.value = c.salao;
    sala.uFoco.value = Math.max(c.partitura, c.violinos * 0.8);
    // Kael toca quatro notas, e os cinco da vitrine tremem junto. Depois, nada
    const compasso = (t * 1.1) % 8;
    sala.uVitrine.value = reduzido ? 0 : c.violinos * (compasso < 4 ? Math.pow(1 - (compasso % 1), 1.6) : 0);

    // as cordas soltam, as folhas abrem, e só então se chega à soleira
    const { fase } = porta;
    const abrindo = fase !== 'toca';
    porta.cordas = reduzido ? (abrindo ? 0 : 1) : MathUtils.clamp(porta.cordas + (abrindo ? -dt / 1.7 : dt * 4), 0, 1);
    porta.abre = reduzido ? (abrindo ? 1 : 0) : MathUtils.clamp(porta.abre + (abrindo ? (porta.cordas < 0.45 ? dt / 3.6 : 0) : -dt * 4), 0, 1);
    porta.chega = reduzido ? (fase === 'aberta' ? 1 : 0) : fase === 'aberta' ? Math.min(1, porta.chega + (porta.abre > 0.25 ? dt / 4.2 : 0)) : fase === 'breu' && porta.breu < 1 ? porta.chega : 0;
    porta.treme.forEach((v, i) => (porta.treme[i] = reduzido ? 0 : v * Math.exp(-dt * 2.6)));
    if (fase === 'breu') {
      porta.breu += dt;
      if (porta.breu > ESCURO) acordar();
    }
    const caido = (fase === 'breu' && porta.breu > 1) || fase === 'acorda' ? 1 : 0;

    const vale = suave(0.5, 1, c.partitura);
    const passo = Math.max(0.1, c.passo - (emPe ? c.recua : 0));
    cena.recuo = vale * suave(0, 1, porta.chega) * (1 - SOLEIRA / passo);
    cena.desce = vale * caido * 0.265;
    if (caido) camera.rotation.z = -0.13 * vale;

    sala.uTreme.value = porta.treme;
    sala.uCordas.value = porta.cordas;
    sala.uAbre.value = suave(0, 1, porta.abre);
    sala.uTem.value = abrindo && !caido ? 1 : 0;
    sala.uPauta.value = suave(0.6, 1, c.partitura) * suave(0.7, 1, porta.cordas) * (fase === 'toca' ? 1 : suave(0.8, 1, porta.cordas));
    sala.uNota.value.set(porta.nota, Math.min(1, porta.passada));

    // a luz da pedra sai pela porta e chega ao chão da sala
    luz.uBrilhoEm.value.set(0, 0, -(PLANO - 0.25));
    luz.uBrilhoCor.value.set(0.34, 0.5, 1);
    luz.uBrilho.value = c.partitura * sala.uAbre.value * sala.uTem.value * 0.55;
    // quem veio junto só está ali até a luz apagar
    c.plateia = c.partitura * (1 - caido) * (1 - suave(0.35, 0.7, porta.chega));

    const deFrente = c.partitura > 0.9 && Math.abs(volta(cena.olhar - c.vira)) < 0.6;
    const emTela = (v: Vector3) => {
      v.project(camera);
      return [((v.x + 1) / 2) * size.width, ((1 - v.y) / 2) * size.height];
    };
    if (porta.no) {
      const [x0, y0] = emTela(noMundo(PORTA.x0, PORTA.y0, PLANO, p, paredes[0].arte));
      const [x1, y1] = emTela(noMundo(PORTA.x1, PORTA.y1, PLANO, p, paredes[0].arte));
      porta.no.style.transform = `translate(${x0.toFixed(1)}px,${y0.toFixed(1)}px)`;
      porta.no.style.width = `${(x1 - x0).toFixed(1)}px`;
      porta.no.style.height = `${(y1 - y0).toFixed(1)}px`;
      porta.no.style.visibility = deFrente && fase === 'toca' ? 'visible' : 'hidden';
    }
    if (porta.pedra) {
      const [x, y] = emTela(p.copy(pedra));
      const lado = Math.max(64, size.height * 0.13);
      porta.pedra.style.width = porta.pedra.style.height = `${lado.toFixed(0)}px`;
      porta.pedra.style.transform = `translate(${(x - lado / 2).toFixed(1)}px,${(y - lado / 2).toFixed(1)}px)`;
      porta.pedra.style.visibility = deFrente && fase === 'aberta' && porta.abre > 0.9 ? 'visible' : 'hidden';
    }
  });
  return null;
}
