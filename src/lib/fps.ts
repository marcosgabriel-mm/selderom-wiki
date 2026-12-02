/**
 * Medidor de FPS para diagnóstico: abra qualquer rota com `?fps` no endereço.
 * Mostra quadros por segundo, o pior quadro do último meio segundo, a seção da landing
 * em que você está e a densidade de pixels do canvas. Não roda sem o parâmetro.
 */
export function startFpsMeter() {
  if (!new URLSearchParams(location.search).has('fps')) return;
  const el = document.createElement('div');
  el.setAttribute('aria-hidden', 'true');
  el.style.cssText =
    'position:fixed;left:8px;bottom:8px;z-index:99999;padding:6px 9px;font:11px/1.35 "JetBrains Mono",monospace;' +
    'color:#ece7dc;background:rgba(5,5,6,.82);border:1px solid rgba(55,248,251,.35);pointer-events:none;white-space:pre';
  document.body.appendChild(el);

  let frames = 0;
  let worst = 0;
  let last = performance.now();
  let start = last;
  const secao = () => {
    const mid = innerHeight / 2;
    for (const s of document.querySelectorAll<HTMLElement>('section[id]')) {
      const r = s.getBoundingClientRect();
      if (r.top <= mid && r.bottom >= mid) return s.id;
    }
    return location.pathname;
  };
  const loop = (t: number) => {
    frames++;
    worst = Math.max(worst, t - last);
    last = t;
    if (t - start >= 500) {
      const fps = (frames * 1000) / (t - start);
      const canvas = document.querySelector<HTMLCanvasElement>('.webgl canvas');
      const dpr = canvas ? (canvas.width / Math.max(1, canvas.clientWidth)).toFixed(2) : '-';
      el.textContent = `${fps.toFixed(0)} fps · pior ${worst.toFixed(0)} ms\n${secao()} · dpr ${dpr}`;
      el.style.borderColor = fps < 30 ? 'rgba(163,36,44,.9)' : fps < 50 ? 'rgba(233,196,106,.7)' : 'rgba(55,248,251,.35)';
      frames = 0;
      worst = 0;
      start = t;
    }
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
}
