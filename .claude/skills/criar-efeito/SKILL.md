---
name: criar-efeito
description: Cria ou ajusta um efeito WebGL de jogador na landing do Selderom (flechas do Mike, sombras do Kael, brasas, engrenagens etc.) dentro do HUD de efeitos com React Three Fiber, respeitando performance e o rastro do mouse. Use para "faz o efeito do personagem X", "as flechas estão fracas", "efeito novo".
---

# Criar efeito de jogador

Arquitetura (leia antes): `src/landing/scene/fx/common.ts`, `PlayerFx.tsx`, e os exemplos `Arrows.tsx` (InstancedMesh + mola com o mouse) e `Shadows.tsx` (plano em tela cheia com shader + `Trail`).

Contrato: componente `({ id, accent, trail }: FxProps) => JSX`. Dentro do `useFrame`:
- leia `fxWeight[id]` (0..1, já com entrada/saída) e **esconda/pule tudo se ≈ 0**;
- mouse no plano z: `mouseAt(z, aspect)`; extensão visível: `halfExtents(z, aspect)`; câmera do HUD em z=10, fov 32;
- rastro do mouse: `trail.texture` (R = intensidade, GB = velocidade) amostrado em UV de tela;
- opacidade/intensidade multiplicadas pelo peso.
Registre em `registry` no `PlayerFx.tsx` com a chave usada em `personagens.json → efeito`.

Regras:
- O efeito fica **sobre** a imagem e **sob** o texto: é moldura, não pode cobrir o rosto nem atrapalhar a leitura (densidade maior nas bordas).
- Performance: ≤ ~2k partículas ou ≤ ~100 instâncias; sem alocação dentro do `useFrame` (reutilize `Vector3`); sem post-processing; `live.tier === 'low'` reduz quantidades pela metade.
- Cores: `accent` do personagem + tinta/osso. Nada de ciano (é das almas).
- Interação obrigatória: o mouse empurra, atrai ou ilumina algo (é o pedido original do usuário).
- Ideias por personagem em `content/personagens.json` (efeito) e no tema de `docs/ESTILO.md`.

Som: acrescente um `case` com o nome do efeito em `fxSound` (`src/lib/audio.ts`). É um som curto e baixo, disparado pelo gesto do mouse no `PlayerFx`.

Valide com a skill `validar-visual`, incluindo passos `move:x,y` para provar a interação, em 1440×900 e 390×844. Depois meça a chegada e a troca do jogador com a skill `otimizar`: efeito novo não pode criar quadro acima de 60 ms.
