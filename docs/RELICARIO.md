# Relicário: objetos em 3D

Página `/relicario/:id`. O primeiro é o orbe verde (`src/relicario/orbe/`).

## O que copiamos do The Room
Visto nas telas oficiais dos jogos na Steam (as imagens não entram no repositório):
- Um objeto só, no meio do escuro. O fundo é quase preto e tem uma luz quente; a borda fria separa a peça do fundo.
- O detalhe está na textura: gravura, incrustação, sujeira na fresta e brilho na quina gasta.
- Objeto dentro de objeto. O que parece enfeite é mecanismo, e abrir mostra outra camada.
- A mão manda: arrastar gira, chegar perto muda o que dá para fazer, soltar tranca.
- Quase nenhuma palavra. A resposta vem da luz e do som.

## Como o modelo é feito
Nada é modelado à mão: tudo sai de script, então dá para refazer e ajustar.
```bash
blender -b --factory-startup -P scripts/relicario/orbe.py -- /tmp/ver --ver --so=fechado,aberto   # prévia, uns 20 s
blender -b --factory-startup -P scripts/relicario/orbe.py -- /tmp/rapido --rapido                 # assa pequeno, uns 45 s
blender -b --factory-startup -P scripts/relicario/orbe.py -- /tmp/orbe                            # assa de verdade, alguns minutos
node scripts/relicario.mjs orbe-verde /tmp/orbe                                                   # vai para public/relicario/
```
Blender 4.5 LTS, a versão portátil de blender.org (nesta máquina: `~/.local/opt/blender-4.5`, com atalho em `~/.local/bin/blender`).

- `gravura.py`: o desenho da pedra, com numpy. Os circuitos são pontos lidos da imagem da mesa e projetados de volta na esfera; runas e molduras são sorteadas com semente fixa. Também calcula **a hora em que a luz chega** em cada ponto da linha.
- `orbe.py`: peças e materiais. Cada peça que se mexe é um objeto com o pivô no lugar certo. As engrenagens têm a conta de dentes certa: mudou uma, refaça a relação em `Orbe.tsx`.
- `assar.py`: abre os uv e assa tudo em cinco imagens (`casca`, `med`, `mec`, `base`, `mesa`). Quina gasta e fresta traçam raios e custam caro: são assadas uma vez e reaproveitadas pelos outros mapas.
- `relicario.mjs`: webp em dois tamanhos (computador e `p/` para celular), modelo comprimido e `pecas.json` com os pivôs.

`med` é a face de cima do medalhão, projetada de cima: é o que se vê de perto. Peça nova vista de perto merece o mesmo.

## No site
- `orbe/estado.ts` guarda o que muda por quadro; o React só sabe a fase.
- A abertura inteira é função de um relógio (`orbe.t`, 0 a 8 s). Fechar é o relógio andando para trás.
- A luz dos circuitos é o shader da pedra comparando `uCorre` com a hora gravada em `casca_luz` (por isso esse webp é sem perda).
- Movimento reduzido: o relógio pula direto para o fim.

## Criar outro objeto
1. Procure a imagem no vault e leia todas as notas que citam a coisa. Liste o que é fato e o que é invenção.
2. Copie `orbe.py` como ponto de partida e reaproveite `Malha`, os materiais e `assar.py`.
3. Escolha um gesto que nasça da forma do objeto e que nenhum lugar ou objeto já use.
4. Entrada em `content/relicario.json`, pasta própria em `src/relicario/` e, com o segundo objeto, a escolha do componente por `id` em `RelicarioPage.tsx`.
5. Confira em 1440×900 e 390×844, com movimento reduzido e com o corte de spoiler.

## Orbe verde
- **Fato (vault e imagem da mesa):** a pedra verde gravada, o medalhão, os circuitos e as duas faixas acesas; onde apareceu (S012), quem pegou e o sumiço com Paimon (entre a S019 e a S021).
- **Inventado, a confirmar com o usuário:** o suporte; os anéis girarem; o orbe abrir; tudo o que há dentro (pétalas, engrenagens, a pedra lapidada); as runas, que não querem dizer nada; os sons. A página diz que nenhum relato conta de alguém que o tenha aberto.
