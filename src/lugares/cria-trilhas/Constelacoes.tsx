import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import { AdditiveBlending, BufferAttribute, BufferGeometry, DoubleSide, ShaderMaterial, Vector3, type Group } from 'three';
import { cabeca, pontos, redondo, material } from '../palco/Brilhos';
import { cena } from '../palco/estado';
import { luz, luzGLSL } from '../palco/luz';
import { noMundo, QUARTO, type Sala } from '../palco/sala';
import { LEAO, MORCEGO, por } from './astros';

const LONGE = 2.35;
/** o leão é a maior, o morcego a menor. Na pintura: meio e tamanho, em px; em pé, tudo mais junto do meio */
const RISCOS = [
  [612, 372, 320],
  [962, 345, 180],
] as const;

/** S013: o que estava riscado nos papéis do doutor, solto no ar por cima da roda. A luz de quem visita acende os riscos. */
export function Constelacoes({ sala, emPe }: { sala: Sala; emPe: boolean }) {
  const grupo = useRef<Group>(null);
  const { linhas, mLinhas, estrelas, mEstrelas } = useMemo(() => {
    const [[lx, ly, lt], [mx, my, mt]] = RISCOS;
    const k = emPe ? 0.5 : 1;
    // y do desenho é para cima, o da pintura é para baixo
    const todos = [...por(LEAO, (lx - 768) * k + (emPe ? 18 : 0), -ly - (emPe ? 75 : 0), lt * (emPe ? 0.62 : 1)), ...por(MORCEGO, (mx - 768) * k, -my - (emPe ? 80 : 0), mt * (emPe ? 0.62 : 1))];
    const ponto = (x: number, y: number) => noMundo(768 + x, -y, LONGE, new Vector3(), sala.arte);
    const n = todos.length * 4;
    const [de, ate, dado] = [new Float32Array(n * 3), new Float32Array(n * 3), new Float32Array(n * 3)];
    const indice: number[] = [];
    todos.forEach(([ax, ay, bx, by], i) => {
      const [a, b] = [ponto(ax, ay), ponto(bx, by)];
      for (let v = 0; v < 4; v++) {
        a.toArray(de, (i * 4 + v) * 3);
        b.toArray(ate, (i * 4 + v) * 3);
        dado.set([v & 1 ? 1 : -1, v >> 1, i / todos.length], (i * 4 + v) * 3);
      }
      indice.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 1, i * 4 + 3, i * 4 + 2);
    });
    const linhas = new BufferGeometry();
    linhas.setAttribute('position', new BufferAttribute(de, 3));
    linhas.setAttribute('aAte', new BufferAttribute(ate, 3));
    linhas.setAttribute('aD', new BufferAttribute(dado, 3));
    linhas.setIndex(indice);
    const uTem = { value: 0 };
    const mLinhas = new ShaderMaterial({
      vertexShader: /* glsl */ `
      attribute vec3 aAte,aD;uniform vec2 uTela;uniform float uTem;varying float vS;varying float vA;
      ${luzGLSL}
      void main(){
        mat4 pv=projectionMatrix*modelViewMatrix;
        vec4 a=pv*vec4(position,1.),b=pv*vec4(aAte,1.);
        vec2 A=a.xy/a.w*uTela,B=b.xy/b.w*uTela,dir=normalize(B-A);
        float falta=min(.2,uTela.y*.016/max(1.,length(B-A)));
        float t=mix(falta,1.-falta,aD.y);
        vec3 p=(modelMatrix*vec4(mix(position,aAte,t),1.)).xyz;
        vec2 q=mix(A,B,t)+vec2(-dir.y,dir.x)*aD.x*uTela.y*.0034;
        vS=aD.x;
        // os riscos se fazem um depois do outro
        vA=smoothstep(aD.z*.6,aD.z*.6+.4,uTem)*(.55+1.1*alcance(uMaoEm,p,.5)*uMao);
        gl_Position=vec4(q/uTela,0.,1.);
      }`,
      fragmentShader: 'varying float vS;varying float vA;void main(){gl_FragColor=vec4(vec3(1.,.84,.56)*vA*smoothstep(1.,.2,abs(vS)),1.);}',
      uniforms: { ...luz, uTem },
      side: DoubleSide,
      transparent: true,
      depthTest: false,
      depthWrite: false,
      blending: AdditiveBlending,
    });
    const nos = [...new Map(todos.flatMap(([a, b, c, d]) => [[a, b], [c, d]]).map((p) => [p.map((v) => v.toFixed(1)).join(), p])).values()];
    const estrelas = pontos(nos.length, (i, p) => {
      p.copy(ponto(nos[i][0], nos[i][1]));
      return [i * 1.7, 0.7 + ((i * 0.37) % 1) * 0.8, i / nos.length, 0];
    });
    const mEstrelas = material(
      /* glsl */ `${cabeca} uniform float uTem;
      void main(){
        vec4 w=modelMatrix*vec4(position,1.),v=viewMatrix*w;gl_Position=projectionMatrix*v;
        gl_PointSize=uTela.y*.05*aD.y/max(.4,-v.z);
        vC=vec3(1.,.93,.8);
        vA=smoothstep(aD.z*.6,aD.z*.6+.3,uTem)*(.6+.12*sin(uT*1.6*aD.y+aD.x)+.9*alcance(uMaoEm,w.xyz,.45)*uMao);
      }`,
      redondo,
      { uTem },
    );
    mEstrelas.depthTest = false;
    return { linhas, mLinhas, estrelas, mEstrelas };
  }, [sala, emPe]);
  useFrame(() => {
    const tem = cena.agora.papeis;
    mLinhas.uniforms.uTem.value = tem;
    grupo.current!.visible = tem > 0.01 || cena.aquecendo;
  });
  return (
    <group ref={grupo} rotation-y={-3 * QUARTO}>
      <mesh geometry={linhas} material={mLinhas} frustumCulled={false} renderOrder={3} />
      <points geometry={estrelas} material={mEstrelas} frustumCulled={false} renderOrder={3} />
    </group>
  );
}
