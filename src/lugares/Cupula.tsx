import { useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { sound } from '../lib/audio';
import type { Lugar } from './dados';

const LAMINAS = 12;

function Laminas({ de }: { de: number }) {
  return Array.from({ length: LAMINAS }, (_, i) => (
    <g key={i} transform={`rotate(${((i + de) * 360) / LAMINAS})`}>
      <g className="lg-lamina">
        <path d="M0 -120H130V120H0Z" fill="url(#lg-metal)" />
        <path d="M0 -120V120" className="lg-fio" />
        <circle cx="12" cy="-78" r="2.4" className="lg-rebite" />
      </g>
    </g>
  ));
}

/** O filtro de vidro e a chapa que o cobre. Aberta, a luz desce até as palavras e queima o que é madeira. */
export function Cupula({ base, c }: { base: string; c: NonNullable<Lugar['cupula']> }) {
  const [aberta, setAberta] = useState(false);
  const [queimou, setQueimou] = useState(false);
  const caixa = useRef<HTMLElement>(null);
  const iris = useRef<HTMLButtonElement>(null);
  const lenha = useRef<HTMLElement>(null);
  const [feixe, setFeixe] = useState<CSSProperties>({});

  // o feixe sai do vidro e acaba nas palavras, onde quer que elas estejam na tela
  useLayoutEffect(() => {
    const el = caixa.current!;
    const medir = () => {
      const [k, a, b] = [el, iris.current!, lenha.current!].map((x) => x.getBoundingClientRect());
      const de = { x: a.left + a.width / 2 - k.left, y: a.top + a.height / 2 - k.top };
      const [dx, dy] = [b.left + b.width / 2 - k.left - de.x, b.top + b.height / 2 - k.top - de.y];
      setFeixe({ left: de.x, top: de.y, width: Math.hypot(dx, dy), '--ang': `${Math.atan2(dy, dx)}rad`, '--boca': `${a.width * 0.42}px`, '--ponta': `${b.width * 0.62}px` } as CSSProperties);
    };
    medir();
    const olho = new ResizeObserver(medir);
    olho.observe(el);
    document.fonts.ready.then(medir);
    return () => olho.disconnect();
  }, []);

  const mexer = () => {
    sound.chapa(aberta);
    setAberta(!aberta);
    if (!aberta) setQueimou(true);
  };
  const [antes, depois] = c.texto.split(c.queima);

  return (
    <section className={`lg-cupula${aberta ? ' is-aberta' : ''}`} ref={caixa} aria-labelledby="lg-cupula">
      <div className="lg-cupula-arte" style={{ '--cx': `${c.centro[0]}%`, '--cy': `${c.centro[1]}%` } as CSSProperties}>
        <img src={`${base}/${c.arte}.webp`} alt="Salão de arcos altos com uma janela redonda de vidro no fundo, por onde o sol entra" loading="lazy" decoding="async" />
        <i className="lg-cupula-noite" />
        <button type="button" className="lg-iris" ref={iris} onClick={mexer} aria-pressed={aberta} aria-label={aberta ? 'Fechar a chapa de metal' : 'Abrir a chapa de metal'}>
          <svg viewBox="-110 -110 220 220" aria-hidden>
            <defs>
              <clipPath id="lg-iris">
                <circle r="96" />
              </clipPath>
              <clipPath id="lg-metade">
                <rect x="0" y="-110" width="110" height="220" />
              </clipPath>
              <linearGradient id="lg-metal" x1="0" x2="1">
                <stop offset="0" stopColor="#5b5650" />
                <stop offset="0.06" stopColor="#2b2927" />
                <stop offset="1" stopColor="#141314" />
              </linearGradient>
            </defs>
            <g clipPath="url(#lg-iris)">
              {/* cada lâmina passa por cima da anterior, e a última por baixo da primeira: a volta se fecha com uma segunda pilha na metade direita */}
              <Laminas de={0} />
              <g clipPath="url(#lg-metade)">
                <Laminas de={LAMINAS / 2} />
              </g>
            </g>
            <circle r="100" className="lg-aro" />
            {Array.from({ length: LAMINAS }, (_, i) => (
              <circle key={i} r="2.4" cx={100 * Math.cos((i * 2 * Math.PI) / LAMINAS)} cy={100 * Math.sin((i * 2 * Math.PI) / LAMINAS)} className="lg-cravo" />
            ))}
          </svg>
        </button>
      </div>
      <i className="lg-feixe" style={feixe} aria-hidden>
        <b />
      </i>
      <div className="lg-cupula-texto">
        <h2 id="lg-cupula">{c.titulo}</h2>
        <p>
          {antes}
          <em className={`lg-lenha${queimou ? ' is-queimada' : ''}`} ref={lenha}>
            {c.queima}
          </em>
          {depois}
        </p>
        <button type="button" className="btn" onClick={mexer}>
          {aberta ? 'Fechar a chapa' : 'Abrir a chapa'}
        </button>
        <p className="lg-fecho">{c.fecho}</p>
      </div>
    </section>
  );
}
