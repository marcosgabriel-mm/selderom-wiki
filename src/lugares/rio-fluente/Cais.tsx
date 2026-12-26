import { useFrame, useLoader } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import { MathUtils, TextureLoader, Vector3 } from 'three';
import { cena, volta } from '../palco/estado';
import { luz } from '../palco/luz';
import { noMundo, QUARTO, type Sala } from '../palco/sala';
import { AGUA, cais, correr, PAREDE, recolher } from './cais';
import { sala } from './tinta';

const suave = (a: number, b: number, x: number) => MathUtils.smoothstep(x, a, b);
const EIXO = new Vector3(0, 1, 0);
/** o poste falha antes de firmar: [segundos, quanto acende] */
const FAISCAS = [[0.9, 0.5], [1.05, 0], [1.7, 0.9], [1.78, 0], [2.0, 0.6], [2.12, 0.1], [2.9, 1.5]];

/** A noite no Rio Fluente: o fogo, o poste da ponte, a água, e as velas que alguém deixa nela. */
export function Cais({ base, paredes }: { base: string; paredes: Sala[] }) {
  const texturas = useLoader(TextureLoader, [`${base}/rio.webp`, `${base}/rua.webp`]);
  useMemo(() => {
    texturas.forEach((t) => (t.anisotropy = 4));
    [sala.uRio.value, sala.uRua.value] = texturas;
  }, [texturas]);
  const p = useMemo(() => new Vector3(), []);
  const poste = useRef(0);
  useEffect(() => () => recolher(), []);

  useFrame(({ camera, size }, dt0) => {
    const dt = Math.min(dt0, 0.05);
    const c = cena.agora;
    const { reduzido } = cena;
    cais.olho = camera;

    luz.uLustre.value.fill(c.velas * 0.62);
    sala.uFoco.value = c.foco;
    sala.uPerto.value = suave(0.5, 1.4, c.passo) * (1 - Math.min(1, Math.abs(volta(cena.olhar - c.vira))));
    sala.uFogo.value = 0.35 + 0.5 * c.velas + 0.55 * c.lareira;

    // Mike mexe no poste enquanto alguém olha pela porta
    poste.current = c.poste > 0.8 ? poste.current + dt : c.poste < 0.2 ? 0 : poste.current;
    let aceso = c.poste > 0.2 ? 0 : 1;
    if (c.poste > 0.2) for (const [quando, quanto] of FAISCAS) if (poste.current > quando) aceso = quanto;
    if (reduzido) aceso = 1;
    sala.uPoste.value = aceso > 1 ? 1 + 0.5 * Math.exp(-(poste.current - 2.9) * 2) : aceso;

    if (c.luzes > 0.5) correr(dt, reduzido);
    cais.luzes.forEach((l, i) => sala.uLuz.value[i].set(l.x, l.y, l.forca * suave(0.4, 0.9, c.luzes)));

    if (!cais.no) return;
    const deFrente = c.luzes > 0.9 && Math.abs(volta(cena.olhar - c.vira)) < 0.5;
    const emTela = (x: number, y: number) => {
      noMundo(x, y, PAREDE, p, paredes[1].arte).applyAxisAngle(EIXO, -QUARTO).project(camera);
      return [((p.x + 1) / 2) * size.width, ((1 - p.y) / 2) * size.height];
    };
    const [x0, y0] = emTela(AGUA.x0, 470);
    const [x1, y1] = emTela(AGUA.x1, 632);
    const [a, b] = [Math.max(0, x0), Math.min(size.width, x1)];
    cais.no.style.transform = `translate(${a.toFixed(1)}px,${y0.toFixed(1)}px)`;
    cais.no.style.width = `${(b - a).toFixed(1)}px`;
    cais.no.style.height = `${(y1 - y0).toFixed(1)}px`;
    cais.no.style.visibility = deFrente && cais.postas < cais.luzes.length ? 'visible' : 'hidden';
  });
  return null;
}
