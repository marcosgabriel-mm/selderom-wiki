import { useFrame, useLoader } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import { MathUtils, TextureLoader, Vector3 } from 'three';
import { sound } from '../../lib/audio';
import { rua, SOME } from './Ar';
import { cena, volta } from '../palco/estado';
import { luz } from '../palco/luz';
import { ARTE, noMundo, QUARTO, type Sala } from '../palco/sala';
import { CORES, DE_SAPO, lavar, pocao } from './pocao';
import { BALAO, BULBOS, loja } from './tinta';

const EIXO = new Vector3(0, 1, 0);
const suave = (a: number, b: number, x: number) => MathUtils.smoothstep(x, a, b);
/** quanto leva cada cor, do bulbo ao balão, em segundos */
const CORRIDA = 3.4;
/** as moedas que Melissa vai pondo na conta: em que pilha cai cada uma */
const CONTA = [0, 2, 0, 1, 2, 0, 2, 1, 0, 2, 0, 1, 2, 0];

/** As horas da loja: a conta no balcão, a noite que chega na rua, as três cores no vidro e o que acontece com quem bebe. */
export function Loja({ base, paredes }: { base: string; paredes: Sala[] }) {
  loja.uCeuTodo.value = useLoader(TextureLoader, `${base}/ceu.webp`);
  const { alvos, balao, boca } = useMemo(() => {
    const em = (lado: number, x: number, y: number, perto = 1) => {
      const s = paredes[lado];
      return noMundo(x, y, s.fundoEm(x, y) * perto, new Vector3(), s.arte).applyAxisAngle(EIXO, -lado * QUARTO);
    };
    return { alvos: [...BULBOS.map(([x, y]) => em(1, x, y)), em(1, BALAO.x, BALAO.y)], balao: em(1, BALAO.x, BALAO.y, 0.9), boca: em(0, 1068, 548, 0.92) };
  }, [paredes]);
  const p = useMemo(() => new Vector3(), []);
  const cor = useMemo(() => new Vector3(), []);
  const aux = useRef({ conta: 0, moeda: 0, correndo: -1, coaxou: false }).current;

  useFrame(({ camera, size }, dt0) => {
    const dt = Math.min(dt0, 0.05);
    const c = cena.agora;
    const t = luz.uT.value;
    loja.uFrascos.value = 0.16 + 0.5 * (1 - c.dia) * Math.min(1, c.velas * 1.4) * (1 - 0.55 * pocao.sapo);
    loja.uAgita.value = 0.25 + 0.75 * c.perfumes;

    // a conta: uma moeda de cada vez, e a balança vai pendendo
    if (c.perfumes > 0.7) aux.conta = cena.reduzido ? CONTA.length : Math.min(CONTA.length, aux.conta + dt / 0.85);
    else if (c.perfumes < 0.1) aux.conta = aux.moeda = 0;
    const cairam = Math.floor(aux.conta);
    if (cairam > aux.moeda && !cena.reduzido) sound.moedas(1);
    aux.moeda = cairam;
    const pilhas = [0, 0, 0];
    for (let i = 0; i < cairam; i++) pilhas[CONTA[i]]++;
    loja.uMoedas.value.fromArray(pilhas);
    const peso = cairam / CONTA.length;
    loja.uPende.value += (0.13 * peso + (cena.reduzido ? 0 : 0.012 * Math.sin(t * 1.9) * (1 - peso * 0.6)) - loja.uPende.value) * (1 - Math.exp(-dt * 4));

    // a rua: a tarde acaba, Elise some, e a casa do norte apaga as janelas uma hora depois
    const antes = rua.t;
    if (c.norte > 0.6) rua.t = cena.reduzido ? SOME - 0.02 : Math.min(1, rua.t + dt / 15);
    else if (c.norte < 0.1) rua.t = 0;
    if (antes < SOME && rua.t >= SOME) sound.brasas();
    // na cena do sapo já é noite faz tempo
    loja.uNoite.value = Math.max(suave(0.06, 0.5, rua.t) * suave(0.1, 0.6, c.norte), suave(0.3, 0.8, c.sapo));
    loja.uCasa.value = Math.max(suave(0.7, 0.8, rua.t), suave(0.3, 0.8, c.sapo));

    // as cores correm uma de cada vez
    const { corre, ordem } = pocao;
    const vez = ordem.find((i) => corre[i] < 1) ?? -1;
    if (vez >= 0) {
      if (vez !== aux.correndo) sound.derrama(ordem.indexOf(vez));
      corre[vez] = cena.reduzido ? 1 : Math.min(1, corre[vez] + dt / CORRIDA);
      if (ordem.length === 3 && corre.every((k) => k === 1)) {
        pocao.pronta = true;
        sound.figura();
        pocao.avisar?.();
      }
    }
    aux.correndo = vez;
    if (pocao.bebeu) pocao.gole = Math.min(1, pocao.gole + (cena.reduzido ? 1 : dt / 1.5));
    let cheio = 0;
    cor.set(0, 0, 0);
    corre.forEach((k, i) => {
      loja.uBulbo.value.setComponent(i, 1 - suave(0, 0.5, k));
      loja.uCabeca.value.setComponent(i, suave(0.03, 0.55, k));
      loja.uCauda.value.setComponent(i, suave(0.45, 0.78, k));
      const chegou = suave(0.62, 1, k);
      cheio += chegou / 3;
      cor.addScaledVector(p.fromArray(CORES[i].cor), chegou);
    });
    const caindo = vez >= 0 ? corre[vez] : 0;
    loja.uJorro.value = suave(0.56, 0.62, caindo) * (1 - suave(0.94, 1, caindo));
    if (vez >= 0) loja.uJorroCor.value.fromArray(CORES[vez].cor);
    if (cheio > 0) cor.divideScalar(cheio * 3);
    // duas cores ainda são uma mistura qualquer; a terceira faz a poção
    loja.uBalaoCor.value.copy(cor).lerp(p.fromArray(DE_SAPO), suave(0.68, 1, cheio));
    loja.uBalao.value = cheio * (1 - suave(0.1, 0.9, pocao.gole));

    // quem bebeu encolhe; quem pagou cresce de volta
    if (pocao.gole === 1 && !pocao.volta) pocao.sapo = Math.min(1, pocao.sapo + (cena.reduzido ? 1 : dt / 1.3));
    if (pocao.volta) {
      pocao.sapo = Math.max(0, pocao.sapo - (cena.reduzido ? 1 : dt / 1.3));
      if (pocao.sapo === 0) lavar();
    }
    if (pocao.sapo > 0.5 !== aux.coaxou) {
      aux.coaxou = pocao.sapo > 0.5;
      if (aux.coaxou) sound.coaxo();
      pocao.avisar?.();
    }
    // a sala balança entre o gole e o chão
    const tonto = cena.reduzido ? 0 : Math.max(suave(0.5, 1, pocao.gole) * (1 - pocao.sapo), Math.sin(pocao.sapo * Math.PI) * 0.7);
    if (tonto > 0.001) camera.rotation.z = Math.sin(t * 3.1) * 0.075 * tonto;

    // uma luz só sai das coisas: o caldeirão, ou a poção
    if (c.nariz > 0.01) {
      luz.uBrilhoEm.value.copy(boca);
      luz.uBrilhoCor.value.set(0.72, 0.4, 0.62);
      luz.uBrilho.value = c.nariz * (0.42 + 0.05 * Math.sin(t * 1.7));
    } else {
      luz.uBrilhoEm.value.copy(balao);
      luz.uBrilhoCor.value.copy(loja.uBalaoCor.value).multiplyScalar(1.25);
      luz.uBrilho.value = c.sapo * loja.uBalao.value * (0.24 + 0.16 * suave(0.7, 1, cheio) + 0.03 * Math.sin(t * 2.3));
    }

    // os alvos da mão, em cima do vidro
    const vale = c.sapo > 0.9 && !pocao.bebeu && Math.abs(volta(cena.olhar - c.vira)) < 0.6;
    alvos.forEach((onde, i) => {
      const no = pocao.alvos[i];
      if (!no) return;
      p.copy(onde).project(camera);
      const lado = Math.max(46, (56 * size.height) / ARTE.f / 0.62);
      no.style.width = no.style.height = `${lado.toFixed(0)}px`;
      no.style.transform = `translate(${(((p.x + 1) / 2) * size.width - lado / 2).toFixed(1)}px,${(((1 - p.y) / 2) * size.height - lado / 2).toFixed(1)}px)`;
      no.style.visibility = vale && (i < 3 ? !ordem.includes(i) : pocao.pronta) ? 'visible' : 'hidden';
    });
  });
  return null;
}
