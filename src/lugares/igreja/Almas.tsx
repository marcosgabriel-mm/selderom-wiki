import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import { Vector3, type BufferAttribute } from 'three';
import { cabeca, material, pontos, redondo } from '../palco/Brilhos';
import { cena } from '../palco/estado';
import { luz } from '../palco/luz';

const RASTRO = 30;
/** As almas saem do lampião girando até a claraboia. Uma delas não sobe: vai atrás de quem está olhando. */
export function Almas({ n }: { n: number }) {
  const uAlmas = useRef({ value: 0 }).current;
  const [g, m] = useMemo(
    () => [
      pontos(n * RASTRO, (i, p) => {
        const alma = Math.floor(i / RASTRO);
        p.set(((alma * 0.618) % 1) * 6.28, (alma * 0.377) % 1, (alma * 0.731) % 1);
        return [alma / n, (i % RASTRO) / RASTRO, 0, 0];
      }),
      material(
        /* glsl */ `${cabeca} uniform float uAlmas;
        void main(){
          // uma em cada três dá a volta por fora dos pilares: é preciso virar para ver
          float roda=step(.66,fract(aD.x*17.3));
          float s=fract(uT*(.045+.03*position.z)*(1.-.45*roda)+aD.x)-aD.y*mix(.085,.036,roda);
          float k=max(s,0.);
          float abre=.02+.34*pow(k,.6)*(.45+.75*position.y);
          float ang=position.x+k*(9.+5.*position.z)+uT*.12;
          vec3 p=vec3(cos(ang)*abre,-.04+k*k*.95+k*.3,-1.2-.75*k+sin(ang)*abre*.75);
          float ang2=position.x+k*4.5+uT*.1,raio=.42+.5*position.z;
          p=mix(p,vec3(sin(ang2)*raio,-.22+k*(.7+.35*position.y),-cos(ang2)*raio),roda);
          p.x+=sin(uT*.9+aD.x*40.+aD.y*2.)*.012;
          vec4 v=viewMatrix*vec4(p,1.);gl_Position=projectionMatrix*v;
          float cauda=1.-aD.y;
          gl_PointSize=uTela.y*.038*(.3+.7*cauda)*(.6+position.z*.7)/max(.35,-v.z);
          vC=mix(vec3(.22,.85,.95),vec3(.8,1.,1.),cauda*cauda);
          vA=uAlmas*step(0.,s)*smoothstep(0.,.05,s)*smoothstep(1.,.75,s)*cauda*cauda*.3;
        }`,
        redondo,
        { uAlmas },
      ),
    ],
    [n, uAlmas],
  );

  // a que fica: um fio de pontos que corre atrás da mão
  const N = 26;
  const { fio, mFio } = useMemo(
    () => ({
      fio: pontos(N, (i, p) => {
        p.set(0, 0, -1.1);
        return [i / N, 0, 0, 0];
      }),
      mFio: material(
        /* glsl */ `${cabeca} uniform float uAlmas;
        void main(){
          vec4 v=viewMatrix*vec4(position,1.);gl_Position=projectionMatrix*v;
          float c=1.-aD.x;gl_PointSize=uTela.y*.075*(.25+.75*c)/max(.35,-v.z);
          vC=mix(vec3(.3,.9,1.),vec3(1.,.98,.92),c);vA=uAlmas*c*c*(.85+.15*sin(uT*3.));
        }`,
        redondo,
        { uAlmas },
      ),
    }),
    [uAlmas],
  );
  const alvo = useMemo(() => new Vector3(), []);
  useFrame((_, dt) => {
    uAlmas.value = cena.agora.almas;
    if (uAlmas.value < 0.01) return;
    const a = fio.getAttribute('position') as BufferAttribute;
    const p = a.array as Float32Array;
    const t = luz.uT.value;
    alvo.copy(luz.uMaoEm.value);
    alvo.x += Math.sin(t * 1.9) * 0.035;
    alvo.y += Math.cos(t * 1.4) * 0.03;
    const k = Math.min(1, dt * 3.2);
    for (let i = 0; i < 3; i++) p[i] += (alvo.getComponent(i) - p[i]) * k;
    const segue = Math.min(1, dt * 26);
    for (let i = N - 1; i > 0; i--) for (let e = 0; e < 3; e++) p[i * 3 + e] += (p[i * 3 - 3 + e] - p[i * 3 + e]) * segue;
    a.needsUpdate = true;
  });
  return (
    <>
      <points geometry={g} material={m} frustumCulled={false} renderOrder={7} />
      <points geometry={fio} material={mFio} frustumCulled={false} renderOrder={9} />
    </>
  );
}
