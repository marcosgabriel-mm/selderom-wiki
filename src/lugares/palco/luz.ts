import { Vector2, Vector3 } from 'three';

/** Uniformes comuns: a mesma luz cai na parede, no vulto e na poeira. */
export const luz = {
  uT: { value: 0 },
  uDia: { value: 1 },
  uLua: { value: 0 },
  uNevoa: { value: 0 },
  uMao: { value: 0 },
  uMaoEm: { value: new Vector3(0, 0, -1) },
  uBrilho: { value: 0 },
  uBrilhoEm: { value: new Vector3(0, -0.1, -1.1) },
  uBrilhoCor: { value: new Vector3() },
  /** o sol que entra pelo vitral quando a chapa abre */
  uSol: { value: 0 },
  /** 1 quando a sala está na cena da chapa: nenhuma claridade entra por cima */
  uTampa: { value: 0 },
  uSolEm: { value: new Vector3(2.3, 0.3, 0) },
  /** a casa com luz própria: quanto brilham os lampiões das paredes, e cada um dos sete do lustre */
  uLampioes: { value: 0 },
  uLustre: { value: [0, 0, 0, 0, 0, 0, 0] },
  uTela: { value: new Vector2(1440, 900) },
};
export type Luz = typeof luz;

export const luzGLSL = /* glsl */ `
uniform float uT,uDia,uLua,uNevoa,uMao,uBrilho,uSol,uTampa,uLampioes,uLustre[7];
uniform vec3 uSolEm,uMaoEm,uBrilhoEm,uBrilhoCor;
const vec3 VELA=vec3(1.0,.74,.42);
/** alcance de uma luz pequena: cheia por perto, morre em volta de r */
float alcance(vec3 a,vec3 b,float r){float d=length(a-b)/r;return 1.0/(1.0+d*d*3.2)*smoothstep(2.6,.4,d);}
/** o sol do vitral se espalha a partir do vidro: quanto mais aberto, mais longe chega */
const vec3 OURO=vec3(1.,.83,.57);
float lustre(){return (uLustre[0]+uLustre[1]+uLustre[2]+uLustre[3]+uLustre[4]+uLustre[5]+uLustre[6])/7.;}
float solar(vec3 p){return uSol*smoothstep(uSol*6.6,uSol*6.6-5.8,distance(p,uSolEm));}
`;

/**
 * Só no fragment shader. A luz desce em degraus de borda limpa, como em Wind Waker; o desenho por baixo continua inteiro.
 * O degrau arredonda para baixo, e o 1.35 devolve a luz que ele comeu.
 */
export const degrausGLSL = /* glsl */ `
float degraus(float v){
  float y=sqrt(max(v,0.))*5.,d=clamp(fwidth(y)*1.2,.015,.5);
  float q=(floor(y)+smoothstep(1.-d,1.,fract(y)))/5.;
  return q*q*1.35;
}
/** cada pedra tem um lado aceso e um lado na sombra */
float meia(float v){return mix(.22,.92,smoothstep(.42,.5,v));}
`;
