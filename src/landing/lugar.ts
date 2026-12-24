/**
 * Onde a pessoa estava na landing. Quem sai para o mapa, o wiki ou a linha do tempo e volta (pelo ícone,
 * pelo botão ou pelo navegador) cai no mesmo ponto, e não no topo. Guarda a seção e o quanto dela já
 * passou, não o pixel: assim sobrevive a girar o celular ou mudar o tamanho da janela.
 */
const CHAVE = 'selderom:lugar';
interface Lugar {
  id: string;
  parte: number;
}

function ler(): Lugar | null {
  try {
    const l = JSON.parse(sessionStorage.getItem(CHAVE) ?? 'null') as Lugar | null;
    return l && typeof l.id === 'string' && Number.isFinite(l.parte) ? l : null;
  } catch {
    return null;
  }
}
/** há um ponto guardado que não seja o próprio topo? */
export function temLugar() {
  const l = ler();
  return !!l && (l.id !== 'hero' || l.parte > 0.02);
}

function anotar() {
  for (const s of document.querySelectorAll<HTMLElement>('.landing section[id]')) {
    const r = s.getBoundingClientRect();
    if (r.top > 1 || r.bottom <= 1) continue;
    sessionStorage.setItem(CHAVE, JSON.stringify({ id: s.id, parte: -r.top / r.height } satisfies Lugar));
    return;
  }
}
/** anota quando a rolagem sossega e no clique, antes de o link trocar a página */
export function vigiarLugar() {
  let relogio = 0;
  const rolou = () => {
    clearTimeout(relogio);
    relogio = window.setTimeout(anotar, 160);
  };
  addEventListener('scroll', rolou, { passive: true });
  document.addEventListener('click', anotar, true);
  return () => {
    clearTimeout(relogio);
    removeEventListener('scroll', rolou);
    document.removeEventListener('click', anotar, true);
  };
}

/** leva ao ponto guardado e segura ali enquanto a página termina de crescer, até a pessoa mexer */
export function voltarAoLugar(ir: (y: number) => void) {
  const l = ler();
  const alvo = l && document.getElementById(l.id);
  if (!l || !alvo) return () => undefined;
  const leva = () => {
    const r = alvo.getBoundingClientRect();
    ir(Math.round(r.top + scrollY + l.parte * r.height));
  };
  leva();
  const olho = new ResizeObserver(leva);
  olho.observe(document.body);
  const gestos = ['wheel', 'touchstart', 'keydown', 'pointerdown'] as const;
  const solta = () => {
    olho.disconnect();
    clearTimeout(relogio);
    gestos.forEach((g) => removeEventListener(g, solta));
  };
  const relogio = window.setTimeout(solta, 2500);
  gestos.forEach((g) => addEventListener(g, solta, { passive: true }));
  return solta;
}
