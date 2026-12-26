import { useLoader } from '@react-three/fiber';
import { useEffect, useMemo, useState } from 'react';
import { CanvasTexture, Group, LinearSRGBColorSpace, MathUtils, Matrix4, SRGBColorSpace, TextureLoader, type Object3D, type Texture } from 'three';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

/** meio ângulo vertical da câmera do relicário (fov 30) */
export const TG = Math.tan(MathUtils.degToRad(15));

export interface Pecas {
  pecas: Record<string, { p: number[]; q: number[]; giro?: number }>;
}
export type Mapas = Record<string, Texture>;

/** os pivôs e as medidas que o Blender anotou */
export function usaDados<T extends Pecas>(id: string) {
  const [dados, setDados] = useState<T | null>(null);
  const [falhou, setFalhou] = useState(false);
  useEffect(() => {
    let vivo = true;
    fetch(`/relicario/${id}/pecas.json`)
      .then((r) => r.json())
      .then((d: T) => vivo && setDados(d))
      .catch(() => vivo && setFalhou(true));
    return () => {
      vivo = false;
    };
  }, [id]);
  return { dados, falhou };
}

export const usaModelo = (id: string) => useLoader(GLTFLoader, `/relicario/${id}/modelo.glb`, (l) => l.setMeshoptDecoder(MeshoptDecoder));

/** os mapas de um objeto, já na convenção do glTF; os do celular moram em p/ */
export function usaMapas(id: string, nomes: string[], leve: boolean): Mapas {
  const ts = useLoader(
    TextureLoader,
    nomes.map((n) => `/relicario/${id}/${leve ? 'p/' : ''}${n}.webp`),
  );
  return useMemo(() => Object.fromEntries(
    nomes.map((n, i) => {
      const t = ts[i];
      t.flipY = false;
      t.colorSpace = n.endsWith('_cor') ? SRGBColorSpace : LinearSRGBColorSpace;
      t.anisotropy = leve ? 4 : 8;
      t.needsUpdate = true;
      return [n, t];
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
  ), [ts]);
}

/**
 * Uma peça por nome, presa ao pivô de verdade. A compressão embute escala e deslocamento na matriz
 * da peça: eles ficam num grupo por dentro.
 */
export function pivos(cena: Object3D, dados: Pecas) {
  const saida: Record<string, Group> = {};
  const D = new Matrix4();
  const procura = (no: Object3D) => {
    const d = dados.pecas[no.name];
    if (!d) {
      for (const f of [...no.children]) procura(f);
      return;
    }
    const pivo = new Group();
    pivo.name = no.name;
    pivo.position.fromArray(d.p);
    pivo.quaternion.fromArray(d.q);
    pivo.updateMatrix();
    const dentro = no.clone(true);
    dentro.updateMatrix();
    D.copy(pivo.matrix).invert().multiply(dentro.matrix);
    dentro.matrixAutoUpdate = false;
    dentro.matrix.copy(D);
    pivo.add(dentro);
    saida[no.name] = pivo;
  };
  for (const no of [...cena.children]) procura(no);
  return saida;
}

export const liso = (x: number) => {
  const k = MathUtils.clamp(x, 0, 1);
  return k * k * k * (k * (k * 6 - 15) + 10);
};

export function halo() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d')!;
  const r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  r.addColorStop(0, 'rgba(255,255,255,1)');
  r.addColorStop(0.18, 'rgba(255,255,255,.42)');
  r.addColorStop(0.5, 'rgba(255,255,255,.09)');
  r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r;
  g.fillRect(0, 0, 128, 128);
  return new CanvasTexture(c);
}

/** ruído de valor em 3D, para os shaders do relicário */
export const RUIDO = `
  float rh(vec3 p){ p = fract(p * 0.3183 + .1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
  float rn(vec3 x){ vec3 i = floor(x), f = fract(x); f = f*f*(3.0-2.0*f);
    return mix(mix(mix(rh(i),rh(i+vec3(1,0,0)),f.x),mix(rh(i+vec3(0,1,0)),rh(i+vec3(1,1,0)),f.x),f.y),
               mix(mix(rh(i+vec3(0,0,1)),rh(i+vec3(1,0,1)),f.x),mix(rh(i+vec3(0,1,1)),rh(i+vec3(1,1,1)),f.x),f.y),f.z); }`;
