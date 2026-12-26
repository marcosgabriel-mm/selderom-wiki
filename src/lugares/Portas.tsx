import { useEffect, useState } from 'react';
import type { Casa } from './casas';

const TABUAS = [0, 78, 160, 236, 322, 408];
const RAIOS = Array.from({ length: 13 }, (_, i) => (i / 12 + 0.5) * Math.PI);
/** a roda do dirigível: oito raios e dezesseis runas, metade em cada folha */
const RODA = Array.from({ length: 9 }, (_, i) => i * 22.5);
/** a estrela de oito pontas entalhada nas portas da biblioteca: de cima até embaixo, pelo lado esquerdo */
const ESTRELA = Array.from({ length: 9 }, (_, i) => {
  const [a, r] = [(i * Math.PI) / 8, i % 2 ? 44 : i % 4 ? 112 : 170];
  return `${(-Math.sin(a) * r).toFixed(1)} ${(-Math.cos(a) * r).toFixed(1)}`;
});

/** a coroa de louros das portas do palácio: um ramo em cada folha, aberta em cima e amarrada embaixo */
const LOURO = Array.from({ length: 9 }, (_, i) => 16 + i * 17);

/** Uma folha da porta. O sol entalhado fica metade em cada uma e se parte quando elas abrem. */
function Folha({ lado, selo }: { lado: 'esq' | 'dir'; selo: Casa['selo'] }) {
  return (
    <div className={`lg-folha is-${lado}`}>
      <svg viewBox="0 0 500 1000" preserveAspectRatio="xMaxYMid slice" aria-hidden>
        <rect width="500" height="1000" className="pt-fundo" />
        {TABUAS.map((x, i) => (
          <g key={x}>
            <rect x={x} width={(TABUAS[i + 1] ?? 500) - x} height="1000" className={i % 2 ? 'pt-tabua' : 'pt-tabua is-b'} />
            <path d={`M${x} 0C${x + 3} 260 ${x - 3} 540 ${x + 1} 1000`} className="pt-fresta" />
            <path d={`M${x + 24} ${90 + i * 37}c8 90 -7 170 4 ${240 + i * 21}M${x + 50} ${520 - i * 22}c-7 120 6 200 -2 330`} className="pt-veio" />
          </g>
        ))}
        {[236, 742].map((y) => (
          <g key={y}>
            <path d={`M0 ${y - 26}H400q34 0 58 26q-24 26 -58 26H0Z`} className="pt-ferro" />
            {[60, 160, 260, 360].map((x) => (
              <circle key={x} cx={x} cy={y} r="7" className="pt-cravo" />
            ))}
          </g>
        ))}
        <g transform="translate(500 470)">
          <circle r="196" className="pt-disco" />
          <circle r="178" className="pt-linha" />
          {selo === 'leme' && (
            <>
              <circle r="122" className="pt-linha" />
              {RODA.map((g, i) => (
                <g key={g} transform={`rotate(${-g})`}>
                  {i % 2 === 0 && <path d="M-7 -70L-5 -122H5L7 -70Z" className="pt-raio" />}
                  <path d="M0 -166L9 -150L0 -134L-9 -150Z" className="pt-raio" />
                </g>
              ))}
            </>
          )}
          {RAIOS.map((a, i) => {
            if (selo !== 'sol' && selo !== 'nascente') return null;
            // o sol nascente só tem os raios de cima; embaixo dele, a linha da terra
            if (selo === 'nascente' && Math.sin(a) > -0.05) return null;
            const longe = i % 2 ? 150 : 172;
            const [s, c] = [Math.sin(a), Math.cos(a)];
            const p = (r: number, desvio: number) => `${(c * r - s * desvio).toFixed(1)} ${(s * r + c * desvio).toFixed(1)}`;
            return <path key={a} d={`M${p(84, -11)}L${p(longe, 0)}L${p(84, 11)}Z`} className="pt-raio" />;
          })}
          {selo === 'estrela' && (
            <>
              <circle r="126" className="pt-linha" />
              <path d={`M${ESTRELA.join('L')}Z`} className="pt-raio" />
              {[1, 3, 5, 7].map((i) => (
                <circle key={i} cx={-Math.sin((i * Math.PI) / 8) * 126} cy={-Math.cos((i * Math.PI) / 8) * 126} r="7" className="pt-cravo" />
              ))}
            </>
          )}
          {selo === 'louro' && (
            <>
              <path d="M0 126A126 126 0 0 1 -72 -103" className="pt-linha" />
              {LOURO.map((g) => (
                <g key={g} transform={`rotate(${g}) translate(0 126)`}>
                  <path d="M0 -4C-14 -22 -34 -30 -50 -22C-40 -6 -20 4 0 -4Z" className="pt-raio" />
                  <path d="M0 4C-14 24 -32 36 -50 32C-44 14 -24 0 0 4Z" className="pt-raio" />
                </g>
              ))}
              <path d="M0 116L-16 126L0 136Z" className="pt-ferro" />
              <path d="M0 -52L-13 -16H-46L-20 6L-30 44L0 22Z" className="pt-raio" />
            </>
          )}
          {selo === 'cordas' && (
            // as cinco cordas da porta de Vesirion, duas e meia em cada folha, e o ouvido do violino
            <>
              <path d="M0 -150C-62 -150 -104 -112 -104 -66C-104 -40 -84 -34 -72 -14C-62 4 -70 22 -88 34C-112 50 -122 74 -122 98C-122 134 -78 156 0 156V144C-70 144 -110 126 -110 98C-110 78 -100 58 -80 44C-56 28 -48 4 -60 -20C-72 -42 -92 -44 -92 -68C-92 -104 -56 -138 0 -138Z" className="pt-raio" />
              <path d="M-54 14a8 8 0 1 0 -7 13c12 -2 6 34 0 52a9 9 0 1 0 -12 9c18 4 20 -24 22 -42c2 -14 5 -28 -3 -32Z" className="pt-ferro" />
              {[0, 17, 34].map((x) => (
                <path key={x} d={`M${-x} -128V126`} className="pt-raio" />
              ))}
              <path d="M0 118H-44L-52 134H0Z" className="pt-raio" />
            </>
          )}
          {selo === 'frasco' && (
            // o balão da alquimista: vidro, rolha e a poção até a metade, com três bolhas
            <>
              <path d="M0 -146H-24V-124H0Z" className="pt-ferro" />
              <path d="M0 -118H-18V-50C-68 -34 -104 6 -104 54A104 104 0 0 0 0 158V144A90 90 0 0 1 -90 54C-90 12 -56 -26 -4 -38V-118Z" className="pt-raio" />
              <path d="M0 52C-26 40 -52 64 -80 50A80 80 0 0 0 0 134Z" className="pt-ferro" />
              {[[-34, 26, 9], [-14, -4, 6], [-56, 6, 5]].map(([x, y, r]) => (
                <circle key={x} cx={x} cy={y} r={r} className="pt-cravo" />
              ))}
            </>
          )}
          {selo === 'rio' && (
            // o arco da ponte, a corrente embaixo dela e meio barco em cada folha
            <>
              <path d="M-170 -40C-120 -92 -60 -112 0 -112V-86C-46 -86 -92 -66 -122 -24H-170Z" className="pt-raio" />
              <path d="M-170 -58C-120 -110 -60 -130 0 -130" className="pt-linha" />
              <path d="M0 14H-44L-66 -4L-48 44H0Z" className="pt-raio" />
              <path d="M0 -62C-12 -44 -16 -32 -12 -22Q-8 -12 0 -12Z" className="pt-raio" />
              {[70, 102, 134].map((y, i) => (
                <path key={y} d={`M0 ${y}q-18 -14 -36 0t-36 0t-36 0${i < 2 ? 't-36 0' : ''}`} className="pt-linha" />
              ))}
            </>
          )}
          {selo === 'grade' ? (
            // a grade do portão: três barras e meia em cada folha, com os dentes para baixo
            <>
              {[-44, 26, 96].map((y) => (
                <path key={y} d={`M${-Math.sqrt(168 ** 2 - y ** 2).toFixed(1)} ${y - 7}H0V${y + 7}H${-Math.sqrt(168 ** 2 - (y + 7) ** 2).toFixed(1)}Z`} className="pt-raio" />
              ))}
              {[0, 46, 92, 138].map((x) => (
                <path key={x} d={`M${-x - 7} ${-Math.sqrt(172 ** 2 - x ** 2).toFixed(1)}V118L${-x} 142L${-x + 7} 118V${-Math.sqrt(172 ** 2 - x ** 2).toFixed(1)}Z`} className="pt-raio" />
              ))}
            </>
          ) : (
            selo !== 'estrela' &&
            selo !== 'louro' &&
            selo !== 'frasco' &&
            selo !== 'cordas' &&
            selo !== 'rio' && (
              <>
                <circle r="74" className="pt-ferro" />
                <circle r="52" className="pt-linha" />
              </>
            )
          )}
          {selo === 'nascente' && (
            <>
              <path d="M-178 2A178 178 0 0 0 0 178V2Z" className="pt-disco" />
              {[2, 42, 82].map((y) => (
                <path key={y} d={`M${-Math.sqrt(178 ** 2 - y ** 2)} ${y}H0`} className="pt-raio" />
              ))}
            </>
          )}
        </g>
        <g transform="translate(452 700)">
          <circle r="17" className="pt-ferro" />
          <circle cy="34" r="31" className="pt-argola" />
        </g>
      </svg>
    </div>
  );
}

/** As portas do lugar: fechadas enquanto a sala se ergue, abrem quando há o que ver. */
export function Portas({ aberta, nome, selo }: { aberta: boolean; nome: string; selo: Casa['selo'] }) {
  const [saiu, setSaiu] = useState(false);
  useEffect(() => {
    if (!aberta) return;
    const t = setTimeout(() => setSaiu(true), 2600);
    return () => clearTimeout(t);
  }, [aberta]);
  if (saiu) return null;
  return (
    <div className={`lg-portas${aberta ? ' is-aberta' : ''}`} role="status" aria-label={aberta ? undefined : `Abrindo ${nome}`}>
      <i className="lg-luzporta" />
      <Folha lado="esq" selo={selo} />
      <Folha lado="dir" selo={selo} />
      <i className="lg-fresta" />
    </div>
  );
}
