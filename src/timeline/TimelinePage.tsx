import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { sound } from '../lib/audio';
import type { SiteIndex } from '../lib/content-types';
import { Voltar } from '../lib/rota';
import { SoundToggle } from '../lib/SoundToggle';
import { useSpoiler } from '../lib/spoiler';
import { loadIndex } from '../landing/media';
import { EventCard } from './EventCard';
import { buildLayout, placeLabels, DADOS, type LabelBox, type Obstacle, type Side, type Slot } from './layout';
import './timeline.css';

/* Limiares do zoom semântico, em px por unidade (um evento pequeno = 1 unidade).
 * Com a linha inteira na tela o valor é ~7; no máximo, ~6 eventos preenchem a tela.
 * Peso 4 (virada) e 3 (marco) estão sempre na tela. Peso 2 (notável) aparece cedo e peso 1
 * (detalhe) só de perto; cada peso ganha o rótulo um pouco depois do ponto. */
const DOT2 = [9, 15]; // ponto notável: começa e termina de aparecer
const DOT1 = [26, 40]; // ponto de detalhe
const STAMP_AT = 60; // carimbo de sessão sob o ponto
const LABEL2_AT = 55; // rótulo do notável
const LABEL1_AT = 100; // rótulo do detalhe (espaçamento > ~110 px)
const WHEN_AT = 150; // data do marco sob o rótulo
const SELECT_AT = 130; // ao escolher um ponto, aproxima até aqui (se estava mais longe)
const MAX_FLOOR = 170; // em tela estreita, 6 eventos não cabem: o zoom máximo nunca fica abaixo disso
const CARD_W = 450;
const MOBILE = 700;

const smooth = (t: number) => {
  const c = Math.min(1, Math.max(0, t));
  return c * c * (3 - 2 * c);
};

interface Engine {
  flyTo: (u: number, scale?: number) => void;
  zoomBy: (f: number) => void;
  setInset: (px: number) => void;
  centerUnit: () => number;
  scale: () => number;
  relabel: () => void;
}

export default function TimelinePage() {
  const cutoff = useSpoiler((s) => s.cutoff);
  const layout = useMemo(() => buildLayout(cutoff), [cutoff]);
  const { points, eras, arcs, total, nowU } = layout;
  const openEra = eras.find((e) => e.aberta) ?? null;

  const [index, setIndex] = useState<SiteIndex | null>(null);
  const [selId, setSelId] = useState<string | null>(null);
  const [phase, setPhase] = useState(0); // 0 nada · 1 linha · 2 eras · 3 marcos · 4 pronto
  const lastEv = useRef<number>(-1);

  const stageRef = useRef<HTMLDivElement>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const axisRef = useRef<HTMLDivElement>(null);
  const openRef = useRef<HTMLDivElement>(null);
  const nowRef = useRef<HTMLDivElement>(null);
  const capRef = useRef<HTMLParagraphElement>(null);
  const arcRefs = useRef<(HTMLDivElement | null)[]>([]);
  const sepRefs = useRef<(HTMLDivElement | null)[]>([]);
  const eraRefs = useRef<(HTMLDivElement | null)[]>([]);
  const ptRefs = useRef<(HTMLDivElement | null)[]>([]);
  const winRef = useRef<HTMLDivElement>(null);
  const ovRef = useRef<HTMLDivElement>(null);
  const engine = useRef<Engine | null>(null);
  const selIdx = useRef(-1);

  const idxOf = useCallback((id: string | null) => (id ? points.findIndex((p) => p.ev.id === id) : -1), [points]);
  const sel = idxOf(selId);
  selIdx.current = sel;
  if (sel >= 0) lastEv.current = sel;

  const noteIds = useMemo(() => new Set(index?.notes.map((n) => n.id) ?? []), [index]);

  useEffect(() => {
    loadIndex().then(setIndex);
    sound.scene('mapa');
    document.title = 'Linha do tempo · Selderom';
  }, []);

  /* ---------- abertura: a linha nasce do centro, depois as eras, depois os marcos ---------- */
  useEffect(() => {
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced) {
      setPhase(4);
      return;
    }
    sound.fios();
    const marcos = points.filter((p) => p.marco).length;
    const t = [
      window.setTimeout(() => setPhase(1), 60),
      window.setTimeout(() => setPhase(2), 1000),
      window.setTimeout(() => setPhase(3), 1700),
      window.setTimeout(() => {
        setPhase(4);
        sound.chime(0.6);
      }, 1700 + marcos * 32 + 700),
    ];
    return () => t.forEach(clearTimeout);
    // só na entrada: trocar o corte de spoiler não refaz a abertura
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /* ---------- seleção ---------- */
  const pick = useCallback(
    (i: number | null, { fly = true }: { fly?: boolean } = {}) => {
      const eng = engine.current;
      if (i === null || !points[i]) {
        setSelId(null);
        eng?.setInset(0);
        if (location.hash) history.replaceState(history.state, '', location.pathname + location.search);
        return;
      }
      const p = points[i];
      eng?.setInset(innerWidth > MOBILE ? CARD_W : 0);
      setSelId(p.ev.id);
      history.replaceState(history.state, '', `#${p.ev.id}`);
      if (fly) eng?.flyTo(p.u, Math.max(eng.scale(), SELECT_AT));
      sound.chime(0.35);
    },
    [points],
  );
  const pickRef = useRef(pick);
  pickRef.current = pick;

  const step = useCallback(
    (dir: 1 | -1) => {
      const eng = engine.current;
      if (!points.length) return;
      if (selIdx.current >= 0) {
        const n = selIdx.current + dir;
        if (n >= 0 && n < points.length) pick(n);
        return;
      }
      const c = eng?.centerUnit() ?? 0;
      const n = dir > 0 ? points.findIndex((p) => p.u > c) : points.findLastIndex((p) => p.u < c);
      pick(n >= 0 ? n : dir > 0 ? 0 : points.length - 1);
    },
    [pick, points],
  );
  const stepRef = useRef(step);
  stepRef.current = step;

  // abrir pelo endereço (#id), depois da abertura; e reagir a mudanças de hash feitas à mão
  useEffect(() => {
    if (phase < 4) return;
    const fromHash = () => {
      const id = decodeURIComponent(location.hash.slice(1));
      if (!id) return;
      const i = idxOf(id);
      if (i >= 0 && points[i].ev.id !== selId) pickRef.current(i);
    };
    fromHash();
    addEventListener('hashchange', fromHash);
    return () => removeEventListener('hashchange', fromHash);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, layout]);

  // o rótulo do selecionado ganha prioridade na colisão
  useEffect(() => engine.current?.relabel(), [sel]);

  /* ---------- motor: vista (escala, deslocamento) em refs, rAF só enquanto mexe ---------- */
  useLayoutEffect(() => {
    const stage = stageRef.current;
    const root = rootRef.current;
    if (!stage || !root) return;

    const T = total;
    const N = points.length;
    let W = stage.clientWidth;
    let fit = 1;
    let maxS = 1;
    let padPx = 64;
    let inset = 0;
    const v = { scale: 1, offset: 0 };
    let anim: { scale: number; px: number; tU: number; uAt: number } | null = null;
    let vx = 0; // inércia do arrasto, px/ms
    let raf = 0;
    let last = 0;

    const wB: number[] = new Array(N).fill(0);
    const wArc: number[] = new Array(arcs.length).fill(0);
    const slots = { map: new Map<number, Slot>(), scale: -1, dirty: true };
    const shownSlot: string[] = new Array(N).fill('');
    const visible: boolean[] = new Array(N).fill(true);
    const lastOp: number[] = new Array(N).fill(-1);
    const flags = { p2: false, p1: false, stamp: false, when: false };

    const measureViewport = () => {
      W = stage.clientWidth;
      padPx = 64; // sobra para o rótulo do primeiro e do último marco
      fit = (W - 2 * padPx) / T;
      maxS = Math.max(W / 6, MAX_FLOOR);
    };
    const clampView = () => {
      v.scale = Math.min(maxS, Math.max(fit, v.scale));
      const s = v.scale;
      const lo = -padPx / s;
      const hi = T + padPx / s - (W - inset) / s;
      v.offset = hi < lo ? (lo + hi) / 2 : Math.min(hi, Math.max(lo, v.offset));
    };
    const cx = () => (W - inset) / 2;

    /* rótulos: tamanhos medidos uma vez (após as fontes) */
    const measure = () => {
      points.forEach((p, i) => {
        const b = ptRefs.current[i]?.querySelector('.tl-lbl b') as HTMLElement | null;
        wB[i] = b ? b.offsetWidth : p.ev.curto.length * 7;
      });
      arcs.forEach((_, i) => (wArc[i] = (arcRefs.current[i]?.firstElementChild as HTMLElement | null)?.offsetWidth ?? 0));
      slots.dirty = true;
    };

    const relabel = () => {
      slots.dirty = true;
      kick();
    };

    const computeSlots = () => {
      const s = v.scale;
      const withWhen = s >= WHEN_AT;
      const boxes: LabelBox[] = [];
      const sIdx = selIdx.current;
      const add = (i: number, k: number) => {
        const p = points[i];
        const w = (p.marco && withWhen ? Math.max(wB[i], p.ev.quando.length * 6.4) : wB[i]) + 16;
        boxes.push({ key: i, x: p.u * s, w, prefer: (k % 2 === 0 ? 'up' : 'down') as Side });
      };
      if (sIdx >= 0) add(sIdx, 0);
      // do mais para o menos importante: viradas, marcos, notáveis, detalhes
      for (const peso of [4, 3, 2, 1]) {
        if (peso === 2 && s < LABEL2_AT) continue;
        if (peso === 1 && s < LABEL1_AT) continue;
        let k = 0;
        points.forEach((p, i) => p.peso === peso && i !== sIdx && add(i, k++));
      }
      const obs: Obstacle[] =
        nowU === null
          ? []
          : [{ side: 'down', tier: 1, x0: nowU * s - (W < MOBILE ? 104 : 28), x1: nowU * s + (W < MOBILE ? 28 : 104) }];
      slots.map = placeLabels(boxes, W < MOBILE ? 1 : 2, obs);
      slots.scale = s;
      slots.dirty = false;
    };

    const apply = () => {
      const s = v.scale;
      const off = v.offset;
      const px = (u: number) => (u - off) * s;

      if (slots.dirty || Math.abs(Math.log(s / slots.scale)) > 0.004) computeSlots();

      const p2 = s >= DOT2[0] + 1;
      if (p2 !== flags.p2) root.classList.toggle('z-p2', (flags.p2 = p2));
      const p1 = s >= DOT1[0] + 1;
      if (p1 !== flags.p1) root.classList.toggle('z-p1', (flags.p1 = p1));
      const stamp = s >= STAMP_AT;
      if (stamp !== flags.stamp) root.classList.toggle('z-stamp', (flags.stamp = stamp));
      root.style.setProperty('--ms', `${Math.min(12, Math.max(7, 0.55 * s + 3.5)).toFixed(1)}px`);
      const when = s >= WHEN_AT;
      if (when !== flags.when) root.classList.toggle('z-when', (flags.when = when));

      // linha sólida (recortada à tela) e trecho em aberto
      const axis = axisRef.current;
      if (axis) {
        const a0 = Math.max(px(0), -40);
        const a1 = Math.min(px(nowU ?? T), W + 40);
        axis.style.transform = `translate3d(${a0}px,0,0)`;
        axis.style.width = `${Math.max(0, a1 - a0)}px`;
      }
      if (nowU !== null) {
        const x = px(nowU);
        const o = openRef.current;
        if (o) {
          o.style.transform = `translate3d(${x}px,0,0)`;
          o.style.width = `${(T - nowU) * s}px`;
        }
        const n = nowRef.current;
        if (n) n.style.transform = `translate3d(${x}px,0,0)`;
        const c = capRef.current;
        if (c) {
          // em tela estreita, a legenda fica à esquerda do "agora" (à direita não cabe)
          const left = W < MOBILE;
          c.style.textAlign = left ? 'right' : '';
          c.style.transform = `translate3d(${left ? x - 96 + 2 : x - 2}px,0,0)`;
          c.style.width = '96px';
        }
      }

      // faixas de arco
      arcs.forEach((a, i) => {
        const el = arcRefs.current[i];
        if (!el) return;
        const x0 = px(a.s);
        const x1 = px(a.e);
        const c0 = Math.max(x0, -2);
        const c1 = Math.min(x1, W + 2);
        if (c1 - c0 < 6) {
          el.style.visibility = 'hidden';
          return;
        }
        el.style.visibility = '';
        el.style.transform = `translate3d(${c0}px,0,0)`;
        el.style.width = `${c1 - c0}px`;
        const lab = el.firstElementChild as HTMLElement | null;
        if (lab) {
          lab.style.transform = `translate3d(${Math.max(10, 16 - c0)}px,0,0)`;
          lab.style.visibility = c1 - c0 < wArc[i] + 28 ? 'hidden' : '';
        }
      });

      // separadores e nomes das eras (alternam em duas fileiras; o nome quebra em vez de cortar)
      eras.forEach((e, i) => {
        const sx = px(e.s);
        const sep = sepRefs.current[i];
        if (sep) {
          const off = sx < -20 || sx > W + 20;
          sep.style.visibility = off ? 'hidden' : '';
          if (!off) sep.style.transform = `translate3d(${sx}px,0,0)`;
        }
        const el = eraRefs.current[i];
        if (!el) return;
        const xs = Math.max(sx + 8, 14);
        const next = eras[i + 2] ? px(eras[i + 2].s) : W;
        const lim = Math.min(next - xs - 10, W - xs - 8);
        const bandLeft = px(e.e) - xs;
        const hide = lim < (W < MOBILE ? 84 : 56) || bandLeft < 36 || sx > W;
        el.style.visibility = hide ? 'hidden' : '';
        if (hide) return;
        el.style.transform = `translate3d(${xs}px,0,0)`;
        el.style.maxWidth = `${lim}px`;
      });

      // pontos
      const a2 = Math.round(smooth((s - DOT2[0]) / (DOT2[1] - DOT2[0])) * 50) / 50;
      const a1 = Math.round(smooth((s - DOT1[0]) / (DOT1[1] - DOT1[0])) * 50) / 50;
      points.forEach((p, i) => {
        const el = ptRefs.current[i];
        if (!el) return;
        const x = px(p.u);
        const vis = x > -180 && x < W + 180;
        if (vis !== visible[i]) {
          el.style.visibility = vis ? '' : 'hidden';
          visible[i] = vis;
        }
        if (!vis) return;
        el.style.transform = `translate3d(${x.toFixed(1)}px,0,0)`;
        if (!p.marco) {
          const aq = p.peso === 2 ? a2 : a1;
          if (aq !== lastOp[i]) {
            el.style.opacity = String(aq);
            lastOp[i] = aq;
          }
        }
        const sl = slots.map.get(i);
        const key = sl ? `${sl.side}${sl.tier}` : '';
        if (key !== shownSlot[i]) {
          shownSlot[i] = key;
          const lbl = el.querySelector('.tl-lbl') as HTMLElement | null;
          if (lbl) lbl.dataset.slot = key;
        }
      });
      // pontos fora da tela também precisam do rótulo certo quando entrarem
      points.forEach((_, i) => {
        if (visible[i]) return;
        const sl = slots.map.get(i);
        shownSlot[i] = sl ? `${sl.side}${sl.tier}` : '';
        const lbl = ptRefs.current[i]?.querySelector('.tl-lbl') as HTMLElement | null;
        if (lbl) lbl.dataset.slot = shownSlot[i];
      });

      // visão geral
      const win = winRef.current;
      if (win) {
        const a = Math.max(0, off) / T;
        const b = Math.min(T, off + W / s) / T;
        win.style.left = `${(a * 100).toFixed(2)}%`;
        win.style.width = `${Math.max(1.2, (b - a) * 100).toFixed(2)}%`;
      }
    };

    const stepAnim = (dt: number): boolean => {
      let active = false;
      if (anim) {
        const k = 1 - Math.exp(-dt / 95);
        v.scale *= Math.pow(anim.scale / v.scale, k);
        anim.uAt += (anim.tU - anim.uAt) * k;
        v.offset = anim.uAt - anim.px / v.scale;
        const done = Math.abs(Math.log(anim.scale / v.scale)) < 0.002 && Math.abs(anim.tU - anim.uAt) * v.scale < 0.5;
        if (done) {
          v.scale = anim.scale;
          v.offset = anim.tU - anim.px / v.scale;
          anim = null;
        } else active = true;
      }
      if (vx !== 0) {
        v.offset -= (vx * dt) / v.scale;
        vx *= Math.exp(-dt / 320);
        if (Math.abs(vx) < 0.02) vx = 0;
        else active = true;
      }
      clampView();
      return active;
    };

    const loop = (t: number) => {
      raf = 0;
      const dt = Math.min(50, t - last);
      last = t;
      const active = stepAnim(dt);
      apply();
      if (active) raf = requestAnimationFrame(loop);
    };
    function kick() {
      if (raf) return;
      last = performance.now();
      raf = requestAnimationFrame(loop);
    }

    const aim = (scale: number, px: number, u: number) => {
      anim = { scale: Math.min(maxS, Math.max(fit, scale)), px, tU: u, uAt: v.offset + px / v.scale };
      kick();
    };

    engine.current = {
      flyTo: (u, scale) => aim(scale ?? v.scale, cx(), u),
      zoomBy: (f) => {
        const px = cx();
        aim((anim?.scale ?? v.scale) * f, px, v.offset + px / v.scale);
      },
      setInset: (px) => {
        inset = px;
        kick();
      },
      centerUnit: () => v.offset + cx() / v.scale,
      scale: () => v.scale,
      relabel,
    };

    /* ----- entrada: arrasto, pinça, roda, teclado ----- */
    const ptrs = new Map<number, { x: number; y: number }>();
    let drag: { id: number; sx: number; off0: number; moved: boolean; target: number; lx: number; lt: number } | null = null;
    let pinch: { d0: number; s0: number; uAt: number } | null = null;
    const left = () => stage.getBoundingClientRect().left;
    const targetIndex = (el: EventTarget | null) => {
      const h = (el as HTMLElement | null)?.closest?.('[data-pt]') as HTMLElement | null;
      return h ? Number(h.dataset.pt) : -1;
    };

    const onDown = (e: PointerEvent) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
      anim = null;
      vx = 0;
      if (ptrs.size === 1) {
        drag = { id: e.pointerId, sx: e.clientX, off0: v.offset, moved: false, target: targetIndex(e.target), lx: e.clientX, lt: e.timeStamp };
      } else if (ptrs.size === 2) {
        const [a, b] = [...ptrs.values()];
        const mid = (a.x + b.x) / 2 - left();
        pinch = { d0: Math.hypot(a.x - b.x, a.y - b.y) || 1, s0: v.scale, uAt: v.offset + mid / v.scale };
        drag = null;
        stage.setPointerCapture(e.pointerId);
      }
    };
    const onMove = (e: PointerEvent) => {
      const p = ptrs.get(e.pointerId);
      if (!p) return;
      p.x = e.clientX;
      p.y = e.clientY;
      if (pinch && ptrs.size >= 2) {
        const [a, b] = [...ptrs.values()];
        const mid = (a.x + b.x) / 2 - left();
        v.scale = pinch.s0 * (Math.hypot(a.x - b.x, a.y - b.y) / pinch.d0);
        clampView();
        v.offset = pinch.uAt - mid / v.scale;
        clampView();
        kick();
        return;
      }
      if (!drag || drag.id !== e.pointerId) return;
      const dx = e.clientX - drag.sx;
      if (!drag.moved) {
        if (Math.abs(dx) < 5) return;
        drag.moved = true;
        stage.setPointerCapture(e.pointerId);
        stage.classList.add('is-drag');
      }
      const dt = Math.max(1, e.timeStamp - drag.lt);
      vx = 0.8 * vx + 0.2 * ((e.clientX - drag.lx) / dt);
      drag.lx = e.clientX;
      drag.lt = e.timeStamp;
      v.offset = drag.off0 - dx / v.scale;
      clampView();
      kick();
    };
    const onUp = (e: PointerEvent) => {
      ptrs.delete(e.pointerId);
      if (pinch) {
        if (ptrs.size < 2) pinch = null;
        drag = null;
        return;
      }
      if (!drag || drag.id !== e.pointerId) return;
      const d = drag;
      drag = null;
      stage.classList.remove('is-drag');
      if (d.moved) {
        if (e.timeStamp - d.lt > 90) vx = 0;
        else kick();
        if (vx !== 0) kick();
      } else if (e.type === 'pointerup' && d.target >= 0) {
        pickRef.current(d.target);
      }
    };
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 400 : 1;
      const dx = e.deltaX * unit;
      const dy = e.deltaY * unit;
      if (!e.ctrlKey && Math.abs(dx) > Math.abs(dy) * 1.2) {
        anim = null;
        v.offset += dx / v.scale;
        clampView();
        kick();
        return;
      }
      const px = e.clientX - left();
      const f = Math.exp(-dy * (e.ctrlKey ? 0.01 : 0.0026));
      aim((anim?.scale ?? v.scale) * f, px, v.offset + px / v.scale);
    };
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === 'AUDIO' || t.tagName === 'VIDEO' || t.tagName === 'INPUT' || t.tagName === 'IFRAME')) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === 'ArrowRight') stepRef.current(1);
      else if (e.key === 'ArrowLeft') stepRef.current(-1);
      else if (e.key === '+' || e.key === '=') engine.current?.zoomBy(1.6);
      else if (e.key === '-' || e.key === '_') engine.current?.zoomBy(1 / 1.6);
      else if (e.key === 'Escape') pickRef.current(null);
      else return;
      e.preventDefault();
    };

    stage.addEventListener('pointerdown', onDown);
    stage.addEventListener('pointermove', onMove);
    stage.addEventListener('pointerup', onUp);
    stage.addEventListener('pointercancel', onUp);
    stage.addEventListener('wheel', onWheel, { passive: false });
    addEventListener('keydown', onKey);

    /* ----- visão geral (minimapa): clicar ou arrastar a janela centraliza ----- */
    const ov = ovRef.current;
    let ovDrag = false;
    const ovTo = (e: PointerEvent) => {
      if (!ov) return;
      const r = ov.getBoundingClientRect();
      const u = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)) * T;
      anim = null;
      vx = 0;
      v.offset = u - cx() / v.scale;
      clampView();
      kick();
    };
    const ovDown = (e: PointerEvent) => {
      ovDrag = true;
      ov?.setPointerCapture(e.pointerId);
      ovTo(e);
    };
    const ovMove = (e: PointerEvent) => ovDrag && ovTo(e);
    const ovUp = () => (ovDrag = false);
    ov?.addEventListener('pointerdown', ovDown);
    ov?.addEventListener('pointermove', ovMove);
    ov?.addEventListener('pointerup', ovUp);
    ov?.addEventListener('pointercancel', ovUp);

    /* ----- tamanho ----- */
    const place = () => {
      const wasFit = v.scale <= fit * 1.001;
      measureViewport();
      if (wasFit) v.scale = fit;
      clampView();
      slots.dirty = true;
      apply();
    };
    measureViewport();
    v.scale = fit;
    v.offset = -padPx / fit;
    measure();
    apply();
    const ro = new ResizeObserver(place);
    ro.observe(stage);
    document.fonts.ready.then(() => {
      measure();
      apply();
    });

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      stage.removeEventListener('pointerdown', onDown);
      stage.removeEventListener('pointermove', onMove);
      stage.removeEventListener('pointerup', onUp);
      stage.removeEventListener('pointercancel', onUp);
      stage.removeEventListener('wheel', onWheel);
      removeEventListener('keydown', onKey);
      ov?.removeEventListener('pointerdown', ovDown);
      ov?.removeEventListener('pointermove', ovMove);
      ov?.removeEventListener('pointerup', ovUp);
      ov?.removeEventListener('pointercancel', ovUp);
      engine.current = null;
    };
  }, [layout, points, eras, arcs, total, nowU]);

  const eraOf = (i: number) => (i >= 0 ? (DADOS.eras.find((e) => e.id === points[i].ev.era) ?? null) : null);
  const shown = sel >= 0 ? sel : lastEv.current >= 0 && lastEv.current < points.length ? lastEv.current : -1;
  const pct = (u: number) => `${((u / total) * 100).toFixed(3)}%`;
  let marcoN = 0;

  return (
    <div
      ref={rootRef}
      className={`tl-page ${phase >= 1 ? 'is-axis' : ''} ${phase >= 2 ? 'is-eras' : ''} ${phase >= 3 ? 'is-marcos' : ''} ${sel >= 0 ? 'has-sel' : ''}`}
    >
      <div
        className="tl-stage"
        ref={stageRef}
        tabIndex={0}
        role="group"
        aria-label="Linha do tempo. Setas escolhem o evento anterior ou o próximo; mais e menos aproximam."
      >
        <div className="tl-world">
          <div className="tl-axis-wrap" aria-hidden>
            <div className="tl-axis" ref={axisRef} />
            {nowU !== null && <div className="tl-open" ref={openRef} />}
          </div>

          <div className="tl-layer tl-layer-eras">
            {arcs.map((a, i) => (
              <div className="tl-arc" key={a.id} ref={(el) => void (arcRefs.current[i] = el)}>
                <span>{a.nome}</span>
              </div>
            ))}
            {eras.map((e, i) => (
              <div key={e.era.id}>
                <div className="tl-sep" ref={(el) => void (sepRefs.current[i] = el)} aria-hidden />
                <div className="tl-era" data-row={i % 2} ref={(el) => void (eraRefs.current[i] = el)} title={e.era.resumo}>
                  <span className="n">{e.era.nome}</span>
                  <span className="w">{e.era.quando}</span>
                </div>
              </div>
            ))}
            {nowU !== null && openEra && (
              <>
                <div className="tl-now" ref={nowRef}>
                  <span>agora</span>
                </div>
                <p className="tl-cap" ref={capRef}>
                  {openEra.era.resumo}
                </p>
              </>
            )}
          </div>

          {points.map((p, i) => {
            const k = p.marco ? marcoN++ : 0;
            const cls = [
              'tl-pt',
              p.marco ? 'is-marco' : 'is-minor',
              `is-p${p.peso}`,
              p.ev.morte ? 'is-morte' : '',
              p.ev.paralelo ? 'is-paralelo' : '',
              p.ev.incerto ? 'is-incerto' : '',
              p.ev.midia?.length ? 'has-midia' : '',
              i === sel ? 'is-sel' : '',
            ].join(' ');
            return (
              <div
                key={p.ev.id}
                className={cls}
                data-pt={i}
                ref={(el) => void (ptRefs.current[i] = el)}
                style={{ ['--i' as string]: k }}
              >
                <button
                  type="button"
                  className="tl-dot"
                  tabIndex={-1}
                  aria-label={`${p.ev.titulo}, ${p.ev.quando}`}
                  onClick={(e) => e.detail === 0 && pick(i)}
                >
                  <i />
                </button>
                {p.stamp && <span className="tl-stamp">{p.stamp}</span>}
                <span className="tl-lbl" data-slot="">
                  <b>{p.ev.curto}</b>
                  {p.marco && <small>{p.ev.quando}</small>}
                </span>
              </div>
            );
          })}
        </div>
      </div>

      <div className="tl-vignette" aria-hidden />
      <div className="grain" aria-hidden />

      <header className="tl-top">
        <Link to="/" className="tl-mark" aria-label="Voltar à página inicial">
          <img src="/favicon.svg" alt="" width={26} height={26} />
        </Link>
        <Voltar />
        <nav className="tl-nav">
          <Link to="/personagens">Personagens</Link>
          <Link to="/artes">Galeria</Link>
          <Link to="/wiki">Wiki</Link>
          <Link to="/mapa">Mapa</Link>
          <SoundToggle />
        </nav>
      </header>

      <EventCard
        ev={shown >= 0 ? points[shown].ev : null}
        open={sel >= 0}
        era={eraOf(shown)}
        index={index}
        noteIds={noteIds}
        hasPrev={sel > 0}
        hasNext={sel >= 0 && sel < points.length - 1}
        onPrev={() => step(-1)}
        onNext={() => step(1)}
        onClose={() => pick(null)}
      />

      <p className="tl-hint">arraste para andar · role para aproximar · clique num ponto</p>

      <div className="tl-bottom">
        <div className="tl-ov" ref={ovRef} aria-label="Visão geral da linha. Clique ou arraste para mudar de lugar." role="presentation">
          <div className="tl-ov-line" />
          {eras.map((e) => (
            <i key={e.era.id} className="tl-ov-era" style={{ left: pct(e.s) }} />
          ))}
          {points.map((p) => (
            <i
              key={p.ev.id}
              className={`tl-ov-pt is-p${p.peso} ${p.marco ? 'is-marco' : ''} ${p.ev.id === selId ? 'is-sel' : ''}`}
              style={{ left: pct(p.u) }}
            />
          ))}
          <div className="tl-ov-win" ref={winRef} />
        </div>
        <div className="tl-zoom">
          <button type="button" onClick={() => engine.current?.zoomBy(1 / 1.6)} aria-label="Afastar">
            −
          </button>
          <button type="button" onClick={() => engine.current?.zoomBy(1.6)} aria-label="Aproximar">
            +
          </button>
        </div>
      </div>
    </div>
  );
}
