---
name: gerar-arte
description: Cria artes no estilo do Selderom (nanquim com aguada, em camadas para parallax) — retratos de jogadores, Filhas, NPCs e cenários/lugares. Escreve o prompt para o gerador de imagens do usuário, depois recorta, monta no site, valida e leva as imagens para o vault. Use para "faz o prompt do X", "arte nova para o personagem/lugar Y", "mandei as imagens, monta", "cenário da taverna".
---

# Gerar arte

O usuário gera as imagens num gerador externo (chat com imagem). Você escreve o prompt, ele gera e salva em `~/Imagens/personagens` (ou outra pasta que ele disser), e você recorta, monta e valida. **Um personagem ou lugar por vez.** O prompt vai no chat, em bloco de código, pronto para colar.

Com o ok dele para gastar, você mesmo gera: `node scripts/gerar.mjs <pasta> <bloco> --teto=<US$>` (custo, erros comuns e como consertar só uma mão em `docs/PROMPTS-PERSONAGENS.md`, "Gerar pela API").

## Estilo da casa (não negociável)
- **Nanquim com aguada:** ink linework with muted watercolor wash, desaturated palette, painterly torn cloth edges.
- **Uma cor de acento só**, a `corAcento` do personagem (`content/personagens.json`) no objeto marcante. O resto em preto, cinza, marrom e osso.
- **Fundo cinza-claro liso**, sem cenário, sem texto, sem moldura (é o que o `recortar.mjs` limpa bem).
- **Formato vertical** (retrato). Horizontal fica pequeno no arco e exige `escala`.
- **Corpo inteiro com margem** em volta. Figura cortada na borda vira linha reta no site (dá para salvar com `esfumar`, mas evite).
- **Pose dinâmica no meio da ação**, câmera baixa, três quartos, luz de cima e de lado com metade do rosto na sombra.
- Referência de estilo: o retrato do Mike (`vault/Imagens/Geradas/mike-arqueiro-apos-o-disparo.png`).

## Personagem: duas camadas
1. **Figura:** o personagem sozinho.
2. **Frente:** o objeto do efeito dele (flechas, corrente, brasas, vento...), voando na direção do texto. Anda mais que a figura no parallax.
Névoa/fundo **não**: o efeito WebGL da seção já faz a atmosfera.

**Direção:** jogador de índice par fica à esquerda e age para a **direita**; ímpar fica à direita e age para a **esquerda** (sempre na direção do texto). Confira o índice no array de `content/personagens.json`.

**Como o usuário gera:** chat **novo por personagem** (no chat de outro, o gerador mistura traços), anexando **só a imagem atual do personagem** (aparência, do vault). O estilo vem do texto do prompt, e isso tem funcionado. A camada 2 sai **no mesmo chat**, logo depois, para herdar traço e cor. Plano B, se vier fora do estilo: anexar também o retrato do Mike como primeira imagem e dizer "use the first image only for art style".

### Modelo da camada 1
```
Redraw the character from the attached image as a new illustration.
Art style: ink linework with muted watercolor wash, desaturated palette, painterly torn cloth edges, dark fantasy character concept art.
Use the attached image only for the character's design: keep <traços que identificam: cabelo, rosto, roupa, armas, objetos>. Do not copy the attached image's <estilo dela> or its static pose.

Character: <nome>, <raça, idade, porte>, <expressão>.
Weapon/props: <o que segura>.

Pose: dynamic, <ação no meio do movimento>, moving toward the <LEFT|RIGHT> side of the frame, <tecido/cabelo reagindo ao movimento>.
Three-quarter view, low camera angle, vertical portrait format, figure fills 85% of the frame height, full figure visible from head to boots with generous empty margin around it.
Light from above and to the side, half of the face in shadow.
Single accent color: <nome> <#hex> on <objeto>. Everything else <cores neutras>.

Plain flat light grey background, no scenery, no text, no frame, no watermark.
```
### Modelo da camada 2
```
Now draw only the front layer for this same illustration, in the same style:
<objeto do efeito> flying toward the viewer and toward the <LEFT|RIGHT>, <detalhes>, the closest pieces large and slightly blurred.
<#hex> accent on <onde>, everything else muted.
No character, nothing else in the frame, vertical format, plain flat light grey background, no text.
```
Fatos do personagem: `descricao`/`info` em `content/personagens.json` e a nota no `vault/`. Não invente objeto que contradiga o vault; se acrescentar (lampião, ampulheta), que venha do vault.

## Cenário / lugar: três camadas
Para lugares (taverna, igreja, cidade, ruína), pense em profundidade:
1. **Fundo:** céu, horizonte, silhueta distante. Pode ter cor de fundo cheia (não recorta).
2. **Meio:** o lugar em si (prédio, rua, salão), fundo cinza liso para recortar.
3. **Frente:** primeiro plano que passa perto da câmera (galhos, colunas, lanternas, poeira), fundo cinza liso.

```
Dark fantasy environment illustration, ink linework with muted watercolor wash, desaturated palette.
<Layer: background | middle | foreground> of a parallax scene of <lugar>, <época/clima/hora>.
<O que entra nesta camada e só ela>. <Para meio e frente:> isolated on a plain flat light grey background, nothing behind it.
Single accent color: <cor da cena, ex. lampião #37f8fb só em detalhe>.
Wide 3:2 format, no characters, no text, no frame.
```
Use a imagem atual do lugar no vault como referência de aparência. As três camadas no mesmo chat. Para o site: hoje só jogadores e quadros têm camadas; usar cenário em camadas em outra seção é mudança de UI (leia `docs/ESTILO.md` antes e combine com o usuário).

## Quadro de grupo (galeria e landing)
Pôster em camadas: fundo, vilã enorme, trio de trás, trio da frente. O padrão está em `~/Documentos/arte-wik` (um `prompt.txt` por quadro) e em `docs/CONTEUDO.md` → Quadros.
- **Uma imagem por camada, no máximo três pessoas em cada.** Com seis de uma vez o gerador troca roupa e perde dedo. Anexe o retrato de cada pessoa e diga quem é quem pela ordem.
- Figura e vilã em fundo cinza liso; céu ou lugar em 2:3 ou 3:2 cheio. Sem texto na imagem: o nome do arco é do site.
- Peça **mãos fechadas ou ocupadas** (arma, bolso, luva). Mão aberta foi onde faltou dedo nas duas vezes.
- Corda, corrente e capa precisam acabar dentro do quadro, senão viram corte reto.
- Receita em `QUADROS` (`scripts/quadro.mjs`): `recorte`, `pe` (onde a figura entra na sombra), `sombra` (a cor do pé), `tinta` (fumaça pintada em papel cinza), `poupa` (aro claro que é para ficar), `leve`. Confira a borda em zoom: o fio claro do papel vira pontilhado sobre fundo escuro.

## Montar (depois que o usuário manda)
1. Olhe as imagens (Read) e diga o que ficou bom e o que falhou, antes de mexer. Amplie **cada mão** e conte os dedos em voz alta, um por um: cinco com o polegar, e se só aparecem quatro, o polegar tem de estar mesmo atrás (já passou mão com seis). Dedo sobrando se apaga à mão; dedo faltando pede imagem nova; siga cada braço do ombro ao pulso; veja se peito e quadril apontam para o mesmo lado.
2. NPC, vilão ou Filha: escreva uma receita em `scripts/nanquim.mjs` (ela chama os passos abaixo e fica versionada). Jogador: recorte à mão em `public/recortes/<id>/`:
   - Figura: `node scripts/recortar.mjs <img> public/recortes/<id>/figura.webp [tol] --ilhas`
     - `--ilhas` limpa fundo preso (vão de corrente, dentro do arco). Se abrir buraco em roupa clara, baixe a tolerância (ex. `30`) ou use `--ilhas=0.004` (só manchas grandes).
     - `--fino` tira o fio cinza da borda e limpa raio ou chama fina (cor pura + transparência). Use em figura com pena, pano rasgado ou brilho; com ele, `--ilhas=0.00002` limpa também os vãos pequenos. Lâmina ou chama larga e colorida pede também `--luz=60` (sem ele, a ponta da foice do Kael escurecia).
     - Sombra de chão virou borrão claro? Suba a tolerância (ex. `52`) e/ou use `"esfumar": true`.
     - Imagem horizontal ou quadrada: `.trim()` com sharp e `"escala"` no JSON (1.4 horizontal, 1.28 quadrada).
   - Frente sólida (flechas, corrente): mesmo comando. Frente de brilho/desfoque (brasas, vento, fumaça): `--suave` (tol 18–34; menor = mais opaco). Espírito ou luz mais clara que o fundo (o Tito): `--claro` (tol ~20), que deixa o corpo translúcido por igual.
   - Sobrou um pontinho claro num rasgo ou numa fresta? `--vaos=x:y,x:y` abre só os pontos indicados (coordenadas da imagem original).
   - Fundo claro entre cachos ou chuvisco em volta de cabelo escuro? `scripts/vaos.mjs` sobre o recorte pronto (`--ver` antes; `--fora` protege rosto e metal; `--fios` limpa a beira dos fios).
   - **Tom:** meça com `node scripts/tom.mjs <recorte>` e compare com os outros ativos. Preto acima de 8 ou saturação abaixo de 25% parece desbotado ao lado da série: corrija com `--preto`, `--branco` e `--cor`, olhe lado a lado e anote a dose em `docs/PROMPTS-PERSONAGENS.md`. Não use filtro CSS para isso (pesa na troca de jogador).
   - Espelhe com sharp `.flop()` se a direção estiver trocada.
   - Confira o recorte sobre a cor da seção (sharp `flatten({background: cor})`) antes de montar.
3. `content/personagens.json`: `recorte`, `esfumar?`, `escala?`, `camadas: [{ src, x, y, largura (% do arco), prof (~2), giro, voo [vw, vh], desfoque (~0.5), esfumar }]`. Comece a frente saindo da mão/arma, sem cobrir rosto nem texto.
   Depois de qualquer recorte novo, `npm run content` redesenha sombra, tom e reflexo do retrato (`public/media/assado/`); sem isso a landing mostra o antigo.
4. Valide (skill `validar-visual`): desktop 1440×900 e celular 390×844. Rolagem do jogador `i`: `document.getElementById("jogadores").getBoundingClientRect().top + scrollY + innerHeight*(i + 0.5)`. Olhe as capturas; ajuste x/y/largura até a frente não tapar rosto nem texto.
5. Mortos (sépia + vela) e ausentes (desbotado) saem sozinhos do `npm run content`, inclusive na camada da frente. Gere sempre com cor normal.
6. `npx tsc -p tsconfig.json --noEmit`; sem erro novo no console.

## Levar para o vault
O vault original é do usuário e só recebe imagem nova assim (regras em `~/Downloads/seldrom/Imagens/README.md`):
- Imagem gerada por IA → `~/Downloads/seldrom/Imagens/Geradas/`, nome kebab-case sem acento, prefixo do personagem (`kael-corrente-em-arco.png`).
- **Nunca** sobrescreva (`cp --update=none` + confira com `cmp`), nunca na raiz de `Imagens/`, nunca apague a original da pasta do usuário.
- Depois `npm run sync` e confira `git status --short vault` (só as imagens novas).
Na resposta, liste origem → destino.

## Ao terminar
Diga o que mudou, caminho das capturas, e passe o **próximo prompt** se o usuário estiver numa série. Prompts e status da série dos jogadores: `docs/PROMPTS-PERSONAGENS.md`.
