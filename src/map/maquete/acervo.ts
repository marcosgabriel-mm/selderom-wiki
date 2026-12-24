import {
  BackSide,
  BufferAttribute,
  BufferGeometry,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Mesh,
  MeshDepthMaterial,
  Scene,
  WebGLRenderTarget,
  type Camera,
  type Material,
  type Object3D,
  type WebGLRenderer,
} from 'three';
import { geometriaDe, type PlantaViva } from '../planta';
import { materiaisBosque, modelo } from './Arvores';
import { assadoDe, proximoQuadro, type Assado } from './assar';
import { materiaisFolha } from './Folha';
import { criarUniformes, type Uniformes } from './glsl';
import { materialMaquete } from './material';

/** malha, o material dela e o material da sombra que ela faz */
interface Peca {
  g: BufferGeometry;
  m: Material;
  d: Material;
  sombra: boolean;
}

/**
 * Tudo o que um mapa precisa para ir à tela, guardado por renderizador enquanto a página viver:
 * entrar de novo numa cidade não monta, não compila e não pinta nada outra vez.
 */
export interface Acervo {
  u: Uniformes;
  assado: Assado;
  folha: Peca;
  maquete: Peca;
  bosques: Peca[];
}

const acervos = new WeakMap<WebGLRenderer, Map<string, Acervo>>();

export function acervoDe(gl: WebGLRenderer, planta: PlantaViva): Acervo {
  let daqui = acervos.get(gl);
  if (!daqui) {
    acervos.set(gl, (daqui = new Map()));
    // conferir o log de cada shader obriga a placa a parar; em desenvolvimento vale o preço
    gl.debug.checkShaderErrors = import.meta.env.DEV;
  }
  let a = daqui.get(planta.id);
  if (!a) {
    const u = criarUniformes();
    const assado = assadoDe(gl, planta);
    const cidade = planta.id !== 'selderom';
    const [m, d] = materiaisFolha(assado, u, cidade);
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(planta.folha.pos, 3));
    g.setAttribute('aAlt', new BufferAttribute(planta.folha.alt, 1));
    g.setIndex(new BufferAttribute(planta.folha.idx, 1));
    const predios = materialMaquete(u);
    a = {
      u,
      assado,
      folha: { g, m, d, sombra: !cidade || planta.id === 'cratera' },
      maquete: { g: geometriaDe(planta.maquete.malha), m: predios.m, d: predios.d, sombra: true },
      bosques: planta.bosques.map(({ tipo, inst, sem }) => {
        const base = modelo(tipo);
        const gi = new InstancedBufferGeometry();
        gi.setAttribute('position', base.getAttribute('position'));
        gi.setAttribute('normal', base.getAttribute('normal'));
        gi.setAttribute('aInst', new InstancedBufferAttribute(inst, 4));
        gi.setAttribute('aSem', new InstancedBufferAttribute(sem, 1));
        gi.instanceCount = sem.length;
        const [mb, db] = materiaisBosque(tipo, u);
        return { g: gi, m: mb, d: db, sombra: tipo < 3 };
      }),
    };
    daqui.set(planta.id, a);
  }
  return a;
}

const prontas = new WeakSet<WebGLRenderer>();

/**
 * Compila em paralelo tudo o que a cena usa, inclusive os materiais de sombra, que o three só
 * compilaria (parando a página) no primeiro quadro em que a sombra aparece.
 * Com `calma` (a landing, com a pessoa ainda em outra seção), vai um material por vez, cada um depois que
 * `calma` resolver: todos juntos prendem a placa por uns 400 ms. Ela responde se vem só o próximo, todos os que
 * faltam de uma vez (a pessoa chegou) ou nenhum (a seção saiu da página).
 */
export async function compilar(gl: WebGLRenderer, scene: Scene, camera: Camera, a: Acervo, calma?: () => Promise<'proximo' | 'todos' | 'nenhum'>) {
  if (calma) {
    const vistos = new Set<unknown>();
    const pecas: Object3D[] = [];
    scene.traverse((o) => {
      const m = (o as Mesh).material;
      if (m && !vistos.has(m)) (vistos.add(m), pecas.push(o));
    });
    for (const o of pecas) {
      const quais = await calma();
      if (quais === 'nenhum') return;
      if (quais === 'todos') break;
      await gl.compileAsync(o, camera, scene);
      await proximoQuadro();
    }
  }
  const tarefas: Promise<unknown>[] = [gl.compileAsync(scene, camera)];
  if (gl.shadowMap.enabled && !prontas.has(gl)) {
    prontas.add(gl);
    const cena = new Scene();
    for (const p of [a.folha, a.maquete, ...a.bosques]) {
      // o mapa de sombra desenha o avesso do que é de um lado só; o programa depende disso
      if (p !== a.folha) p.d.side = BackSide;
      cena.add(new Mesh(p.g, p.d));
    }
    // as varas do rolo usam o material de sombra padrão do three
    cena.add(new Mesh(a.maquete.g, new MeshDepthMaterial({ side: BackSide })));
    // o alvo ligado e a falta de neblina fazem parte da chave do programa: a sombra não vai para a tela
    const alvo = new WebGLRenderTarget(1, 1);
    const [antes, neblina] = [gl.getRenderTarget(), scene.fog];
    gl.setRenderTarget(alvo);
    scene.fog = null;
    tarefas.push(gl.compileAsync(cena, camera, scene).then(() => alvo.dispose()));
    scene.fog = neblina;
    gl.setRenderTarget(antes);
  }
  await Promise.all(tarefas);
}
