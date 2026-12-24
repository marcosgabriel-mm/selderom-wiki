import { Hud, PerspectiveCamera } from '@react-three/drei';
import { useFrame, useThree } from '@react-three/fiber';
import type { Object3D, Scene } from 'three';
import { useEffect, useRef, useState, type ComponentType } from 'react';
import { sound } from '../../../lib/audio';
import { espera, sossego } from '../../../lib/sossego';
import { personagens, type FxId } from '../../data';
import { live } from '../../store';
import type { Trail } from '../Trail';
import { Arrows } from './Arrows';
import { HUD_FOV, HUD_Z, fxWeight, type FxProps } from './common';
import { DemonFlame } from './DemonFlame';
import { Embers } from './Embers';
import { Gears } from './Gears';
import { Gold } from './Gold';
import { HellSmoke } from './HellSmoke';
import { Shadows } from './Shadows';
import { Spectral } from './Spectral';
import { Spirits } from './Spirits';
import { Water } from './Water';
import { Wind } from './Wind';

/** Registro de efeitos. Os que faltam caem no fallback (nada) até serem feitos. */
const registry: Partial<Record<FxId, ComponentType<FxProps>>> = {
  arrows: Arrows,
  water: Water,
  shadows: Shadows,
  embers: Embers,
  spectral: Spectral,
  spirits: Spirits,
  wind: Wind,
  gold: Gold,
  hellsmoke: HellSmoke,
  demonflame: DemonFlame,
  gears: Gears,
};

/** Envelope de entrada/saída dentro da seção de um personagem (0..1). */
function envelope(p: number) {
  const fadeIn = Math.min(1, p / 0.18);
  const fadeOut = Math.min(1, (1 - p) / 0.18);
  return Math.max(0, Math.min(fadeIn, fadeOut));
}

const ociosa = () =>
  new Promise<void>((ok) => {
    if (typeof requestIdleCallback === 'function') requestIdleCallback(() => ok(), { timeout: 600 });
    else setTimeout(ok, 120);
  });

/**
 * Desenha um efeito recém-montado uma vez, num único pixel (no centro), para o driver de vídeo terminar de
 * montar os shaders (compilar não basta: na GPU integrada o trabalho pesado só vem no primeiro
 * desenho). Roda dentro do HUD, depois do desenho normal, e só enquanto há algo na fila.
 */
function Aquecer({ fila }: { fila: { current: Object3D | null } }) {
  const { gl, scene, camera } = useThree();
  useFrame(() => {
    const g = fila.current;
    if (!g) return;
    fila.current = null;
    // guarda a visibilidade de cada objeto para devolvê-la logo depois do desenho
    const antes: Array<[Object3D, boolean]> = [];
    g.traverse((o) => {
      antes.push([o, o.visible]);
      o.visible = true;
    });
    const autoClear = gl.autoClear;
    gl.autoClear = false;
    gl.setScissorTest(true);
    // no pixel central: é onde os planos de tela cheia ainda sem escala (1x1 na origem) deixam fragmentos
    gl.setScissor(Math.floor(gl.domElement.width / 2 / gl.getPixelRatio()), Math.floor(gl.domElement.height / 2 / gl.getPixelRatio()), 1, 1);
    gl.render(scene, camera);
    gl.setScissorTest(false);
    gl.autoClear = autoClear;
    for (const [o, v] of antes) o.visible = v;
  }, 2);
  return null;
}

/**
 * Publica o peso de cada efeito em fxWeight e mantém os efeitos montados.
 * Montar um efeito e compilar os shaders dele trava a página por 200 a 400 ms, então isso
 * acontece cedo, um por vez (aquecimento) e nunca na hora da rolagem: começa na tela de entrada, com o
 * nome já montado e a pessoa escolhendo o som; o que sobrar para depois espera a rolagem sossegar.
 * Os efeitos montados ficam vivos: cada um se esconde sozinho com peso ~0 e não desenha nada.
 * Se o visitante chegar a um jogador antes do aquecimento, ele monta na hora (como antes).
 */
export function PlayerFx({ trail }: { trail: Trail }) {
  const { gl, camera } = useThree();
  // a cena do HUD (raiz dos grupos dos efeitos), descoberta quando o primeiro efeito entra
  const raiz = useRef<Object3D | null>(null);
  const fila = useRef<Object3D | null>(null);
  const grupos = useRef<Array<Object3D | null>>([]);
  // quais efeitos estão montados; `versao` só muda quando entra um novo (nunca por quadro)
  const ativos = useRef<boolean[]>([]);
  const prontos = useRef<Array<(() => void) | null>>([]);
  const [, setVersao] = useState(0);
  const montar = (i: number) => {
    if (ativos.current[i]) return;
    ativos.current[i] = true;
    setVersao((v) => v + 1);
  };
  // gesto do mouse -> assinatura sonora do efeito (no máximo ~2,5 por segundo)
  const gesture = useRef({ x: 0, y: 0, energy: 0, last: 0 });

  useFrame((st, dt) => {
    const { index, progress, visible } = live.player;
    for (const p of personagens) fxWeight[p.id] = 0;
    if (index >= 0 && index < personagens.length) {
      fxWeight[personagens[index].id] = envelope(progress) * visible;
    }
    const g = gesture.current;
    const moved = Math.hypot(live.mouse.px - g.x, live.mouse.py - g.y);
    g.x = live.mouse.px;
    g.y = live.mouse.py;
    g.energy = g.energy * Math.pow(0.05, dt) + moved;
    const cur = index >= 0 ? personagens[index] : null;
    const t = st.clock.elapsedTime;
    if (cur && cur.efeito !== 'water' && (fxWeight[cur.id] ?? 0) > 0.6 && g.energy > 260 && t - g.last > 0.4) {
      sound.fxSound(cur.efeito);
      g.last = t;
      g.energy = 0;
    }
    // atrasado para o aquecimento: monta o atual e os vizinhos na hora
    if (index >= 0) {
      for (let i = Math.max(0, index - 1); i <= Math.min(personagens.length - 1, index + 1); i++) {
        if (!ativos.current[i]) montar(i);
      }
    }
  });

  // aquecimento em duas passadas. 1) monta todos os efeitos que faltam, do mais perto do jogador atual
  // ao mais longe. 2) com o conjunto final de luzes (elas entram na chave do programa e mudar a
  // contagem recompila tudo), compila e faz o primeiro desenho de cada um.
  useEffect(() => {
    let vivo = true;
    const perto = (ref: number, ok: (i: number) => boolean) => {
      let alvo = -1;
      for (let i = 0; i < personagens.length; i++) {
        if (!registry[personagens[i].efeito] || !ok(i)) continue;
        if (alvo < 0 || Math.abs(i - ref) < Math.abs(alvo - ref)) alvo = i;
      }
      return alvo;
    };
    // na tela de entrada, sem cerimônia; lá dentro, só com a página parada e com folga entre um e outro
    const vez = async () => {
      if (!live.dentro) return espera(16);
      await sossego();
      await ociosa();
    };
    const rodar = async () => {
      await espera(live.dentro ? 1200 : 0);
      while (vivo && !live.dentro && live.intro < 8) await espera(100);
      for (;;) {
        const alvo = perto(Math.max(0, live.player.index), (i) => !ativos.current[i]);
        if (alvo < 0) break;
        await vez();
        if (!vivo) return;
        const montado = new Promise<void>((ok) => {
          prontos.current[alvo] = ok;
        });
        montar(alvo);
        await montado;
        if (!vivo) return;
      }
      if (!vivo || !raiz.current) return;
      const feitos: boolean[] = [];
      for (;;) {
        const alvo = perto(Math.max(0, live.player.index), (i) => !feitos[i] && !!grupos.current[i]);
        if (alvo < 0 || !vivo) return;
        feitos[alvo] = true;
        await vez();
        if (!vivo) return;
        // um efeito por vez: todos juntos prendiam a placa por mais de 400 ms seguidos
        await gl.compileAsync(grupos.current[alvo]!, camera, raiz.current as Scene).catch(() => undefined);
        // primeiro desenho (num pixel); se o canvas está parado, desiste depois de 1,5 s
        fila.current = grupos.current[alvo];
        for (let t = 0; t < 30 && fila.current && vivo; t++) await espera(50);
        fila.current = null;
      }
    };
    void rodar();
    return () => {
      vivo = false;
    };
  }, [gl, camera]);

  return (
    <Hud renderPriority={1}>
      <Aquecer fila={fila} />
      <PerspectiveCamera makeDefault position={[0, 0, HUD_Z]} fov={HUD_FOV} near={0.05} far={80} />
      {personagens.map((p, i) => {
        const Fx = registry[p.efeito];
        if (!Fx || !ativos.current[i]) return null;
        return (
          <group
            key={p.id}
            ref={(g) => {
              if (g) {
                let r: Object3D = g;
                while (r.parent) r = r.parent;
                raiz.current = r;
                grupos.current[i] = g;
                prontos.current[i]?.();
                prontos.current[i] = null;
              }
            }}
          >
            <Fx id={p.id} accent={p.corAcento} trail={trail} />
          </group>
        );
      })}
    </Hud>
  );
}
