import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import { DoubleSide, PlaneGeometry, ShaderMaterial, type Mesh } from 'three';
import { cabeca, material, pontos, redondo } from '../palco/Brilhos';
import { cena } from '../palco/estado';
import { luz, luzGLSL } from '../palco/luz';

/** o meio da marca, no chão do pátio */
const [Z, CHAO] = [-2.05, -0.36];

/** O que a explosão deixa no ar: brasas que sobem e uma coluna de fumaça pintada em três tons. */
export function Brasas({ n }: { n: number }) {
  const u = useRef({ uTem: { value: 0 }, uSobe: { value: 0 } }).current;
  const coluna = useRef<Mesh>(null);
  const [g, m, plano, fumaca] = useMemo(
    () => [
      pontos(n, (i, p) => {
        const [a, r] = [Math.random() * 6.28, Math.sqrt(Math.random()) * 0.42];
        p.set(Math.cos(a) * r, 0, Math.sin(a) * r * 0.8);
        return [Math.random(), 0.5 + Math.random(), Math.random() * 6.28, i % 7 ? 0 : 1];
      }),
      material(
        /* glsl */ `${cabeca} uniform float uTem;
        void main(){
          float s=fract(uT*.16*aD.y+aD.x);
          vec3 p=position*(1.+s*.9)+vec3(sin(s*7.+aD.z)*.09*s+s*s*.22,${CHAO.toFixed(2)}+s*(.75+.5*aD.y),${Z.toFixed(2)});
          vec4 v=viewMatrix*vec4(p,1.);gl_Position=projectionMatrix*v;
          gl_PointSize=uTela.y*(.007+.012*aD.w)*(1.-s*.6)/max(.35,-v.z);
          vC=mix(vec3(1.,.72,.34),vec3(1.,.3,.07),s);
          vA=uTem*smoothstep(0.,.08,s)*smoothstep(1.,.55,s)*(.75+.25*sin(uT*9.+aD.z*4.))*1.5;
        }`,
        redondo,
        { uTem: u.uTem },
      ),
      new PlaneGeometry(1.9, 2.1).translate(0.1, 1.05, 0),
      new ShaderMaterial({
        uniforms: { ...luz, uTem: u.uTem, uSobe: u.uSobe },
        defines: { BOLAS: 13 },
        vertexShader: /* glsl */ `varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*viewMatrix*modelMatrix*vec4(position,1.);}`,
        fragmentShader: /* glsl */ `
          varying vec2 vUv;uniform float uTem,uSobe;
          ${luzGLSL}
          float sorte(float n){return fract(sin(n*91.345)*47453.5453);}
          float mancha(vec2 p){
            vec2 i=floor(p),f=p-i;f*=f*(3.-2.*f);float n=i.x+i.y*57.;
            return mix(mix(sorte(n),sorte(n+1.),f.x),mix(sorte(n+57.),sorte(n+58.),f.x),f.y)-.5;
          }
          void main(){
            vec2 q=(vUv-vec2(.4,0.))*vec2(1.9,2.1);
            // a mão que pinta treme
            vec2 t=q+vec2(mancha(q*9.),mancha(q*9.+40.))*.05+vec2(mancha(q*24.),mancha(q*24.+70.))*.018;
            vec3 c=vec3(0.);float a=0.;
            // de cima (velha, grande e rala) para baixo (nova, pequena e com fogo): cada bola cobre a anterior
            float passa=uSobe*.55,anda=fract(passa),conta=floor(passa);
            for(int i=BOLAS-1;i>=0;i--){
              float s=(float(i)+anda)/float(BOLAS),n=float(i)-conta;
              float r=.075+.3*pow(s,.75)*(.75+.5*sorte(n));
              vec2 o=vec2((sorte(n+.37)-.5)*(.1+.42*s)+.42*s*s,.02+s*1.72);
              vec2 v=(t-o)/r;float d=length(v);
              float dentro=smoothstep(1.,.965,d);
              if(dentro<.002)continue;
              // três tons de aguada, luz do lado de onde vem o sol, e o contorno
              float l=dot(v,vec2(-.62,.6))+mancha(t*7.+n)*.55;
              vec3 cor=mix(vec3(.052,.038,.038),vec3(.115,.082,.077),smoothstep(-.34,-.28,l));
              cor=mix(cor,vec3(.225,.165,.145),smoothstep(.26,.32,l));
              cor*=mix(.4,1.,smoothstep(.99,.92,d));
              cor*=.35+.8*uDia;
              // a barriga das de baixo pega o fogo
              cor+=vec3(.85,.27,.06)*smoothstep(.34,.0,s)*smoothstep(.15,-.75,v.y+mancha(t*8.+n)*.5)*(.85+.15*sin(uT*6.+n));
              float forca=dentro*smoothstep(1.,.62,s)*.97;
              c=mix(c,cor,forca);a=a+(1.-a)*forca;
            }
            if(a*uTem<.01)discard;
            gl_FragColor=vec4(sqrt(c/max(a,.001)),a*uTem);
          }`,
        transparent: true,
        depthWrite: false,
        side: DoubleSide,
      }),
    ],
    [n, u],
  );
  useFrame((_, dt) => {
    u.uTem.value = cena.agora.fumaca;
    if (!cena.reduzido) u.uSobe.value += Math.min(dt, 0.05) * 0.55;
    coluna.current!.visible = cena.aquecendo || u.uTem.value > 0.01;
  });
  return (
    <>
      <mesh ref={coluna} geometry={plano} material={fumaca} position={[0, CHAO, Z - 0.28]} frustumCulled={false} renderOrder={3} />
      <points geometry={g} material={m} frustumCulled={false} renderOrder={6} />
    </>
  );
}
