import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo } from 'react';
import { MathUtils, Vector3 } from 'three';
import { useSpoiler } from '../../lib/spoiler';
import { naParede } from '../palco/Brilhos';
import { cena, volta } from '../palco/estado';
import { luz } from '../palco/luz';
import { QUARTO, type Sala } from '../palco/sala';
import { leme, passar, RODA, RUNAS } from './leme';
import { navio } from './tinta';

const FRIO = new Vector3(0.5, 0.82, 1);
const AMBAR = new Vector3(1, 0.68, 0.3);
/** a sessão em que o doutor entra na maca: com o corte antes dela, o tubo do fim está vazio */
const SESSAO_DA_MACA = 22;
const suave = (a: number, b: number, x: number) => MathUtils.smoothstep(x, a, b);

/** O navio andando: a roda pesada, as runas, o tubo que respira, as nuvens do lado de fora e a subida. */
export function Maquina({ paredes }: { paredes: Sala[] }) {
  const [tubo, roda, beira, p] = useMemo(
    () => [naParede(paredes, [1, 768, 640], 0.84, new Vector3()), naParede(paredes, [3, RODA.x, RODA.y], 0.9, new Vector3()), naParede(paredes, [3, RODA.x + RODA.r, RODA.y], 0.98, new Vector3()), new Vector3()],
    [paredes],
  );
  useEffect(() => () => void (leme.sobe = 0), []);

  useFrame(({ camera, size }, dt0) => {
    const dt = Math.min(dt0, 0.05);
    const c = cena.agora;
    const t = luz.uT.value;

    // depois da última runa a roda segue sozinha
    if (leme.subiu) leme.alvo += dt * 0.7 * c.leme;
    else if (!leme.presa) {
      leme.alvo += leme.embalo * dt;
      leme.embalo *= Math.exp(-dt * 2.2);
    }
    leme.giro += (leme.alvo - leme.giro) * (cena.reduzido ? 1 : 1 - Math.exp(-dt * 8));
    if (!leme.subiu) passar();
    leme.sobe = MathUtils.clamp(leme.sobe + (leme.subiu ? (cena.reduzido ? 1 : dt / 11) : cena.reduzido ? -1 : -dt / 1.6), 0, 1);
    const sobe = leme.sobe * c.leme;

    navio.uGiro.value = leme.giro;
    for (let i = 0; i < RUNAS; i++) {
      const r = navio.uRunas.value;
      r[i] += ((leme.acesa[i] ? c.leme : 0) - r[i]) * (1 - Math.exp(-dt * 6));
    }
    navio.uRunasBase.value = c.runas;
    navio.uTeto.value = Math.max(c.teto, (leme.quantas / RUNAS) * c.leme * 0.35 + suave(0, 0.12, sobe) * 0.65);
    luz.uLustre.value.fill(navio.uTeto.value * 0.55);

    // o ronco da subida: o céu inclina, porque quem inclina é o navio
    const vento = cena.reduzido ? 0 : 0.012 + c.vento * 0.16 + suave(0.1, 0.4, sobe) * 0.12;
    navio.uVento.value += dt * vento;
    navio.uTomba.value = cena.reduzido ? 0 : Math.sin(t * 0.42) * (0.008 + 0.03 * c.vento) + Math.sin(t * 0.9) * 0.05 * suave(0.1, 0.3, sobe) * suave(1, 0.75, sobe);
    navio.uEscuro.value = c.escuro;
    navio.uSobe.value = suave(0.18, 0.95, sobe);
    luz.uLua.value = c.lua + 0.35 * suave(0.7, 1, sobe);

    const corte = useSpoiler.getState().cutoff;
    navio.uTubo.value = c.tubo * (0.92 + 0.08 * Math.sin(t * 1.15));
    navio.uCorpo.value = corte !== null && corte < SESSAO_DA_MACA ? 0 : c.corpo;
    // uma luz só para as duas coisas: a do tubo e a das runas nunca estão na mesma cena
    const frio = c.tubo > c.leme;
    luz.uBrilhoEm.value.copy(frio ? tubo : roda);
    luz.uBrilhoCor.value.copy(frio ? FRIO : AMBAR);
    luz.uBrilho.value = frio ? c.brilho * navio.uTubo.value * MathUtils.clamp((c.tubo - c.leme) * 3, 0, 1) : (0.1 + (leme.quantas / RUNAS) * 0.75) * MathUtils.clamp((c.leme - c.tubo) * 3, 0, 1) * (1 - 0.5 * suave(0.2, 0.5, sobe));

    // a sala vira para a janela e a câmera anda até ela
    const vai = suave(0.14, 0.5, sobe);
    cena.desvio = vai * (8 * QUARTO - c.vira);
    cena.recuo = -1.2 * suave(0.2, 0.85, sobe);

    if (leme.no) {
      const longe = c.leme < 0.9 || leme.subiu || Math.abs(volta(cena.olhar - c.vira)) > 0.7;
      p.copy(beira).project(camera);
      const bx = p.x;
      p.copy(roda).project(camera);
      const raio = longe ? 0 : Math.abs(((bx - p.x) / 2) * size.width) * 1.25;
      leme.no.style.transform = `translate(${(((p.x + 1) / 2) * size.width - 100).toFixed(1)}px,${(((1 - p.y) / 2) * size.height - 100).toFixed(1)}px) scale(${(raio / 100).toFixed(3)})`;
      leme.no.style.visibility = raio > 1 ? 'visible' : 'hidden';
    }
  });
  return null;
}
