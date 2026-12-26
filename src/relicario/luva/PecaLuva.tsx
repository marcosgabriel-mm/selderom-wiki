import { useCallback, useEffect, useRef, useState } from 'react';
import { detectTier } from '../../landing/store';
import { sound } from '../../lib/audio';
import { usaDados } from '../comum/modelo';
import { Palco, type Fase } from '../comum/Palco';
import type { Objeto } from '../dados';
import { DURACAO, FRASE, luva, NOMES, reinicia, sorteia, toca } from './estado';
import { Luva } from './Luva';
import type { DadosDaLuva } from './ossos';

/** entre uma nota e a outra, quando é a luva que toca */
const PASSO = 640;
/** qual dedo se mexe com cada pedra */
const DEDO = [4, 2, 1];

/** A luva do doutor: as pedras tocam, a mão responde, e a luva levanta sem ninguém dentro. */
export default function PecaLuva({ o }: { o: Objeto }) {
  const palco = useRef<HTMLDivElement>(null);
  const [leve] = useState(() => detectTier() === 'low');
  const { dados, falhou } = usaDados<DadosDaLuva>(o.id);
  const [pronto, setPronto] = useState(false);
  const [fase, setFase] = useState<Fase>('longe');
  const [completo, setCompleto] = useState(false);
  /** quantas certas até aqui */
  const [certas, setCertas] = useState(0);
  const [aviso, setAviso] = useState('');
  const jogo = useRef({ frase: [] as number[], feitas: 0, ouve: false, esperas: [] as number[] }).current;

  const cala = useCallback(() => {
    jogo.esperas.forEach(clearTimeout);
    jogo.esperas = [];
  }, [jogo]);
  const daqui = useCallback((ms: number, f: () => void) => void jogo.esperas.push(window.setTimeout(f, ms)), [jogo]);

  useEffect(() => {
    reinicia();
    Object.assign(luva, { acesa: 0, giro: 0.42, vg: -0.25 });
    luva.parado = matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (luva.parado) luva.giro = 0.1;
    return cala;
  }, [cala]);

  const acende = (i: number) => {
    luva.luz[i] = 1;
    if (!luva.parado) luva.dedos[DEDO[i]] = 0.7;
    sound.pedraDaLuva(i);
  };

  /** a luva toca a frase e depois espera; sem resposta, repete */
  const canta = useCallback(
    (atraso: number) => {
      cala();
      jogo.feitas = 0;
      jogo.ouve = false;
      setCertas(0);
      jogo.frase.forEach((n, i) => daqui(atraso + i * PASSO, () => acende(n)));
      daqui(atraso + (FRASE - 1) * PASSO + 260, () => {
        jogo.ouve = true;
        setAviso(`As pedras tocaram: ${jogo.frase.map((n) => NOMES[n].toLowerCase()).join(', ')}. Sua vez.`);
      });
      daqui(atraso + FRASE * PASSO + 8000, () => canta(0));
    },
    [cala, daqui, jogo],
  );

  const muda = useCallback(
    (f: Fase) => {
      cala();
      luva.fase = f;
      luva.zoom = 0;
      luva.arrasta = false;
      setFase(f);
      setAviso('');
      if (f === 'perto') {
        jogo.frase = sorteia();
        canta(luva.parado ? 300 : 1300);
      }
    },
    [cala, canta, jogo],
  );

  const acorda = useCallback(() => {
    cala();
    luva.fase = 'aberto';
    luva.fechando = false;
    luva.t = 0;
    setFase('aberto');
    setAviso('A luva se fechou sozinha e abriu a mão. Dos cinco dedos saem as cinco linhas de uma pauta. As teclas de 1 a 5 tocam cada uma.');
    sound.luvaAcorda();
    daqui(luva.parado ? 0 : DURACAO * 1000 - 700, () => setCompleto(true));
    // parada, ela toca sozinha de vez em quando
    const sozinha = () => {
      const f = sorteia();
      f.forEach((n, i) =>
        daqui(i * 300, () => {
          const fio = [3, 2, 1][n] - (i % 2);
          toca(fio, 0.6);
          sound.fioDaLuva(fio, 0.35);
        }),
      );
      daqui(9000, sozinha);
    };
    daqui(DURACAO * 1000 + 1200, sozinha);
  }, [cala, daqui]);

  const responde = useCallback(
    (i: number) => {
      if (luva.fase !== 'perto') return;
      acende(i);
      // tocou por cima da luva: vale como ouvir de novo
      if (!jogo.ouve) return;
      cala();
      if (jogo.frase[jogo.feitas] !== i) {
        jogo.ouve = false;
        daqui(180, () => {
          luva.susto = luva.parado ? 0 : 1;
          sound.luvaErra();
        });
        setAviso('Não era essa. As pedras vão tocar de novo.');
        canta(1500);
        return;
      }
      jogo.feitas++;
      setCertas(jogo.feitas);
      if (jogo.feitas === FRASE) {
        jogo.ouve = false;
        daqui(420, acorda);
      } else daqui(8000, () => canta(0));
    },
    [acorda, cala, canta, daqui, jogo],
  );

  const fecha = useCallback(() => {
    cala();
    luva.fechando = true;
    luva.zoom = 0;
    setCompleto(false);
    sound.luvaDorme();
    daqui(luva.parado ? 60 : 1300, () => {
      reinicia();
      setCertas(0);
      setAviso('');
      setFase('longe');
    });
  }, [cala, daqui]);

  // ---------- a mão ----------
  useEffect(() => {
    const el = palco.current!;
    const dedos = new Map<number, { x: number; y: number }>();
    let ini = { x: 0, y: 0, t: 0, tomba: 0 };
    let ant = { x: 0, y: 0, t: 0 };
    let pinca = 0;
    /** de que lado de cada linha a mão estava */
    const lado = [0, 0, 0, 0, 0];
    const aqui = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      return { x: e.clientX - r.left, y: e.clientY - r.top, w: r.width, h: r.height };
    };
    const naPedra = (e: PointerEvent) => {
      const q = aqui(e);
      return luva.tela.findIndex((t) => Math.hypot(q.x - t.x, q.y - t.y) < Math.max(26, t.r * 1.25));
    };
    const naLuva = (e: PointerEvent) => {
      const q = aqui(e);
      const empe = q.w / q.h < 0.85;
      return Math.abs(q.x - q.w * (empe ? 0.5 : 0.65)) < q.h * 0.15 && Math.abs(q.y - q.h * (empe ? 0.36 : 0.5)) < q.h * 0.42;
    };
    /** a mão atravessou uma linha da frente? devolve se está em cima da pauta */
    const dedilha = (e: PointerEvent) => {
      const q = aqui(e);
      let em = false;
      for (let L = 0; L < 5; L++) {
        const f = luva.pega[L];
        let agora = 0;
        for (let j = 0; j < f.length / 2 - 1; j++) {
          const [x0, y0, x1, y1] = [f[j * 2], f[j * 2 + 1], f[j * 2 + 2], f[j * 2 + 3]];
          if ((q.x - x0) * (q.x - x1) > 0) continue;
          const y = y0 + ((y1 - y0) * (q.x - x0)) / (x1 - x0 || 1);
          if (Math.abs(q.y - y) < 60) {
            agora = q.y < y ? -1 : 1;
            em ||= Math.abs(q.y - y) < 14;
          }
        }
        if (agora && lado[L] && agora !== lado[L]) {
          toca(L);
          sound.fioDaLuva(L);
        }
        lado[L] = agora;
      }
      return em;
    };
    const mira = (e: PointerEvent) => {
      const q = aqui(e);
      luva.mouse.x = (q.x / q.w) * 2 - 1;
      luva.mouse.y = 1 - (q.y / q.h) * 2;
    };
    const desce = (e: PointerEvent) => {
      if ((e.target as HTMLElement).closest('a, button')) return;
      el.setPointerCapture(e.pointerId);
      dedos.set(e.pointerId, { x: e.clientX, y: e.clientY });
      ini = { x: e.clientX, y: e.clientY, t: e.timeStamp, tomba: luva.tomba };
      ant = { x: e.clientX, y: e.clientY, t: e.timeStamp };
      mira(e);
      if (dedos.size === 2) {
        const [a, b] = [...dedos.values()];
        pinca = Math.hypot(a.x - b.x, a.y - b.y);
        luva.arrasta = false;
        return;
      }
      if (luva.fase === 'perto') {
        const i = naPedra(e);
        if (i >= 0) responde(i);
      } else if (luva.fase === 'longe') {
        luva.arrasta = true;
        el.dataset.mao = 'fechada';
      } else {
        // o toque começa de um lado: só vale quando atravessa
        lado.fill(0);
        dedilha(e);
      }
    };
    const anda = (e: PointerEvent) => {
      mira(e);
      if (luva.fase === 'aberto' && !luva.fechando && dedos.size < 2) {
        el.dataset.mao = dedilha(e) ? 'aponta' : 'solta';
        return;
      }
      if (!dedos.has(e.pointerId)) {
        el.dataset.mao = (luva.fase === 'perto' ? naPedra(e) >= 0 : naLuva(e)) ? 'aponta' : luva.fase === 'perto' ? 'solta' : 'aberta';
        return;
      }
      dedos.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (dedos.size === 2) {
        const [a, b] = [...dedos.values()];
        const d = Math.hypot(a.x - b.x, a.y - b.y);
        luva.zoom = Math.min(1, Math.max(0, luva.zoom + (d - pinca) / 260));
        pinca = d;
        return;
      }
      if (!luva.arrasta) return;
      const h = el.clientHeight;
      const dt = Math.max(0.008, (e.timeStamp - ant.t) / 1000);
      const dx = ((e.clientX - ant.x) / h) * 4.4;
      luva.giro += dx;
      luva.vg = dx / dt;
      luva.tomba = 0.3 * Math.tanh((ini.tomba + ((e.clientY - ini.y) / h) * 1.6) / 0.3);
      ant = { x: e.clientX, y: e.clientY, t: e.timeStamp };
    };
    const solta = (e: PointerEvent) => {
      if (!dedos.delete(e.pointerId)) return;
      const clique = Math.hypot(e.clientX - ini.x, e.clientY - ini.y) < 6 && e.timeStamp - ini.t < 400;
      luva.arrasta = false;
      el.dataset.mao = 'aberta';
      if (clique && e.type === 'pointerup' && luva.fase === 'longe' && naLuva(e)) muda('perto');
    };
    const roda = (e: WheelEvent) => {
      e.preventDefault();
      if (luva.fase === 'perto') {
        if (e.deltaY > 0) muda('longe');
      } else if (luva.fase === 'longe' && luva.zoom >= 0.98 && e.deltaY < 0) muda('perto');
      else luva.zoom = Math.min(1, Math.max(0, luva.zoom - e.deltaY * 0.0012));
    };
    const tecla = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && luva.fase === 'perto') muda('longe');
      const n = Number(e.key);
      if (luva.fase === 'aberto' && !luva.fechando && n >= 1 && n <= 5) {
        toca(n - 1);
        sound.fioDaLuva(n - 1);
        return;
      }
      if ((e.target as HTMLElement).closest?.('button, a, input') || luva.fase !== 'longe') return;
      const x = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
      if (!x) return;
      e.preventDefault();
      if (luva.parado) luva.giro += x * 0.35;
      else luva.vg += x * 1.4;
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
  }, [muda, responde]);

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
      aviso={aviso}
      controles={
        <div className="rl-frase">
          <span aria-hidden>
            {Array.from({ length: FRASE }, (_, i) => (
              <i key={i} className={i < certas ? 'is-certa' : undefined} />
            ))}
          </span>
          <div className="rl-aneis" role="group" aria-label="As três pedras">
            {NOMES.map((n, i) => (
              <button key={n} type="button" onClick={() => responde(i)}>
                {n}
              </button>
            ))}
          </div>
        </div>
      }
    >
      {dados && <Luva leve={leve} dados={dados} onPronto={() => setPronto(true)} />}
    </Palco>
  );
}
