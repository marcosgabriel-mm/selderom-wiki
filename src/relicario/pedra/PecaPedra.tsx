import { useCallback, useEffect, useRef, useState } from 'react';
import { detectTier } from '../../landing/store';
import { sound } from '../../lib/audio';
import { usaDados } from '../comum/modelo';
import { Palco, type Fase } from '../comum/Palco';
import type { Objeto } from '../dados';
import { DURACAO, pedra, reinicia, SEGURA } from './estado';
import { Pedra } from './Pedra';

/** A pedra negra: a mão encosta e espera. Ela responde devagar, até se partir. */
export default function PecaPedra({ o }: { o: Objeto }) {
  const palco = useRef<HTMLDivElement>(null);
  const [leve] = useState(() => detectTier() === 'low');
  const { dados, falhou } = usaDados(o.id);
  const [pronto, setPronto] = useState(false);
  const [fase, setFase] = useState<Fase>('longe');
  const [completo, setCompleto] = useState(false);
  const [segura, setSegura] = useState(false);
  const espera = useRef(0);
  const barra = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    reinicia();
    pedra.acesa = 0;
    pedra.giro = 0;
    pedra.parado = matchMedia('(prefers-reduced-motion: reduce)').matches;
    return () => {
      clearTimeout(espera.current);
      sound.pedraCala();
    };
  }, []);

  const muda = useCallback((f: Fase) => {
    pedra.fase = f;
    pedra.zoom = 0;
    setFase(f);
  }, []);

  const encosta = useCallback((sim: boolean) => {
    if (pedra.segura === sim || (sim && pedra.fase !== 'perto')) return;
    pedra.segura = sim;
    setSegura(sim);
    if (sim) sound.pedraResponde(pedra.forca, SEGURA);
    else if (pedra.fase === 'perto') sound.pedraCala();
  }, []);

  // enquanto a mão fica, ela responde; tirou, ela esquece
  useEffect(() => {
    let id = 0;
    let ant = performance.now();
    const passo = (agora: number) => {
      const dt = Math.min(0.05, (agora - ant) / 1000);
      ant = agora;
      if (pedra.fase === 'perto') {
        pedra.forca = Math.min(1, Math.max(0, pedra.forca + dt * (pedra.segura ? 1 / SEGURA : -0.7)));
        if (barra.current) barra.current.style.transform = `scaleX(${pedra.forca.toFixed(3)})`;
        if (pedra.forca >= 1) {
          pedra.segura = false;
          pedra.t = 0;
          pedra.fechando = false;
          setSegura(false);
          muda('aberto');
          sound.pedraParte();
          espera.current = window.setTimeout(() => setCompleto(true), pedra.parado ? 0 : DURACAO * 1000 - 700);
        }
      }
      id = requestAnimationFrame(passo);
    };
    id = requestAnimationFrame(passo);
    return () => cancelAnimationFrame(id);
  }, [muda]);

  const fecha = useCallback(() => {
    pedra.fechando = true;
    pedra.zoom = 0;
    setCompleto(false);
    sound.pedraJunta();
    clearTimeout(espera.current);
    espera.current = window.setTimeout(
      () => {
        reinicia();
        setFase('longe');
      },
      pedra.parado ? 60 : (DURACAO / 1.9) * 1000 + 80,
    );
  }, []);

  // ---------- a mão ----------
  useEffect(() => {
    const el = palco.current!;
    const dedos = new Map<number, { x: number; y: number }>();
    let ini = { x: 0, y: 0, t: 0 };
    let ant = { x: 0, y: 0, t: 0 };
    let pinca = 0;
    const naPedra = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      const empe = r.width / r.height < 0.85;
      const x = e.clientX - r.left - r.width * (empe ? 0.5 : pedra.fase === 'perto' ? 0.5 : 0.65);
      const y = e.clientY - r.top - r.height * (empe ? 0.4 : 0.5);
      return Math.abs(x) / (r.height * 0.24) + Math.abs(y) / (r.height * 0.42) < 1;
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
        pedra.arrasta = false;
        encosta(false);
        return;
      }
      if (pedra.fase === 'perto') {
        if (naPedra(e)) encosta(true);
      } else pedra.arrasta = true;
      el.dataset.mao = 'fechada';
    };
    const mira = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      pedra.mouse.x = ((e.clientX - r.left) / r.width) * 2 - 1;
      pedra.mouse.y = 1 - ((e.clientY - r.top) / r.height) * 2;
    };
    const anda = (e: PointerEvent) => {
      mira(e);
      if (!dedos.has(e.pointerId)) {
        el.dataset.mao = pedra.fase === 'aberto' ? 'aberta' : naPedra(e) ? 'aponta' : pedra.fase === 'perto' ? 'volta' : 'aberta';
        return;
      }
      dedos.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (dedos.size === 2) {
        const [a, b] = [...dedos.values()];
        const d = Math.hypot(a.x - b.x, a.y - b.y);
        pedra.zoom = Math.min(1, Math.max(0, pedra.zoom + (d - pinca) / 260));
        pinca = d;
        return;
      }
      if (pedra.arrasta) {
        const dt = Math.max(0.008, (e.timeStamp - ant.t) / 1000);
        const k = innerWidth / innerHeight < 0.85 ? 3 / innerWidth : 4.2 / innerHeight;
        pedra.vx = ((e.clientX - ant.x) * k) / dt;
        pedra.vy = ((e.clientY - ant.y) * k * 0.5) / dt;
      }
      ant = { x: e.clientX, y: e.clientY, t: e.timeStamp };
    };
    const solta = (e: PointerEvent) => {
      if (!dedos.delete(e.pointerId)) return;
      const clique = Math.hypot(e.clientX - ini.x, e.clientY - ini.y) < 6 && e.timeStamp - ini.t < 400;
      if (e.timeStamp - ant.t > 90) pedra.vx = pedra.vy = 0;
      if (clique && e.type === 'pointerup') {
        if (pedra.fase === 'longe' && naPedra(e)) muda('perto');
        else if (pedra.fase === 'perto' && !naPedra(e)) muda('longe');
      }
      encosta(false);
      pedra.arrasta = false;
      el.dataset.mao = 'aberta';
    };
    const roda = (e: WheelEvent) => {
      e.preventDefault();
      if (pedra.fase === 'longe' && pedra.zoom >= 0.98 && e.deltaY < 0) muda('perto');
      else if (pedra.fase === 'perto') {
        if (e.deltaY > 0) {
          muda('longe');
          pedra.zoom = 0.6;
        }
      } else pedra.zoom = Math.min(1, Math.max(0, pedra.zoom - e.deltaY * 0.0012));
    };
    const tecla = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && pedra.fase === 'perto') muda('longe');
      if ((e.target as HTMLElement).closest?.('button, a, input') || pedra.fase === 'perto') return;
      const [x, y] = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key] ?? [0, 0];
      if (!x && !y) return;
      e.preventDefault();
      pedra.vx = x * 1.4;
      pedra.vy = y;
    };
    const larga = () => encosta(false);
    el.addEventListener('pointerdown', desce);
    el.addEventListener('pointermove', anda);
    el.addEventListener('pointerup', solta);
    el.addEventListener('pointercancel', solta);
    el.addEventListener('wheel', roda, { passive: false });
    addEventListener('keydown', tecla);
    addEventListener('blur', larga);
    return () => {
      el.removeEventListener('pointerdown', desce);
      el.removeEventListener('pointermove', anda);
      el.removeEventListener('pointerup', solta);
      el.removeEventListener('pointercancel', solta);
      el.removeEventListener('wheel', roda);
      removeEventListener('keydown', tecla);
      removeEventListener('blur', larga);
    };
  }, [encosta, muda]);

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
      aviso={fase !== 'perto' ? '' : segura ? 'Ela está respondendo. Continue.' : 'Esperando a mão.'}
      controles={
        <button
          type="button"
          className="rl-segura"
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            encosta(true);
          }}
          onPointerUp={() => encosta(false)}
          onPointerCancel={() => encosta(false)}
          onContextMenu={(e) => e.preventDefault()}
          onKeyDown={(e) => {
            if (e.key !== ' ' && e.key !== 'Enter') return;
            e.preventDefault();
            encosta(true);
          }}
          onKeyUp={() => encosta(false)}
          onBlur={() => encosta(false)}
        >
          <span ref={barra} aria-hidden />
          <b>Segurar</b>
        </button>
      }
    >
      {dados && <Pedra leve={leve} dados={dados} onPronto={() => setPronto(true)} />}
    </Palco>
  );
}
