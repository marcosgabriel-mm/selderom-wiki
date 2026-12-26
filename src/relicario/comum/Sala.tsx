import { Environment, Lightformer } from '@react-three/drei';
import { useThree } from '@react-three/fiber';
import { useEffect, useMemo } from 'react';
import { MeshStandardMaterial, Vector2, Color, type Object3D, type PerspectiveCamera } from 'three';
import { TG, usaMapas } from './modelo';

/** a cor do escuro, antes do tone mapping: o tampo acaba nela */
export const ESCURO = new Color('#151517');

/** o reflexo da sala: uma janela quente, uma fresta fria e o lampião no teto */
export function Reflexo({ leve }: { leve: boolean }) {
  return (
    <Environment resolution={leve ? 128 : 256} frames={1}>
      <color attach="background" args={['#050607']} />
      <Lightformer form="rect" intensity={5} color="#ffd6a0" position={[4, 5, 3]} scale={[2.2, 3.4, 1]} target={[0, 0, 0]} />
      <Lightformer form="rect" intensity={2.6} color="#b9d4e6" position={[-6, 2.5, -3]} scale={[1.2, 7, 1]} target={[0, 0, 0]} />
      <Lightformer form="rect" intensity={1.5} color="#ffe6c4" position={[-4, 1, 5]} scale={[3, 1.2, 1]} target={[0, 0, 0]} />
      <Lightformer form="ring" intensity={1.2} color="#ffd9ad" position={[0, 7, 0]} scale={2.4} target={[0, 0, 0]} />
      <Lightformer form="rect" intensity={0.35} color="#8a6a48" position={[0, -5, 0]} scale={[10, 10, 1]} target={[0, 0, 0]} />
    </Environment>
  );
}

/**
 * O tampo que os objetos dividem. Some no escuro antes de acabar. `luz` é GLSL que soma em `soma`
 * (a cor que chega) e conhece `vChao` (o ponto no mundo); `u` são os uniformes dela.
 */
export function usaTampo(leve: boolean, perto = 0.9, longe = 3.6, extra?: { u: Record<string, { value: unknown }>; antes: string; luz: string }) {
  const t = usaMapas('comum', ['mesa_cor', 'mesa_normal', 'mesa_sup'], leve);
  const m = useMemo(() => {
    const m = new MeshStandardMaterial({ map: t.mesa_cor, normalMap: t.mesa_normal, normalScale: new Vector2(0.8, 0.8), roughnessMap: t.mesa_sup, metalness: 0 });
    m.onBeforeCompile = (s) => {
      s.uniforms.uFundo = { value: ESCURO };
      Object.assign(s.uniforms, extra?.u);
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vChao;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvChao = (modelMatrix * vec4(position, 1.0)).xyz;');
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', `#include <common>\nvarying vec3 vChao;uniform vec3 uFundo;\n${extra?.antes ?? ''}`)
        .replace(
          '#include <opaque_fragment>',
          `${extra ? `vec3 soma = vec3(0.0);\n${extra.luz}\n// madeira escura engole o azul: metade da luz fica no verniz\noutgoingLight += soma * mix(diffuseColor.rgb, vec3(dot(diffuseColor.rgb, vec3(0.4))), 0.65);` : ''}
          outgoingLight = mix(outgoingLight, uFundo, smoothstep(${perto.toFixed(2)}, ${longe.toFixed(2)}, length(vChao.xz)));\n#include <opaque_fragment>`,
        );
    };
    return m;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [t.mesa_cor]);
  useEffect(() => () => m.dispose(), [m]);
  return m;
}

export function Tampo({ m, y }: { m: MeshStandardMaterial; y: number }) {
  return (
    <mesh rotation-x={-Math.PI / 2} position-y={y} receiveShadow material={m}>
      <circleGeometry args={[4.6, 64]} />
    </mesh>
  );
}

/** compila com tudo na cena antes de acender a luz: sem engasgo na frente de quem olha */
export function usaPronto(onPronto: () => void) {
  const { gl, camera, scene } = useThree();
  useEffect(() => {
    let vivo = true;
    void gl.compileAsync(scene, camera).then(() => {
      if (!vivo) return;
      // desenha uma vez o que ainda está escondido: senão a placa recebe tudo no meio do gesto
      const sumidos: Object3D[] = [];
      scene.traverse((o) => {
        if (o.visible) return;
        sumidos.push(o);
        o.visible = true;
      });
      gl.render(scene, camera);
      for (const o of sumidos) o.visible = false;
      onPronto();
    });
    return () => {
      vivo = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
}

/** distância para um objeto de meia largura w e meia altura h caber */
export const cabe = (w: number, h: number, asp: number) => Math.max(h / TG, w / (TG * asp));

/** o objeto dá lugar ao texto: x e y em fração da tela */
export function desvia(cam: PerspectiveCamera, size: { width: number; height: number }, x: number, y: number) {
  const vx = x * size.width;
  const vy = y * size.height;
  const v = cam.view;
  if (!v || Math.abs(v.offsetX - vx) > 0.2 || Math.abs(v.offsetY - vy) > 0.2 || v.fullWidth !== size.width || v.fullHeight !== size.height) cam.setViewOffset(size.width, size.height, vx, vy, size.width, size.height);
}
