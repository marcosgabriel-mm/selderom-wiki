import { Canvas } from '@react-three/fiber';
import { Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { Link, Navigate, useParams } from 'react-router-dom';
import { Topo } from '../elenco/Topo';
import { detectTier } from '../landing/store';
import { sound } from '../lib/audio';
import { allowed, useSpoiler } from '../lib/spoiler';
import { objetos, type Objeto } from './dados';
import { ANEIS, DENTE, orbe, reinicia, trechos, type Fase } from './orbe/estado';
import { Orbe, type Pecas } from './orbe/Orbe';
import '../elenco/elenco.css';
import './relicario.css';

const NOMES = ['de fora', 'do meio', 'de dentro'];
const TG = Math.tan(Math.PI / 12);

function Peca({ o }: { o: Objeto }) {
  const corte = useSpoiler((s) => s.cutoff);
  const palco = useRef<HTMLDivElement>(null);
  const [leve] = useState(() => detectTier() === 'low');
  const [dados, setDados] = useState<Pecas | null>(null);
  const [falhou, setFalhou] = useState(false);
  const [pronto, setPronto] = useState(false);
  const [fase, setFase] = useState<Fase>('longe');
  const [passa, setPassa] = useState(1);
  const [completo, setCompleto] = useState(false);
  const espera = useRef(0);

  useEffect(() => {
    reinicia();
    orbe.acesa = 0;
    orbe.parado = matchMedia('(prefers-reduced-motion: reduce)').matches;
    let vivo = true;
    fetch(`/relicario/${o.id}/pecas.json`)
      .then((r) => r.json())
      .then((d: Pecas) => vivo && setDados(d))
      .catch(() => vivo && setFalhou(true));
    return () => {
      vivo = false;
      clearTimeout(espera.current);
    };
  }, [o.id]);

  const muda = useCallback((f: Fase) => {
    orbe.fase = f;
    orbe.sob = -1;
    setFase(f);
  }, []);

  const abre = useCallback(() => {
    orbe.t = 0;
    orbe.fechando = false;
    orbe.zoom = 0;
    muda('aberto');
    sound.orbeAbre();
    clearTimeout(espera.current);
    espera.current = window.setTimeout(() => setCompleto(true), orbe.parado ? 0 : 6400);
  }, [muda]);

  const fecha = useCallback(() => {
    orbe.fechando = true;
    orbe.zoom = 0;
    setCompleto(false);
    sound.orbeFecha();
    clearTimeout(espera.current);
    espera.current = window.setTimeout(
      () => {
        reinicia();
        setPassa(1);
        setFase('longe');
      },
      orbe.parado ? 60 : 3500,
    );
  }, []);

  /** o anel mudou de dente: soa, e a luz anda ou recua */
  const conferir = useCallback((i: number) => {
    sound.dente(i);
    const n = trechos();
    if (n > orbe.passa) sound.trecho(n);
    orbe.passa = n;
    setPassa(n);
  }, []);

  /** só abre com o anel solto: soltar é o gesto que tranca */
  const tranca = useCallback(() => {
    if (trechos() < 4 || orbe.fase !== 'perto') return;
    clearTimeout(espera.current);
    espera.current = window.setTimeout(() => trechos() === 4 && orbe.fase === 'perto' && abre(), 650);
  }, [abre]);

  const giraUm = (i: number, passo = 1) => {
    if (orbe.fase !== 'perto') return;
    const a = orbe.aneis[i];
    a.dente += passo;
    a.alvo = a.dente * DENTE;
    conferir(i);
    tranca();
  };

  // ---------- a mão ----------
  useEffect(() => {
    const el = palco.current!;
    const dedos = new Map<number, { x: number; y: number }>();
    let ini = { x: 0, y: 0, t: 0 };
    let ant = { x: 0, y: 0, t: 0, ang: 0 };
    let pinca = 0;
    /** onde o ponteiro cai no plano do medalhão, visto de frente (a mesma conta da câmera em Orbe.tsx) */
    const noMedalhao = (e: { clientX: number; clientY: number }) => {
      const r = el.getBoundingClientRect();
      const asp = r.width / r.height;
      const empe = asp < 0.85;
      const h = Math.max((empe ? 0.6 : 0.62) / TG, 0.5 / (TG * asp)) * TG;
      const x = (((e.clientX - r.left) / r.width) * 2 - 1) * h * asp;
      const y = (1 - ((e.clientY - r.top + (empe ? 0.05 * r.height : 0)) / r.height) * 2) * h;
      return { r: Math.hypot(x, y), ang: Math.atan2(y, x) };
    };
    const qual = (r: number) => ANEIS.findIndex((a) => r >= a.r0 - 0.004 && r <= a.r1 + 0.012);
    /** o medalhão, na pose de agora, está debaixo do ponteiro? */
    const tocouMedalhao = (e: PointerEvent) => {
      const alvo = el.querySelector<HTMLElement>('[data-medalhao]');
      if (!alvo || alvo.hidden) return false;
      const b = alvo.getBoundingClientRect();
      return Math.hypot(e.clientX - (b.left + b.width / 2), e.clientY - (b.top + b.height / 2)) < b.width / 2;
    };
    const desce = (e: PointerEvent) => {
      if ((e.target as HTMLElement).closest('a, button')) return;
      el.setPointerCapture(e.pointerId);
      dedos.set(e.pointerId, { x: e.clientX, y: e.clientY });
      ini = { x: e.clientX, y: e.clientY, t: e.timeStamp };
      const p = noMedalhao(e);
      ant = { ...ini, ang: p.ang };
      if (dedos.size === 2) {
        const [a, b] = [...dedos.values()];
        pinca = Math.hypot(a.x - b.x, a.y - b.y);
        orbe.naMao = -1;
        orbe.arrasta = false;
        return;
      }
      if (orbe.fase === 'perto') {
        orbe.naMao = qual(p.r);
        orbe.sob = orbe.naMao;
        clearTimeout(espera.current);
      } else orbe.arrasta = true;
      el.dataset.mao = 'fechada';
    };
    const anda = (e: PointerEvent) => {
      orbe.mouse.x = (e.clientX / innerWidth) * 2 - 1;
      orbe.mouse.y = 1 - (e.clientY / innerHeight) * 2;
      const p = noMedalhao(e);
      if (!dedos.has(e.pointerId)) {
        orbe.sob = orbe.fase === 'perto' && e.pointerType === 'mouse' ? qual(p.r) : -1;
        el.dataset.mao = orbe.fase === 'perto' ? (orbe.sob >= 0 ? 'aberta' : 'volta') : orbe.fase === 'longe' && tocouMedalhao(e) ? 'aponta' : 'aberta';
        return;
      }
      dedos.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (dedos.size === 2) {
        const [a, b] = [...dedos.values()];
        const d = Math.hypot(a.x - b.x, a.y - b.y);
        orbe.zoom = Math.min(1, Math.max(0, orbe.zoom + (d - pinca) / 260));
        pinca = d;
        return;
      }
      const dx = e.clientX - ant.x;
      const dy = e.clientY - ant.y;
      const dt = Math.max(0.008, (e.timeStamp - ant.t) / 1000);
      if (orbe.naMao >= 0) {
        const a = orbe.aneis[orbe.naMao];
        a.ang += Math.atan2(Math.sin(p.ang - ant.ang), Math.cos(p.ang - ant.ang));
        const d = Math.round(a.ang / DENTE);
        if (d !== a.dente) {
          a.dente = d;
          a.alvo = d * DENTE;
          conferir(orbe.naMao);
        }
      } else if (orbe.arrasta) {
        if (orbe.fase === 'longe') {
          // a pedra acompanha a mão: um raio de arrasto, um radiano
          const k = innerWidth / innerHeight < 0.85 ? 2.4 / innerWidth : 3.8 / innerHeight;
          orbe.vx = (dx * k) / dt;
          orbe.vy = (dy * k) / dt;
        } else {
          orbe.volta -= dx * 0.006;
          orbe.olhar = Math.min(0.75, Math.max(-0.26, orbe.olhar + dy * 0.004));
        }
      }
      ant = { x: e.clientX, y: e.clientY, t: e.timeStamp, ang: p.ang };
    };
    const solta = (e: PointerEvent) => {
      if (!dedos.delete(e.pointerId)) return;
      const clique = Math.hypot(e.clientX - ini.x, e.clientY - ini.y) < 6 && e.timeStamp - ini.t < 400;
      // parou antes de soltar: fica onde está
      if (e.timeStamp - ant.t > 90) orbe.vx = orbe.vy = 0;
      if (orbe.naMao >= 0) {
        orbe.naMao = -1;
        tranca();
      } else if (clique && e.type === 'pointerup') {
        if (orbe.fase === 'longe' && tocouMedalhao(e)) muda('perto');
        else if (orbe.fase === 'perto' && noMedalhao(e).r > 0.5) muda('longe');
      }
      orbe.arrasta = false;
      el.dataset.mao = 'aberta';
    };
    const roda = (e: WheelEvent) => {
      e.preventDefault();
      if (orbe.fase === 'longe' && orbe.zoom >= 0.98 && e.deltaY < 0) muda('perto');
      else if (orbe.fase === 'perto') {
        if (e.deltaY > 0) {
          orbe.zoom = 0.6;
          muda('longe');
        }
      } else orbe.zoom = Math.min(1, Math.max(0, orbe.zoom - e.deltaY * 0.0012));
    };
    const tecla = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && orbe.fase === 'perto') muda('longe');
      if ((e.target as HTMLElement).closest?.('button, a, input') || orbe.fase === 'perto') return;
      const [x, y] = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key] ?? [0, 0];
      if (!x && !y) return;
      e.preventDefault();
      if (orbe.fase === 'longe') {
        orbe.vx = x * 1.4;
        orbe.vy = y * 1.4;
      } else {
        orbe.volta += x * 0.3;
        orbe.olhar = Math.min(0.75, Math.max(-0.26, orbe.olhar - y * 0.12));
      }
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
  }, [conferir, muda, tranca]);

  const fim = allowed(o.aberto.sessao, corte) ? o.aberto : o.aberto.antes;
  return (
    <div className={`rl-palco is-${fase} ${pronto ? 'is-pronto' : ''} ${completo ? 'is-completo' : ''}`} ref={palco}>
      <div className="rl-canvas webgl" role="img" aria-label={o.descricao}>
        {dados && (
          <Canvas
            shadows
            dpr={leve ? [1, 1.5] : [1, 1.75]}
            camera={{ fov: 30, near: 0.1, far: 60, position: [0, 0.4, 8] }}
            gl={{ antialias: true, powerPreference: 'high-performance' }}
          >
            <color attach="background" args={['#050506']} />
            <Suspense fallback={null}>
              <Orbe leve={leve} dados={dados} onPronto={() => setPronto(true)} />
            </Suspense>
          </Canvas>
        )}
      </div>
      <div className="rl-vinheta" aria-hidden />
      <span data-medalhao className="rl-medalhao" aria-hidden />

      {!pronto && <p className="rl-chega">{falhou ? 'O objeto não chegou. Recarregue a página.' : 'Acendendo o lampião'}</p>}

      <div className="rl-texto" inert={fase !== 'longe'}>
        <p className="eyebrow">Relicário, sessão {o.sessao}</p>
        <h1>{o.nome}</h1>
        <p>{o.fechado}</p>
        <button type="button" className="btn" disabled={!pronto} onClick={() => muda('perto')}>
          Mexer no medalhão
        </button>
      </div>

      <div className="rl-gesto" inert={fase !== 'perto'}>
        <p>{o.gesto}</p>
        <div className="rl-aneis" role="group" aria-label="Girar os anéis">
          {NOMES.map((n, i) => (
            <button
              key={n}
              type="button"
              onClick={() => giraUm(i)}
              onKeyDown={(e) => {
                if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
                e.preventDefault();
                giraUm(i, e.key === 'ArrowLeft' ? 1 : -1);
              }}
              onPointerEnter={() => (orbe.sob = i)}
              onPointerLeave={() => (orbe.sob = -1)}
              aria-label={`Girar o anel ${n}`}
            >
              {n}
            </button>
          ))}
        </div>
        <button type="button" className="rl-sai" onClick={() => muda('longe')}>
          Afastar
        </button>
        <p className="sr-only" role="status">
          {fase === 'perto' ? `Trechos acesos: ${passa - 1} de 3.` : ''}
        </p>
      </div>

      <div className="rl-texto rl-fim" inert={!completo}>
        <h2>{fim.titulo}</h2>
        <p>{fim.texto}</p>
        <div className="rl-botoes">
          <button type="button" className="btn" onClick={fecha}>
            Fechar o orbe
          </button>
          {o.porta && allowed(o.porta.sessao, corte) && (
            <Link className="btn btn-ghost" to={o.porta.para}>
              {o.porta.texto}
            </Link>
          )}
        </div>
      </div>
    </div>
  );
}

/** Um objeto da campanha na mão: gira, chega perto, mexe e abre. */
export default function RelicarioPage() {
  const { id } = useParams();
  const corte = useSpoiler((s) => s.cutoff);
  const o = objetos.find((x) => x.id === id);
  useEffect(() => {
    sound.scene('mapa');
    document.title = `${o?.nome ?? 'Relicário'} · Selderom`;
  }, [o]);
  if (!o) return <Navigate to={`/relicario/${objetos[0].id}`} replace />;
  return (
    <div className="rl-page">
      <div className="grain" aria-hidden />
      <Topo elenco relicario={false} />
      <main>
        {allowed(o.sessao, corte) ? (
          <Peca key={o.id} o={o} />
        ) : (
          <div className="rl-coberto">
            <p className="eyebrow">Relicário</p>
            <h1>Coberto</h1>
            <p>
              Este objeto aparece na sessão {o.sessao}, e você parou na {corte}. O pano sai quando você chegar lá.
            </p>
          </div>
        )}
      </main>
    </div>
  );
}
