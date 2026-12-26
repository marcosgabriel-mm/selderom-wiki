# Relicário: objetos em 3D

`/relicario` é a vitrine; `/relicario/:id`, a página de cada objeto. São cinco, na ordem de `content/relicario.json`:

| Objeto | Pasta em `src/relicario/` | Script | Gesto |
|---|---|---|---|
| Luva do doutor (S005) | `luva/` | `luva.py` | repetir a frase das três pedras |
| Orbe verde (S012) | `orbe/` | `orbe.py` | girar três anéis até a luz passar |
| Pedra negra (S017) | `pedra/` | `cristal.py` | encostar a mão e esperar |
| Lampião das almas (S019) | `lampiao/` | `lampiao.py` | puxar a portinhola |
| Sinete da rainha (S041) | `sinete/` | `sinete.py` | cravar o anel na cera |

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

Cada objeto tem o seu script, com os mesmos três comandos: `cristal.py` vai para `pedra-negra`, `lampiao.py` para `lampiao-das-almas`, `sinete.py` para `sinete-da-rainha`, `luva.py` para `luva-do-doutor`. `mesa.py` faz o tampo vazio de `public/relicario/comum/`, usado por todos menos o orbe.

- `oficina.py`: o que todo objeto usa: `Malha`, metais, vidro, madeira, luzes da prévia e as opções `--ver`, `--so=` e `--rapido`.
- `campo.py`: ruído e células em numpy, para relevo calculado no espaço do objeto (sem emenda de uv).
- `gravura.py`: o desenho da pedra do orbe, com numpy. Os circuitos são pontos lidos da imagem da mesa e projetados de volta na esfera; runas e molduras são sorteadas com semente fixa. Também calcula **a hora em que a luz chega** em cada ponto da linha.
- `cristal.py`: a pedra inteira partida em 38 lascas que se encaixam.
- `sinete.py`: a serpente foi traçada por cima da foto. A altura da face sai também como mapa (`face_altura`), e é com ele que o site forma o selo na cera.
- `lampiao.py`: seis chapas vazadas; a primeira é a portinhola, com o pivô na dobradiça. `folha_luz` é o recorte que o site projeta na mesa.
- `luva.py`: o couro é um campo de distância (ossos com raio, fundidos) que o OpenVDB, que já vem no Blender, transforma em malha. As chapas são encostadas no couro por raio. `mao` é a mão inteira, um pouco menor que a luva: o site a desenha em luz. `luva.json` leva os ossos.
- `orbe.py`: peças e materiais do orbe. Cada peça que se mexe é um objeto com o pivô no lugar certo. As engrenagens têm a conta de dentes certa: mudou uma, refaça a relação em `Orbe.tsx`.
- `assar.py`: abre os uv e assa cada grupo de peças numa imagem (no orbe: `casca`, `med`, `mec`, `base`, `mesa`). Serve a qualquer objeto. Quina gasta e fresta traçam raios e custam caro: são assadas uma vez e reaproveitadas pelos outros mapas.
- `relicario.mjs`: webp em dois tamanhos (computador e `p/` para celular), modelo comprimido e `pecas.json` com os pivôs.

`med` é a face de cima do medalhão, projetada de cima: é o que se vê de perto. Peça nova vista de perto merece o mesmo.

Peça que some ou anda não pode estar perto na hora de assar: a sombra dela fica desenhada na outra. No sinete, a carta é afastada antes.

## No site
- `comum/`: `Sala.tsx` (reflexo, tampo da mesa, enquadramento), `modelo.ts` (carregar modelo e mapas, achar os pivôs) e `Palco.tsx` (texto, botões e fases). As fases são `longe`, `perto` e `aberto`.
- `usaPronto` compila e desenha uma vez, atrás da cortina, tudo que começa escondido. Sem isso a cera travava 217 ms no primeiro clique.
- Todo gesto tem botão equivalente, e o botão funciona pelo teclado.
- Miniaturas da vitrine e da fila: com o `npm run dev` ligado, `node scripts/dev/vitrine.mjs http://localhost:5173 [ids]` fotografa os objetos para `public/relicario/vitrine/`. A foto da vitrine tem fundo transparente e a peça inteira, com folga: objeto novo precisa de uma linha em `QUADRO` e outra em `MIOLO`. Com um sexto objeto a grade deixa de fechar em três por duas: repense o arranjo.

### Luva
- `luva/ossos.ts` monta o esqueleto a partir de `pecas.json` e calcula os pesos no navegador. Osso em repouso tem giro zero, então o eixo de cada junta vale em qualquer espaço. As poses são três: `SOLTA`, `PUNHO` e `ABERTA`.
- A pauta é uma conta só (`caminho`), escrita duas vezes em `materiais.ts`: em GLSL para desenhar e em TypeScript para saber onde a mão pega. Mudou uma, mude a outra.

### Orbe
- `orbe/estado.ts` guarda o que muda por quadro; o React só sabe a fase.
- A abertura inteira é função de um relógio (`orbe.t`, 0 a 8 s). Fechar é o relógio andando para trás.
- A luz dos circuitos é o shader da pedra comparando `uCorre` com a hora gravada em `casca_luz` (por isso esse webp é sem perda).
- Movimento reduzido: o relógio pula direto para o fim.

## Criar outro objeto
1. Procure a imagem no vault e leia todas as notas que citam a coisa. Liste o que é fato e o que é invenção.
2. Comece por `from oficina import *` e termine com `assar.tudo(...)` e `assar.exporta(...)`; `sinete.py` é o exemplo mais curto de ler.
3. Escolha um gesto que nasça da forma do objeto e que nenhum lugar ou objeto já use.
4. Entrada em `content/relicario.json`, pasta própria em `src/relicario/` (estado, materiais, cena e a `Peca*.tsx` que usa o `Palco`), a peça na lista de `RelicarioPage.tsx` e a miniatura com `vitrine.mjs`.
5. Confira em 1440×900 e 390×844, com movimento reduzido e com o corte de spoiler.

## Orbe verde
- **Fato (vault e imagem da mesa):** a pedra verde gravada, o medalhão, os circuitos e as duas faixas acesas; onde apareceu (S012), quem pegou e o sumiço com Paimon (entre a S019 e a S021).
- **Inventado, a confirmar com o usuário:** o suporte; os anéis girarem; o orbe abrir; tudo o que há dentro (pétalas, engrenagens, a pedra lapidada); as runas, que não querem dizer nada; os sons. A página diz que nenhum relato conta de alguém que o tenha aberto.

## Luva do doutor
- **Fato:** o desenho (arte da mesa do Weisel): couro marrom rasgado no punho, três chapas pequenas, a chapa comprida com duas pedras e a das costas da mão com a terceira; o polegar de fora. As melodias entalhadas, "nunca iguais", e o compositor com oito filhas (S005). A cratera e o coma (S022 em diante).
- **Pedido do Mestre:** ter a luva em 3D. O vault não a cita em texto: não se sabe para que serve nem se ela sobreviveu à explosão.
- **Inventado:** as pedras tocarem, a mão de luz, a pauta dos cinco dedos, o cordão de trás, o mínimo de fora e os sons.

## Pedra negra
- **Fato:** o cristal negro com violeta por dentro (arte da mesa); caiu de Skrarag na Igreja de Solis (S017); Sonata a usou; Struude a levou; é um fragmento do Tenebriun. As duas luzes brancas vêm da arte "O Tenebriun".
- É o que a mesa chama de "o cristal" (confirmado pelo usuário em 26/12/2026), embora o vault não use esse nome.
- **Inventado:** ela se partir, o vão com as duas luzes lá dentro e os sons.

## Lampião das almas
- **Fato:** a forma e a luz ciana (arte da mesa); ficou no chão quando Sonata morreu e Kael o pegou; foi aberto na igreja e Seraphina falou com Mike (S019).
- **Inventado:** a corrente, a portinhola (a arte não mostra por onde abre), as almas em fitas de luz e os sons.

## Sinete da rainha
- **Fato:** o anel de prata, a face em hexágono, a serpente sobre raios (imagem da mesa); o cofre, a oferta de Kromo e o sumiço no trem.
- **Inventado:** a carta, a cera vermelha e os sons. O nome que aparece no arquivo da imagem foi piada de jogador: não use no site.
