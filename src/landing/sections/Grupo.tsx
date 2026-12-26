import { useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import { quadroDe } from '../../artes/dados';
import { mover, Quadro } from '../../artes/Quadro';
import { music } from '../../lib/audio';
import { extenso, maiuscula } from '../../lib/extenso';
import { personagens } from '../data';
import { live } from '../store';

const QUADRO = quadroDe('sorvine');
const ATIVOS = personagens.filter((p) => p.status === 'ativo').length;
/** telas de rolagem com o quadro preso */
const TELAS = 2.6;

const suave = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/**
 * O grupo inteiro, depois do último jogador. A cor dele vira noite, Resonance surge por trás e os dois trios sobem.
 * No fim o próprio quadro encolhe até o traço da sessão em que o último jogador chegou (`.progresso-noite`, em Progress.tsx).
 */
export function Grupo() {
  const secao = useRef<HTMLElement>(null);
  const palco = useRef<HTMLDivElement>(null);
  const quadro = useRef<HTMLDivElement>(null);
  const texto = useRef<HTMLDivElement>(null);
  const ultimo = personagens[personagens.length - 1];

  useEffect(() => {
    // guardados aqui: ao sair da página o React solta as refs antes de parar este laço
    const el = secao.current!;
    const tela = palco.current!;
    const pintura = quadro.current!;
    const letras = texto.current!;
    const prog = document.getElementById('progresso')!;
    const nt = prog.querySelector<HTMLElement>('.progresso-noite')!;
    const alvo = prog.querySelector<HTMLElement>(`.tick[data-s="${ultimo.primeiraSessao}"]`);
    const m = { x: 0, y: 0, p: -1, encolheu: 0, visto: false, noite: false };
    let raf = 0;
    const loop = () => {
      raf = requestAnimationFrame(loop);
      const vh = innerHeight;
      const r = el.getBoundingClientRect();
      const perto = r.top <= 0.5 && r.bottom > 0;
      if (perto !== m.visto) {
        m.visto = perto;
        tela.style.visibility = perto ? 'visible' : 'hidden';
      }
      if (perto) {
        const p = Math.min(1, -r.top / Math.max(1, r.height - vh));
        // no fim o quadro para no lugar: é a mesma imagem que vai encolher
        const solto = live.reducedMotion ? 0 : 1 - suave(0.86, 0.97, p);
        m.x += (live.mouse.x * solto - m.x) * 0.07;
        m.y += (live.mouse.y * solto - m.y) * 0.07;
        if (p > 0.985) m.x = m.y = 0;
        mover(pintura, QUADRO, m.x, m.y, Math.min(1, p / 0.86));
        const t = suave(0.6, 0.72, p) * (1 - suave(0.9, 0.98, p));
        letras.style.opacity = t.toFixed(3);
        letras.style.transform = `translate3d(0,${((1 - suave(0.6, 0.74, p)) * 4).toFixed(2)}vh,0)`;
        letras.inert = t < 0.5;
        if (m.p >= 0 && m.p < 0.4 && p >= 0.4) music.grupo();
        m.p = p;
      }
      // o quadro encolhe como câmera recuando, até o traço na linha do tempo
      const d = vh - r.bottom;
      const noite = d > 0 && d <= vh * 3;
      if (!noite) {
        if (m.noite) nt.style.opacity = '0';
        m.noite = false;
        tela.style.opacity = d > 0 ? '0' : '1';
        return;
      }
      m.noite = true;
      tela.style.opacity = '0';
      const pr = prog.getBoundingClientRect();
      // posição do traço sem o transform da animação de entrada (offset* ignora transform)
      const base = (alvo?.offsetParent as HTMLElement | null)?.getBoundingClientRect() ?? pr;
      const tx = alvo ? base.left + alvo.offsetLeft : innerWidth / 2;
      const ty = alvo ? base.top + alvo.offsetTop : pr.top + vh * 0.4;
      const tw = alvo ? Math.max(2, alvo.offsetWidth) : 2;
      const th = alvo ? Math.max(2, alvo.offsetHeight) : 2;
      // termina quando o traço está a 62% da altura da tela
      const k = Math.min(1, d / Math.max(1, ty - pr.top + vh * 0.38));
      const e = k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
      const w = innerWidth * Math.pow(tw / innerWidth, e);
      const h = vh * Math.pow(th / vh, e);
      const fx = (innerWidth - w) / Math.max(1, innerWidth - tw);
      const fy = (vh - h) / Math.max(1, vh - th);
      nt.style.opacity = k >= 1 ? '0' : '1';
      nt.style.transform = `translate(${(tx * fx).toFixed(2)}px, ${(ty * fy).toFixed(2)}px) scale(${(w / innerWidth).toFixed(5)}, ${(h / vh).toFixed(5)})`;
      nt.style.setProperty('--acento', Math.pow(e, 3).toFixed(3));
      if (m.encolheu < 0.08 && k >= 0.08) music.fios();
      m.encolheu = k;
    };
    loop();
    return () => cancelAnimationFrame(raf);
  }, [ultimo]);

  return (
    <section id="grupo" className="grupo" ref={secao} style={{ height: `${TELAS * 100 + 100}vh`, ['--pc' as string]: ultimo.cor }}>
      <div className="grupo-palco" ref={palco}>
        <Quadro q={QUADRO} ref={quadro} />
        <div className="grupo-texto" ref={texto}>
          <div>
            <p className="eyebrow">{QUADRO.rotulo}</p>
            <p>{maiuscula(extenso(ATIVOS))} nomes ainda respondem. Atrás deles, a segunda nota.</p>
          </div>
          <h2>{QUADRO.titulo}</h2>
          <Link className="btn btn-ghost" to="/artes">
            Ver os quadros
          </Link>
        </div>
      </div>
    </section>
  );
}
