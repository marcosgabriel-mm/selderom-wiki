import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { sound } from '../lib/audio';
import { rota } from '../lib/rota';
import type { SiteIndex } from '../lib/content-types';
import { SoundToggle } from '../lib/SoundToggle';
import { antagonistas, personagens } from './data';
import { Cursor } from './Cursor';
import './landing.css';
import { temLugar, vigiarLugar, voltarAoLugar } from './lugar';
import { assado } from '../lib/assado';
import { loadIndex, mediaFor, preloadImage } from './media';
import { Scene } from './scene/Scene';
import { sampleText, type TextSample } from './scene/sampleText';
import { Chronicle } from './sections/Chronicle';
import { Daughters, Ensaio } from './sections/Daughters';
import { Finale } from './sections/Finale';
import { Grupo } from './sections/Grupo';
import { Loader } from './sections/Loader';
import { Players } from './sections/Players';
import { Progress } from './sections/Progress';
import { World } from './sections/World';
import { detectTier, live } from './store';

gsap.registerPlugin(ScrollTrigger);

const FONT = '"Cormorant Garamond Variable"';
const LETTER_INTERVAL = 0.34; // s por letra no loader
const VISITED = 'selderom:entrou';

export default function Landing() {
  const [sample, setSample] = useState<TextSample | null>(null);
  const [index, setIndex] = useState<SiteIndex | null>(null);
  const [loaded, setLoaded] = useState(0);
  const returning = sessionStorage.getItem(VISITED) === '1';
  const [phase, setPhase] = useState<'loading' | 'ready' | 'entered'>(returning ? 'entered' : 'loading');
  // veio de outra página do site (e não de um carregamento): volta para onde estava
  const [voltando] = useState(() => returning && rota.trocas > 0 && temLugar());
  const lenisRef = useRef<Lenis | null>(null);
  const portal = useRef<HTMLDivElement>(null);
  const heroBg = useRef<HTMLDivElement>(null);
  const heroCopy = useRef<HTMLDivElement>(null);
  const loadedRef = useRef(0);
  loadedRef.current = loaded;

  // ---------- boot: fontes, texto em partículas, índice e imagens ----------
  useEffect(() => {
    history.scrollRestoration = 'manual';
    window.scrollTo(0, 0);
    live.tier = detectTier();
    live.reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
    live.intro = returning ? 8 : 0;
    live.dentro = returning;
    live.zoom = 0;
    live.heroVisible = 1;
    if (!returning) document.documentElement.classList.add('landing-lock');
    sound.scene('hero');

    let cancelled = false;
    let done = 0;
    const total = 2 + personagens.length + antagonistas.filhas.length;
    const tick = () => !cancelled && setLoaded(++done / total);

    document.fonts
      .load(`600 100px ${FONT}`)
      .then(() => {
        if (cancelled) return;
        const count = live.tier === 'high' ? 70000 : 26000;
        setSample(sampleText('SELDEROM', FONT, 600, count, 10, 0.05));
        tick();
      });

    loadIndex().then(async (idx) => {
      if (cancelled) return;
      setIndex(idx);
      tick();
      const names = [...personagens.map((p) => p.imagem), ...antagonistas.filhas.map((f) => f.imagem)];
      await Promise.all(
        names.map((n) => {
          const m = mediaFor(idx, n);
          return (m ? preloadImage(m.src) : Promise.resolve()).then(tick);
        }),
      );
      await Promise.all(
        [
          ...personagens.map((p) => p.recorte && assado(p.id)),
          ...antagonistas.filhas.flatMap((f) => [f.recorte && (f.revelado ? f.recorte : assado(f.id)), f.brilho]),
        ]
          .filter((src): src is string => Boolean(src))
          .map((src) => preloadImage(src)),
      );
    });

    const onMove = (e: PointerEvent) => {
      live.mouse.px = e.clientX;
      live.mouse.py = e.clientY;
      live.mouse.x = (e.clientX / innerWidth) * 2 - 1;
      live.mouse.y = -(e.clientY / innerHeight) * 2 + 1;
      live.mouse.moved = true;
    };
    addEventListener('pointermove', onMove, { passive: true });
    return () => {
      cancelled = true;
      removeEventListener('pointermove', onMove);
      document.documentElement.classList.remove('landing-lock');
    };
  }, []);

  // ---------- loader: uma letra por vez, limitado pelo carregamento ----------
  useEffect(() => {
    if (!sample || returning) return;
    let raf = 0;
    const start = performance.now();
    const loop = () => {
      const t = (performance.now() - start) / 1000;
      const byTime = live.reducedMotion ? 8 : t / LETTER_INTERVAL;
      const byLoad = 0.6 + loadedRef.current * 7.4;
      const target = Math.min(8, byTime, byLoad);
      live.intro += (target - live.intro) * 0.12;
      if (live.intro > 7.985 && loadedRef.current >= 1) {
        live.intro = 8;
        setPhase((p) => (p === 'loading' ? 'ready' : p));
        return;
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [sample]);

  // ---------- entrar: libera o scroll e liga as animações ----------
  const enter = (withSound: boolean) => {
    if (withSound) sound.start();
    sessionStorage.setItem(VISITED, '1');
    live.dentro = true;
    setPhase('entered');
  };

  useEffect(() => {
    if (phase !== 'entered') return;
    document.documentElement.classList.remove('landing-lock');

    let lenis: Lenis | null = null;
    let lenisRaf: ((time: number) => void) | null = null;
    if (!live.reducedMotion) {
      lenis = new Lenis({ lerp: 0.085, smoothWheel: true });
      lenisRef.current = lenis;
      lenis.on('scroll', ScrollTrigger.update);
      const l = lenis;
      lenisRaf = (time: number) => l.raf(time * 1000);
      gsap.ticker.add(lenisRaf);
      gsap.ticker.lagSmoothing(0);
    }

    const ctx = gsap.context(() => {
      ScrollTrigger.create({
        trigger: '#progresso',
        start: 'top 80%',
        onEnter: () => sound.scene('fim'),
        onLeaveBack: () => sound.scene('jogadores'),
      });
      ScrollTrigger.create({
        trigger: '#hero',
        start: 'top top',
        end: 'bottom 20%',
        onEnterBack: () => sound.scene('hero'),
      });
      ScrollTrigger.create({
        trigger: '#hero',
        start: 'top top',
        end: 'bottom bottom',
        scrub: true,
        onUpdate: (st) => {
          live.zoom = st.progress;
          live.heroVisible = 1 - gsap.utils.clamp(0, 1, (st.progress - 0.9) / 0.1);
        },
      });
    });

    // antes do laço do portal: assim o salto não conta como atravessar a marca
    const soltar = voltando
      ? voltarAoLugar((y) => {
          lenis?.resize();
          if (lenis) lenis.scrollTo(y, { immediate: true, force: true });
          else window.scrollTo(0, y);
          ScrollTrigger.update();
        })
      : undefined;
    const esquecer = vigiarLugar();

    // portal escuro: a escuridão entra pelo miolo do "O"
    let raf = 0;
    let prevZoom = live.zoom;
    const loop = () => {
      const z = live.zoom;
      // som de atravessar a marca (uma vez a cada cruzamento)
      if (prevZoom < 0.55 && z >= 0.55) sound.portal();
      else if (prevZoom > 0.45 && z <= 0.45) sound.portal(true);
      prevZoom = z;
      const el = portal.current;
      if (el) {
        const hole = live.oScreen.r * 0.62;
        const grow = gsap.utils.clamp(0, 1, (z - 0.04) / 0.3);
        const r = hole * grow + Math.pow(Math.max(0, z - 0.7) / 0.3, 3) * Math.hypot(innerWidth, innerHeight);
        el.style.setProperty('--pr', `${(r * 1.28).toFixed(1)}px`);
        el.style.setProperty('--px', `${live.oScreen.x.toFixed(1)}px`);
        el.style.setProperty('--py', `${live.oScreen.y.toFixed(1)}px`);
        el.style.opacity = z > 0.001 && z < 0.999 ? '1' : '0';
      }
      // atravessado o O, o fundo cinza do hero sai junto com o portal: sem isso ele reaparece
      // entre a escuridão e as Filhas subindo (visibility não tem transição, então não pisca)
      if (heroBg.current) heroBg.current.style.visibility = z >= 0.999 ? 'hidden' : '';
      if (heroCopy.current) {
        heroCopy.current.style.opacity = String(1 - gsap.utils.clamp(0, 1, z / 0.12));
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(raf);
      soltar?.();
      esquecer();
      ctx.revert();
      // sem isso o ticker do GSAP segue rodando a 60 fps no wiki e no mapa
      if (lenisRaf) gsap.ticker.remove(lenisRaf);
      lenis?.destroy();
      lenisRef.current = null;
    };
  }, [phase]);

  return (
    <div className={`landing phase-${phase}`}>
      <div className="hero-bg" ref={heroBg} aria-hidden />
      <div className="portal" ref={portal} aria-hidden />
      {sample && <Scene sample={sample} />}
      <div className="grain" aria-hidden />
      <Cursor />

      <Loader phase={phase} progress={loaded} onEnter={enter} />
      {phase !== 'entered' && <Ensaio />}
      {voltando && <div className="chegada" aria-hidden />}

      <header className="topbar">
        <Link
          to="/"
          className="mark"
          aria-label="Voltar ao início"
          onClick={(e) => {
            // já na landing: volta ao topo rolando, em vez de recarregar a rota
            e.preventDefault();
            const l = lenisRef.current;
            if (l) l.scrollTo(0, { duration: 1.8 });
            else window.scrollTo({ top: 0, behavior: live.reducedMotion ? 'auto' : 'smooth' });
          }}
        >
          <img src="/favicon.svg" alt="" width={28} height={28} />
        </Link>
        <nav>
          <Link to="/personagens">Personagens</Link>
          <Link to="/artes">Galeria</Link>
          <Link to="/relicario">Relicário</Link>
          <Link to="/wiki">Wiki</Link>
          <Link to="/linha-do-tempo">Linha do tempo</Link>
          <Link to="/mapa">Mapa</Link>
          <SoundToggle />
        </nav>
      </header>

      <section id="hero" className="hero">
        <div className="hero-stage">
          <h1 className="sr-only">Selderom</h1>
          <div className="hero-copy" ref={heroCopy}>
            <p className="hero-kicker">Reino de Serentia · Lys</p>
            <p className="hero-premise">
              Em Lys, as pessoas somem e não deixam nada para trás. Só uma marca escura no lugar onde
              estavam. Poucos conseguem vê-la, e quem vê não esquece.
            </p>
            <p className="scroll-hint">
              <span>atravesse a marca</span>
              <i />
            </p>
          </div>
        </div>
      </section>

      <Daughters index={index} />
      <Players index={index} />
      <Grupo />
      <Progress />
      <Chronicle />
      <World index={index} />
      <Finale />
    </div>
  );
}
