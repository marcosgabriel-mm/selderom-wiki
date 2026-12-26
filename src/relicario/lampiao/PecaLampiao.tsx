import { useCallback, useEffect, useRef, useState } from 'react';
import { detectTier } from '../../landing/store';
import { sound } from '../../lib/audio';
import { usaDados } from '../comum/modelo';
import { Palco, type Fase } from '../comum/Palco';
import type { Objeto } from '../dados';
import { DURACAO, lampiao, reinicia, TRAVA } from './estado';
import { Lampiao, type DadosDoLampiao } from './Lampiao';

/** O lampião das almas: balança na corrente, a portinhola cede e elas saem. Uma fica. */
export default function PecaLampiao({ o }: { o: Objeto }) {
  const palco = useRef<HTMLDivElement>(null);
  const [leve] = useState(() => detectTier() === 'low');
  const { dados, falhou } = usaDados<DadosDoLampiao>(o.id);
  const [pronto, setPronto] = useState(false);
  const [fase, setFase] = useState<Fase>('longe');
  const [completo, setCompleto] = useState(false);
  const espera = useRef(0);

  useEffect(() => {
    reinicia();
    // chega já balançando, como quem acabou de ser pendurado
    Object.assign(lampiao, { acesa: 0, cheio: 1, porta: 0, giro: 0.5, ax: 0.1, az: 0.03, vax: 0, vaz: 0 });
    lampiao.parado = matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (lampiao.parado) Object.assign(lampiao, { ax: 0, az: 0, giro: 0.35 });
    return () => clearTimeout(espera.current);
  }, []);

  const muda = useCallback((f: Fase) => {
    lampiao.fase = f;
    lampiao.zoom = 0;
    lampiao.naMao = lampiao.arrasta = false;
    lampiao.quer = 0;
    setFase(f);
  }, []);

  const cede = useCallback(() => {
    if (lampiao.fase !== 'perto') return;
    lampiao.fase = 'aberto';
    lampiao.naMao = false;
    lampiao.fechando = false;
    lampiao.t = 0;
    setFase('aberto');
    sound.almasSaem();
    clearTimeout(espera.current);
    espera.current = window.setTimeout(() => setCompleto(true), lampiao.parado ? 0 : DURACAO * 1000 - 1800);
  }, []);

  const fecha = useCallback(() => {
    lampiao.fechando = true;
    lampiao.zoom = 0;
    setCompleto(false);
    sound.lampiaoFecha();
    clearTimeout(espera.current);
    espera.current = window.setTimeout(
      () => {
        reinicia();
        setFase('longe');
      },
      lampiao.parado ? 60 : 1500,
    );
  }, []);

  // ---------- a mão ----------
  useEffect(() => {
    const el = palco.current!;
    const dedos = new Map<number, { x: number; y: number }>();
    let ini = { x: 0, y: 0, t: 0, ax: 0, az: 0, porta: 0 };
    let ant = { x: 0, y: 0, t: 0 };
    let pinca = 0;
    let rangeu = 0;
    const noLampiao = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      const empe = r.width / r.height < 0.85;
      return Math.abs(e.clientX - r.left - r.width * (empe ? 0.5 : 0.65)) < r.height * 0.17 && Math.abs(e.clientY - r.top - r.height * (empe ? 0.36 : 0.48)) < r.height * 0.24;
    };
    const mira = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      lampiao.mouse.x = ((e.clientX - r.left) / r.width) * 2 - 1;
      lampiao.mouse.y = 1 - ((e.clientY - r.top) / r.height) * 2;
    };
    const desce = (e: PointerEvent) => {
      if ((e.target as HTMLElement).closest('a, button')) return;
      el.setPointerCapture(e.pointerId);
      dedos.set(e.pointerId, { x: e.clientX, y: e.clientY });
      ini = { x: e.clientX, y: e.clientY, t: e.timeStamp, ax: lampiao.ax, az: lampiao.az, porta: lampiao.porta };
      ant = { x: e.clientX, y: e.clientY, t: e.timeStamp };
      rangeu = lampiao.porta;
      mira(e);
      if (dedos.size === 2) {
        const [a, b] = [...dedos.values()];
        pinca = Math.hypot(a.x - b.x, a.y - b.y);
        lampiao.arrasta = lampiao.naMao = false;
        return;
      }
      if (lampiao.fase === 'perto') lampiao.naMao = true;
      else {
        lampiao.arrasta = true;
        lampiao.puxaX = lampiao.ax;
        lampiao.puxaZ = lampiao.az;
      }
      el.dataset.mao = 'fechada';
    };
    const anda = (e: PointerEvent) => {
      mira(e);
      if (!dedos.has(e.pointerId)) {
        el.dataset.mao = lampiao.fase === 'longe' && noLampiao(e) ? 'aponta' : 'aberta';
        return;
      }
      dedos.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (dedos.size === 2) {
        const [a, b] = [...dedos.values()];
        const d = Math.hypot(a.x - b.x, a.y - b.y);
        lampiao.zoom = Math.min(1, Math.max(0, lampiao.zoom + (d - pinca) / 260));
        pinca = d;
        return;
      }
      const h = el.clientHeight;
      if (lampiao.naMao) {
        // a dobradiça é à esquerda: a folha abre para esse lado
        lampiao.quer = Math.min(TRAVA + 0.05, Math.max(0, ini.porta + (ini.x - e.clientX) / (h * 0.3)));
        if (Math.abs(lampiao.quer - rangeu) > 0.12) {
          rangeu = lampiao.quer;
          sound.dobradica();
        }
      } else if (lampiao.arrasta) {
        const dt = Math.max(0.008, (e.timeStamp - ant.t) / 1000);
        const lim = (x: number) => 0.52 * Math.tanh(x / 0.52);
        lampiao.puxaX = lim(ini.ax + (e.clientX - ini.x) / (h * 0.95));
        lampiao.puxaZ = lim(ini.az + (e.clientY - ini.y) / (h * 0.95));
        lampiao.vg = (((e.clientX - ant.x) / h) * 3.2) / dt;
      }
      ant = { x: e.clientX, y: e.clientY, t: e.timeStamp };
    };
    const solta = (e: PointerEvent) => {
      if (!dedos.delete(e.pointerId)) return;
      const clique = Math.hypot(e.clientX - ini.x, e.clientY - ini.y) < 6 && e.timeStamp - ini.t < 400;
      if (lampiao.arrasta && !clique) sound.corrente();
      if (clique && e.type === 'pointerup' && lampiao.fase === 'longe' && noLampiao(e)) muda('perto');
      else if (clique && lampiao.fase === 'perto') lampiao.quer = 0.3;
      lampiao.arrasta = lampiao.naMao = false;
      el.dataset.mao = 'aberta';
    };
    const roda = (e: WheelEvent) => {
      e.preventDefault();
      if (lampiao.fase === 'perto') {
        if (e.deltaY > 0) muda('longe');
      } else if (lampiao.fase === 'longe' && lampiao.zoom >= 0.98 && e.deltaY < 0) muda('perto');
      else lampiao.zoom = Math.min(1, Math.max(0, lampiao.zoom - e.deltaY * 0.0012));
    };
    const tecla = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && lampiao.fase === 'perto') muda('longe');
      if ((e.target as HTMLElement).closest?.('button, a, input') || lampiao.fase === 'perto') return;
      const [x, z] = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key] ?? [0, 0];
      if (!x && !z) return;
      e.preventDefault();
      lampiao.vax += x * 0.25;
      lampiao.vaz += z * 0.25;
      lampiao.vg += x * 0.7;
      if (lampiao.parado) lampiao.giro += x * 0.35;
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
      aviso={fase === 'perto' ? 'A portinhola está fechada.' : fase === 'aberto' ? 'A portinhola cedeu. As almas estão saindo.' : ''}
      controles={
        <button
          type="button"
          className="rl-aperta"
          onClick={() => {
            sound.dobradica();
            lampiao.quer = TRAVA + 0.05;
          }}
        >
          Abrir a portinhola
        </button>
      }
    >
      {dados && <Lampiao leve={leve} dados={dados} onPronto={() => setPronto(true)} onCede={cede} />}
    </Palco>
  );
}
