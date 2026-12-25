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
  uTela: { value: new Vector2(1440, 900) },
};
export type Luz = typeof luz;

export const luzGLSL = /* glsl */ `
uniform float uT,uDia,uLua,uNevoa,uMao,uBrilho;
uniform vec3 uMaoEm,uBrilhoEm,uBrilhoCor;
const vec3 VELA=vec3(1.0,.74,.42);
/** alcance de uma luz pequena: cheia por perto, morre em volta de r */
float alcance(vec3 a,vec3 b,float r){float d=length(a-b)/r;return 1.0/(1.0+d*d*3.2)*smoothstep(2.6,.4,d);}
`;
