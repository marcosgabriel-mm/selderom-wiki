import { useFrame, type ThreeEvent } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import {
  DoubleSide,
  Group,
  MeshDepthMaterial,
  MeshLambertMaterial,
  RGBADepthPacking,
  Vector2,
  type WebGLProgramParametersWithUniforms,
} from 'three';
import { LARGURA, type PlantaViva } from '../planta';
import type { Acervo } from './acervo';
import { medidas, type Assado } from './assar';
import { COMUM, ROLO, rolo, SOBRA, type Uniformes } from './glsl';

const VERTICE_CABECA = /* glsl */ `
attribute float aAlt;
varying vec2 vFolha;
varying float vAlt, vS, vOnda;
${COMUM}
${ROLO}
`;
const VERTICE_POS = /* glsl */ `
vec3 transformed = pFolha + vec3(0.0, aAlt * subiu, 0.0) * plano;
`;
const VERTICE_NOR = /* glsl */ `
vec3 nFolha; float sFolha;
vec3 pFolha = enrola(position.xz, nFolha, sFolha);
float oFolha = onda(position.xz);
float subiu = assenta(oFolha);
float plano = smoothstep(0.02, -0.3, sFolha);
vFolha = position.xz; vS = sFolha; vOnda = oFolha; vAlt = aAlt * subiu * plano;
vec3 objectNormal = nFolha;
`;

function remendo(shader: WebGLProgramParametersWithUniforms, assado: Assado, u: Uniformes, cidade: boolean) {
  Object.assign(shader.uniforms, u, {
    uPlana: { value: assado.plana },
    uErguida: { value: assado.erguida },
    uRelevo: { value: assado.relevo },
    uCidade: { value: cidade ? 1 : 0 },
    uCota: { value: cidade ? 0.045 : 0.062 },
  });
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', `#include <common>\n${VERTICE_CABECA}`)
    .replace('#include <beginnormal_vertex>', VERTICE_NOR)
    .replace('#include <begin_vertex>', VERTICE_POS);
  shader.fragmentShader = shader.fragmentShader
    .replace(
      '#include <common>',
      /* glsl */ `#include <common>
uniform sampler2D uPlana, uErguida, uRelevo;
uniform float uCidade, uCota;
varying vec2 vFolha;
varying float vAlt, vS, vOnda;
${COMUM}
float gAgua = 0.0, gSobe = 0.0, gLua = 1.0;`,
    )
    .replace(
      '#include <map_fragment>',
      /* glsl */ `
vec2 uvF = vFolha / (2.0 * uMetade) + 0.5;
vec4 plana = texture2D(uPlana, uvF);
if (plana.a < 0.5) discard;
vec4 alta = texture2D(uErguida, uvF);
vec4 rel = texture2D(uRelevo, uvF);
gSobe = smoothstep(0.05, 0.7, vOnda);
gAgua = alta.a * gSobe;
gLua = mix(1.0, rel.a, gSobe);
vec3 cor = mix(plana.rgb * plana.rgb, alta.rgb * alta.rgb, gSobe) * mix(1.0, rel.b, gSobe);
if (!gl_FrontFacing) cor = vec3(0.46, 0.35, 0.21) * (0.7 + 0.5 * plana.g);
float corteF = uAbre * (uMetade.x - ${SOBRA.toFixed(3)});
cor *= 0.35 + 0.65 * smoothstep(0.0, 0.55, abs(corteF - abs(vFolha.x)) + step(0.0, vS) * 0.3); // sombra do rolo
diffuseColor.rgb *= cor;`,
    )
    .replace(
      '#include <normal_fragment_maps>',
      /* glsl */ `
if (gl_FrontFacing && vS < 0.0) {
  vec2 nr = (rel.rg * 2.0 - 1.0);
  // parede em pé tem y = 0: sem o piso, a normal some enquanto o papel ainda está liso
  vec3 nM = vec3(nr.x * gSobe, max(0.03, sqrt(max(0.0, 1.0 - dot(nr, nr)))), nr.y * gSobe);
  if (gAgua > 0.01) {
    vec2 q = vFolha * 7.0; float t = uTempo;
    nM.xz += gAgua * 0.045 * vec2(sin(q.x * 1.7 + t * 0.9 + 1.9 * sin(q.y * 1.1 - t * 0.5)), sin(q.y * 2.1 - t * 0.7 + 1.7 * sin(q.x * 0.9 + t * 0.6)));
  }
  normal = normalize((viewMatrix * vec4(nM, 0.0)).xyz);
}`,
    )
    .replace(
      '#include <lights_fragment_end>',
      /* glsl */ `#include <lights_fragment_end>
#if NUM_DIR_LIGHTS > 0
// a sombra da lua já está assada no relevo: desconta a luz dela onde a serra tapa
reflectedLight.directDiffuse -= (1.0 - gLua) * saturate(dot(normal, directionalLights[0].direction)) * directionalLights[0].color * BRDF_Lambert(diffuseColor.rgb);
#endif`,
    )
    .replace(
      '#include <emissivemap_fragment>',
      /* glsl */ `
if (gl_FrontFacing && vS < 0.0) {
  // em volta do lugar sob o mouse, um halo
  float fo = foco(vFolha);
  // curvas de nível só na crista da onda, enquanto a terra sobe
  if (uErgue > 0.0 && uErgue < 1.0) {
    float c = vAlt / uCota, larg = fwidth(c);
    float fio = (1.0 - smoothstep(larg * 0.35, larg * 1.25, abs(fract(c + 0.5) - 0.5))) * smoothstep(0.9, 0.35, larg) * step(0.5, c);
    totalEmissiveRadiance += uAlma * frente(vOnda) * (0.04 + 0.32 * fio);
  }
  // (não desce na cratera: lá embaixo é escuro, e azul por cima apagaria o buraco)
  totalEmissiveRadiance += uCorFoco * fo * 0.13 * (1.0 - 0.6 * gAgua) * smoothstep(-0.04, 0.01, vAlt);
  if (uClarao.w > 0.002) totalEmissiveRadiance += diffuseColor.rgb * vec3(0.85, 0.96, 1.0) * clarao(vFolha);
  if (uPulso.w > 0.002) totalEmissiveRadiance += uAlma * varredura(vFolha) * 0.12;
  if (gAgua > 0.01) {
    // o lampião brilha na água
    vec3 pV = -vViewPosition;
    vec3 lV = normalize((viewMatrix * vec4(uLampiao.x, 1.6, uLampiao.y, 1.0)).xyz - pV);
    float b = pow(max(0.0, dot(normal, normalize(lV + normalize(vViewPosition)))), 60.0);
    // quebrado em escamas compridas, como tinta que pega a luz
    if (b > 0.02) b *= smoothstep(0.50, 0.78, ruido(vec2(vFolha.x * 9.0 + 0.35 * sin(vFolha.y * 6.0), vFolha.y * 34.0) + vec2(uTempo * 0.22, uTempo * 0.5)));
    totalEmissiveRadiance += vec3(1.0, 0.74, 0.42) * b * gAgua * 0.42 * smoothstep(4.0, 0.3, length(vFolha - uLampiao));
  }
}`,
    );
}

/** o material da folha e o da sombra dela */
export function materiaisFolha(assado: Assado, u: Uniformes, cidade: boolean): [MeshLambertMaterial, MeshDepthMaterial] {
  const m = new MeshLambertMaterial({ side: DoubleSide });
  m.onBeforeCompile = (s) => remendo(s, assado, u, cidade);
  m.customProgramCacheKey = () => 'selderom-folha';
  const d = new MeshDepthMaterial({ depthPacking: RGBADepthPacking, side: DoubleSide });
  d.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>\n${VERTICE_CABECA}`)
      .replace('#include <begin_vertex>', `${VERTICE_NOR}\n${VERTICE_POS}`);
  };
  d.customProgramCacheKey = () => 'selderom-folha-sombra';
  return [m, d];
}

interface Props {
  planta: PlantaViva;
  acervo: Acervo;
  /** sem ele a folha só enfeita (landing) */
  onClick?: (e: ThreeEvent<MouseEvent>, x: number, y: number) => void;
}

/** A folha de papiro: enrola nas pontas, abre, e a parte aberta ganha relevo. */
export function Folha({ planta, acervo, onClick }: Props) {
  const { mx, mz } = medidas(planta);
  const { u, assado, folha } = acervo;
  const giros = planta.id === 'selderom' ? REDEMOINHOS : [];

  const varas = useRef<(Group | null)[]>([]);
  useFrame(() => {
    const { L, R } = rolo(u.uAbre.value, mx);
    varas.current.forEach((v, i) => {
      if (!v) return;
      const lado = i ? 1 : -1;
      v.position.set(lado * L, R, 0);
      v.rotation.z = -lado * (L / 0.2);
    });
  });

  return (
    <>
      <mesh geometry={folha.g} material={folha.m} customDepthMaterial={folha.d} castShadow={folha.sombra} receiveShadow frustumCulled={false} raycast={() => null} />
      {giros.map((r) => (
        <Redemoinho key={r[0]} em={r} planta={planta} assado={assado} u={u} />
      ))}
      {/* o clique vai num plano simples: o raio não percorre os triângulos do relevo */}
      {onClick && (
        <mesh
          visible={false}
          rotation-x={-Math.PI / 2}
          position-y={0.05}
          onClick={(e) => onClick(e, (e.point.x + LARGURA / 2) / planta.u, (e.point.z + planta.prof / 2) / planta.u)}
        >
          <planeGeometry args={[mx * 2, mz * 2]} />
        </mesh>
      )}
      {[0, 1].map((i) => (
        <group key={i} ref={(g) => void (varas.current[i] = g)}>
          <mesh rotation-x={Math.PI / 2} castShadow>
            <cylinderGeometry args={[0.075, 0.075, mz * 2 + 0.5, 12]} />
            <meshLambertMaterial color="#2a1c10" />
          </mesh>
          {[-1, 1].map((s) => (
            <group key={s} position-z={s * (mz + 0.27)}>
              <mesh rotation-x={Math.PI / 2} castShadow>
                <cylinderGeometry args={[0.13, 0.13, 0.07, 14]} />
                <meshLambertMaterial color="#3a2714" />
              </mesh>
              <mesh position-z={s * 0.1} castShadow>
                <sphereGeometry args={[0.1, 14, 10]} />
                <meshLambertMaterial color="#3a2714" />
              </mesh>
            </group>
          ))}
        </group>
      ))}
    </>
  );
}

/** os quatro redemoinhos da arte: x, y, raio x, raio y (px) */
const REDEMOINHOS: [number, number, number, number][] = [[580, 975, 46, 25], [480, 1052, 36, 16], [617, 1092, 72, 40], [412, 1138, 46, 24]];

/** Gira o próprio desenho do redemoinho, na elipse em que ele foi desenhado. */
function Redemoinho({ em, planta, assado, u }: { em: [number, number, number, number]; planta: PlantaViva; assado: Assado; u: Uniformes }) {
  const [x, y, rx, ry] = em;
  const mat = useMemo(() => {
    const m = new MeshLambertMaterial({ transparent: true, depthWrite: false });
    const { mx, mz } = medidas(planta);
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, {
        uTempo: u.uTempo,
        uErgue: u.uErgue,
        uErguida: { value: assado.erguida },
        uCentroR: { value: new Vector2((x - planta.w / 2) * planta.u, (y - planta.h / 2) * planta.u) },
        uRaioR: { value: new Vector2(rx * planta.u, ry * planta.u) },
        uMeia: { value: new Vector2(mx, mz) },
      });
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vQ;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvQ = position.xy;');
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec2 vQ;\nuniform float uTempo, uErgue;\nuniform sampler2D uErguida;\nuniform vec2 uCentroR, uRaioR, uMeia;')
        .replace(
          '#include <map_fragment>',
          /* glsl */ `
float rR = length(vQ);
float aR = uTempo * 0.55;
vec2 qR = mat2(cos(aR), -sin(aR), sin(aR), cos(aR)) * vec2(vQ.x, -vQ.y);
vec3 tR = texture2D(uErguida, (uCentroR + qR * uRaioR) / (2.0 * uMeia) + 0.5).rgb;
diffuseColor.rgb = tR * tR * mix(0.35, 1.0, smoothstep(0.0, 0.5, rR));
diffuseColor.a = smoothstep(1.0, 0.72, rR) * smoothstep(0.6, 1.0, uErgue);`,
        );
    };
    m.customProgramCacheKey = () => 'selderom-redemoinho';
    return m;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [planta, assado, u]);
  return (
    <mesh rotation-x={-Math.PI / 2} position={[(x - planta.w / 2) * planta.u, 0.008, (y - planta.h / 2) * planta.u]} scale={[rx * planta.u, ry * planta.u, 1]} material={mat} raycast={() => null}>
      <circleGeometry args={[1, 40]} />
    </mesh>
  );
}
