import { useCallback, useEffect, useRef, useState } from 'react';
import { detectTier } from '../../landing/store';
import { sound } from '../../lib/audio';
import { usaDados } from '../comum/modelo';
import { Palco, type Fase } from '../comum/Palco';
import type { Objeto } from '../dados';
import { CURSO, reinicia, sinete } from './estado';
import { FOTO, Sinete, type DadosDoSinete } from './Sinete';

/** O sinete da rainha: a cera cai na carta, a mão baixa o anel e o selo se forma. */
export default function PecaSinete({ o }: { o: Objeto }) {
  const palco = useRef<HTMLDivElement>(null);
  const [leve] = useState(() => detectTier() === 'low');
  const { dados, falhou } = usaDados<DadosDoSinete>(o.id);
  const [pronto, setPronto] = useState(false);
  const [fase, setFase] = useState<Fase>('longe');
  const [completo, setCompleto] = useState(false);
  const espera = useRef(0);

  useEffect(() => {
    reinicia();
    sinete.acesa = 0;
    sinete.parado = matchMedia('(prefers-reduced-motion: reduce)').matches;
    return () => clearTimeout(espera.current);
  }, []);

  const muda = useCallback((f: Fase) => {
    sinete.fase = f;
    sinete.zoom = 0;
    sinete.naMao = sinete.sozinho = false;
    if (f === 'perto') sound.ceraCai();
    setFase(f);
  }, []);

  const selou = useCallback(() => {
    if (sinete.fase !== 'perto') return;
    sinete.marca = 1;
    sinete.naMao = sinete.sozinho = false;
    sinete.quer = 0;
    sinete.fase = 'aberto';
    setFase('aberto');
    sound.selo();
    clearTimeout(espera.current);
    espera.current = window.setTimeout(() => setCompleto(true), sinete.parado ? 0 : 2300);
  }, []);

  const fecha = useCallback(() => {
    setCompleto(false);
    sinete.pose.copy(FOTO);
    muda('longe');
  }, [muda]);

  // ---------- a mão ----------
  useEffect(() => {
    const el = palco.current!;
    const dedos = new Map<number, { x: number; y: number }>();
    let ini = { x: 0, y: 0, t: 0 };
    let ant = { x: 0, y: 0, t: 0 };
    let pinca = 0;
    const noAnel = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      const empe = r.width / r.height < 0.85;
      return Math.hypot(e.clientX - r.left - r.width * (empe ? 0.5 : 0.65), e.clientY - r.top - r.height * (empe ? 0.36 : 0.46)) < r.height * (empe ? 0.2 : 0.32);
    };
    const mira = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      sinete.mouse.x = ((e.clientX - r.left) / r.width) * 2 - 1;
      sinete.mouse.y = 1 - ((e.clientY - r.top) / r.height) * 2;
    };
    const desce = (e: PointerEvent) => {
      if ((e.target as HTMLElement).closest('a, button')) return;
      el.setPointerCapture(e.pointerId);
      dedos.set(e.pointerId, { x: e.clientX, y: e.clientY });
      ini = ant = { x: e.clientX, y: e.clientY, t: e.timeStamp };
      mira(e);
      if (dedos.size === 2) {
        const [a, b] = [...dedos.values()];
        pinca = Math.hypot(a.x - b.x, a.y - b.y);
        sinete.arrasta = sinete.naMao = false;
        return;
      }
      if (sinete.fase === 'perto') {
        sinete.naMao = true;
        sinete.sozinho = false;
      } else if (sinete.fase === 'longe') sinete.arrasta = true;
      el.dataset.mao = 'fechada';
    };
    const anda = (e: PointerEvent) => {
      mira(e);
      if (!dedos.has(e.pointerId)) {
        el.dataset.mao = sinete.fase === 'longe' && noAnel(e) ? 'aponta' : 'aberta';
        return;
      }
      dedos.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (dedos.size === 2) {
        const [a, b] = [...dedos.values()];
        const d = Math.hypot(a.x - b.x, a.y - b.y);
        sinete.zoom = Math.min(1, Math.max(0, sinete.zoom + (d - pinca) / 260));
        pinca = d;
        return;
      }
      if (sinete.naMao) {
        const antes = sinete.quer;
        sinete.quer = Math.min(1, Math.max(0, (e.clientY - ini.y) / (el.clientHeight * CURSO)));
        if (antes < 0.74 && sinete.quer >= 0.74 && sinete.poca > 0.98) sound.ceraCede();
      } else if (sinete.arrasta) {
        const dt = Math.max(0.008, (e.timeStamp - ant.t) / 1000);
        const k = innerWidth / innerHeight < 0.85 ? 2.8 / innerWidth : 4 / innerHeight;
        sinete.vx = ((e.clientX - ant.x) * k) / dt;
        sinete.vy = ((e.clientY - ant.y) * k) / dt;
      }
      ant = { x: e.clientX, y: e.clientY, t: e.timeStamp };
    };
    const solta = (e: PointerEvent) => {
      if (!dedos.delete(e.pointerId)) return;
      const clique = Math.hypot(e.clientX - ini.x, e.clientY - ini.y) < 6 && e.timeStamp - ini.t < 400;
      if (e.timeStamp - ant.t > 90) sinete.vx = sinete.vy = 0;
      if (clique && e.type === 'pointerup' && sinete.fase === 'longe' && noAnel(e)) muda('perto');
      sinete.naMao = sinete.arrasta = false;
      el.dataset.mao = 'aberta';
    };
    const roda = (e: WheelEvent) => {
      e.preventDefault();
      if (sinete.fase === 'perto') {
        if (e.deltaY > 0) muda('longe');
      } else if (sinete.fase === 'longe' && sinete.zoom >= 0.98 && e.deltaY < 0) muda('perto');
      else sinete.zoom = Math.min(1, Math.max(0, sinete.zoom - e.deltaY * 0.0012));
    };
    const tecla = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && sinete.fase === 'perto') muda('longe');
      if ((e.target as HTMLElement).closest?.('button, a, input') || sinete.fase !== 'longe') return;
      const [x, y] = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key] ?? [0, 0];
      if (!x && !y) return;
      e.preventDefault();
      sinete.vx = x * 1.6;
      sinete.vy = y * 1.6;
    };
    el.addEventListener('pointerdown', desce);
    el.addEventListener('pointermove', anda);
    el.addEventListener('pointerup', solta);
    el.addEventListener('pointercancel', solta);
    el.addEventListener('wheel', roda, { passive: false });
    addEventListener('keydown', tecla);
    return () => {
      el.removeEventListener('pointerdown', desce);
      el.removeEventListener('pointermove', anda);
      el.removeEventListener('pointerup', solta);
      el.removeEventListener('pointercancel', solta);
      el.removeEventListener('wheel', roda);
      removeEventListener('keydown', tecla);
    };
  }, [muda]);

  return (
    <Palco
      o={o}
      palco={palco}
      leve={leve}
      fase={fase}
      pronto={pronto}
      falhou={falhou}
      completo={completo}
      onPerto={() => muda('perto')}
      onLonge={() => muda('longe')}
      onFecha={fecha}
      aviso={fase === 'perto' ? 'A cera está na carta.' : fase === 'aberto' ? 'O selo está feito.' : ''}
      controles={
        <button type="button" className="rl-aperta" onClick={() => (sinete.sozinho = true)}>
          Apertar
        </button>
      }
    >
      {dados && <Sinete leve={leve} dados={dados} onPronto={() => setPronto(true)} onSelou={selou} />}
    </Palco>
  );
}
