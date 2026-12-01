# Prompts de arte: personagens de Selderom

Guia para gerar as splash arts dos personagens dos jogadores num padrão único, no estilo de key art de jogo de herói (referência: [Astra: do rascunho à Ilustração Principal](https://playvalorant.com/pt-br/news/dev/astra-do-rascunho-a-ilustracao-principal/)).

## Como usar

1. Abra um chat novo no gerador.
2. Anexe a **imagem final do Mike** como referência de estilo (a partir do segundo personagem).
3. Cole o **Bloco de estilo** e, logo abaixo, o **bloco do personagem**.
4. Peça primeiro **4 variações de pose** (rascunho barato), escolha uma e só então refine e corrija.
5. Corrija mãos, armas e cordas com uma edição pontual (veja "Prompt de correção" no fim).

Regras do site, que valem para todos:
- **Fundo preto sólido** (`#000000`). Nunca "transparent", que gera um xadrez falso. O recorte é feito no build.
- **Nenhum texto na imagem.** Nome, descrição e fala ficam no site.
- **Lado do quadro:** os personagens alternam entre esquerda e direita na página. A arma ou o gesto aponta **para fora**, contra o lado do texto. Peça a pose já espelhada; não espelhe a imagem depois.
- **Cor de destaque única** por personagem: ela aparece na luz de contorno e nos elementos soltos, e é a mesma cor do fundo da seção no site.
- **Elementos soltos** (flechas, sombras, brasas…) também são pedidos **em arquivos separados**, para o efeito de parallax com o mouse (veja "Folha de elementos").

---

## Bloco de estilo (cole sempre)

```
STYLE: Dynamic character key art / splash art for a dark fantasy RPG, in the style of hero-shooter agent key art. Painterly cel-shading with hard-edged, flat shadow shapes, bold readable forms, limited palette, high contrast, thin colored rim light in the character's accent color. Clean, confident linework, not overly detailed.

COMPOSITION: The pose and camera tell the character's personality and role, not just show the body. Striking, original silhouette that reads clearly even as a solid black shape. Dynamic body tilt, strong foreshortening with a wide-angle 24mm lens, the closest element (weapon or hand) large toward the camera. Figure is large and cropped, bleeding off the frame edges (cut around mid-thigh or waist). Face oriented toward the camera.

TECHNICAL: Solid flat pure black #000000 background filling the entire frame. No checkerboard, no transparency grid, no scenery, no text, no logo, no watermark, no border. Correct anatomy, five fingers per hand. Vertical 4:5 aspect ratio, high resolution.
```

---

## 1. Mike Bluefin (prompt completo, pronto para testar)

- **Sensação:** "foco frio: ele já te tem na mira"
- **Lado no site:** esquerda (a flecha aponta para a direita e para a frente)
- **Cor:** azul `#3a7bd5`

```
STYLE: Dynamic character key art / splash art for a dark fantasy RPG, in the style of hero-shooter agent key art. Painterly cel-shading with hard-edged, flat shadow shapes, bold readable forms, limited palette, high contrast, thin cold blue (#3a7bd5) rim light. Clean, confident linework, not overly detailed.

CHARACTER: Mike Bluefin, human ranger archer, around 30 years old. Messy dark brown hair, short full beard, intense grey-brown eyes. Dark navy-blue hood and torn scarf-cape, worn brown leather armor with crossed straps and silver buckles, leather bracers, fingerless gloves, back quiver with white-fletched arrows, wooden recurve bow with leather-wrapped grip.

POSE & CAMERA: Rapid-fire moment. He has JUST released two arrows and is already drawing a third one, aiming toward the viewer at a slight angle (arrow pointing out of the frame toward the right). Strong foreshortening, wide-angle 24mm lens, slightly low camera, 3/4 view: the bow hand and the nocked arrowhead are large and closest to the camera; his face is behind the arrow, looking down the shaft straight into the lens, cold and focused. Body leaning forward into the shot, torn navy cape whipping to the side. Figure cropped at the waist, bow limb leaving the top edge.

ELEMENTS: Two (or three) arrows already in flight IN FRONT of him, between him and the viewer, closer to the camera than his body, at slightly different depths and angles, flying out of the frame toward the viewer. Each has a short sharp motion-blur streak and a faint cold blue (#3a7bd5) energy trail behind it. A few small blue spark shards and one loose white feather drifting. Elements must not cover his face.

BOWSTRING & ARROW: The bowstring is one straight, taut line connecting the drawing hand to the TOP TIP and BOTTOM TIP of the bow limbs. The nocked arrow rests on the side of the bow grip, not crossing in front of the fist.

TECHNICAL: Solid flat pure black #000000 background filling the entire frame. No checkerboard, no transparency grid, no scenery, no text, no logo, no watermark. Correct anatomy, five fingers per hand. Vertical 4:5 aspect ratio, high resolution.
```

**Elementos separados (parallax):** veja "Folha de elementos" com `ACCENT = cold blue #3a7bd5` e `PROPS = 5 arrows with white fletching at different angles and sizes, 3 loose white feathers, small blue spark shards`.

---

## 2. Kael'Tharis

- **Sensação:** "você não sabe de onde ele vai sair"
- **Lado:** direita
- **Cor:** violeta `#7b4fd1` (com preto e cinza)
- **Base:** elfo negro, 250 anos, 1,80 m, capuz escuro, capa longa preta, faixa marrom na cintura, adagas.

```
CHARACTER: Kael'Tharis, dark elf (drow) rogue, 250 years old, tall and lean. Dark grey-violet skin, sharp elven features, pointed ears, face mostly hidden in the shadow of a deep black hood, only the lower face and faintly glowing violet eyes visible. Long black layered cloak, dark fitted clothes, brown cloth sash at the waist, bracers, twin daggers.

POSE & CAMERA: He is half-emerging from his own shadow: the lower body and cloak dissolve into living black smoke, one dagger thrust toward the camera (closest element), the other held low in reverse grip. Leaning in from the left side of the frame toward the viewer, as if stepping out of darkness right in front of you. Low camera, wide-angle foreshortening, 3/4 view, weapon pointing toward the left edge.

ELEMENTS: Tendrils of black shadow with violet (#7b4fd1) edges curling around him and reaching toward the camera; a few shadow afterimages of his silhouette behind him; tiny violet embers.

ACCENT COLOR: violet #7b4fd1 rim light.
```

**PROPS:** `4 tendrils of black living shadow with violet edges, 2 ghostly shadow afterimages of a hooded silhouette, small violet embers, 2 thrown daggers`

---

## 3. Paimon

- **Sensação:** "algo que veio de um lugar onde não deveria haver vida"
- **Lado:** esquerda
- **Cor:** vermelho-sangue `#c0262d`
- **Base:** tiefling, 511 anos, 1,90 m, pele vermelho-sangue, cabelo preto, chifres, cauda, terno risca de giz vinho, gravata com **pingente de pérola negra em ouro**, sorriso enigmático; "emergiu da sombra eterna".

```
CHARACTER: Paimon, tiefling, 511 years old, very tall (1.90 m) and imposing, broad heavy build, elegant. Blood-red skin, slicked black hair, dark curved horns, long red tail, sharp knowing eyes, an enigmatic closed-mouth smile. Impeccable dark burgundy pinstripe three-piece suit, dark tie with a black pearl pendant set in gold, black gloves.

POSE & CAMERA: Calm, absolute confidence. He steps forward out of a wall of darkness, one gloved hand extended toward the camera, palm up, as if offering a deal, with the black pearl floating just above his palm (closest element). Head slightly tilted, looking down at the viewer. Low camera, wide-angle foreshortening, 3/4 view, hand reaching toward the right edge.

ELEMENTS: Thick red-tinted smoke pouring from behind him, glowing red (#c0262d) ember cracks in the smoke, a few small black pearls and gold coins floating.

ACCENT COLOR: blood red #c0262d rim light.
```

**PROPS:** `3 swirls of dark red smoke, 4 small floating black pearls with gold settings, 5 gold coins, red embers`

---

## 4. Bhalin

- **Sensação:** "o calor da cozinha e da forja numa pessoa só"
- **Lado:** direita
- **Cor:** âmbar `#e8913a`
- **Base:** anão robusto, 1,35 m, cozinheiro, pele bronzeada, cabelo e barba castanho-escuros longos e trançados, olhos azul-cristalino, avental de couro manchado, túnica verde-oliva, botas pesadas, cinto com facas de chef, pingente em gota d'água.

```
CHARACTER: Bhalin, dwarf cook, short (1.35 m) and very stout, muscular forearms. Tanned skin, dark brown hair and a long beard both in thick braids, crystal-clear blue eyes, a warm but fierce grin. Stained leather apron over an olive-green linen tunic, heavy leather boots, belt full of chef knives, a small water-drop pendant.

POSE & CAMERA: Mid-action flambé: he tosses a cast-iron pan toward the camera, flames erupting from it (closest element), a cleaver in the other hand. Low camera close to the ground so he feels big, wide-angle foreshortening, 3/4 view, pan thrust toward the left edge.

ELEMENTS: Burst of cooking fire, flying embers and sparks, curling steam, a couple of tossed ingredients (a pepper, a sprig of herbs) mid-air.

ACCENT COLOR: amber #e8913a rim light.
```

**PROPS:** `bursts of flame, 10 amber embers and sparks, 3 curls of white steam, 2 chef knives, a red pepper, a sprig of herbs`

---

## 5. Corvo

- **Sensação:** "uma máquina antiga que não deveria estar acordada"
- **Lado:** esquerda
- **Cor:** cobre incandescente `#d0682e`
- **Base:** Renascido do Aço, 61 anos, 1,60 m, 752 kg (corpo de metal); na arte atual: máscara de crânio com chifres, manto escuro esfarrapado, cajado com lâmina curva e gema laranja.

```
CHARACTER: Corvo, a "Steel-Reborn": a living construct of dark iron and copper in a short (1.60 m) but impossibly heavy body. Face is a horned bone-white skull mask with glowing copper eyes. Wrapped in a tattered dark grey hooded robe; metal joints, rivets and gears visible at the wrists and neck. Carries a long staff ending in a curved crescent blade with a glowing orange gem.

POSE & CAMERA: He plants the staff and leans forward, the crescent blade sweeping toward the camera (closest element), skull mask tilted, staring straight at the viewer. Robe flaring. Low camera, wide-angle foreshortening, 3/4 view, blade pointing toward the right edge.

ELEMENTS: Small brass gears and cogs breaking loose and floating, black metal crow feathers drifting, faint copper sparks.

ACCENT COLOR: glowing copper #d0682e rim light.
```

**PROPS:** `6 brass gears of different sizes, 5 black metal crow feathers, copper sparks, 2 rivets`

---

## 6. Morgana Castellano

- **Sensação:** "ela não luta: ela decide quem cai"
- **Lado:** direita
- **Cor:** ouro `#d4a73a`
- **Base:** nobre rica, humana, 33 anos, 1,78 m; na arte atual: cabelo branco-prateado, terno preto com botões dourados, capa escura com gola de pele e forro vermelho, luvas douradas, gema roxa.

```
CHARACTER: Morgana Castellano, wealthy human noblewoman, 33 years old, tall (1.78 m), elegant and dangerous. Long silver-white hair, sharp eyes, a faint confident smirk. Tailored black suit-dress with gold buttons, long dark cape with a black fur collar and deep red lining, gold gauntlet-gloves, a purple gem brooch.

POSE & CAMERA: Looking down at the viewer with disdain, one gold-gloved hand extended toward the camera with the palm down, dropping a gold coin (closest element), as if paying for someone's fate. Cape flowing. Camera slightly low and wide-angle so she towers over the viewer, 3/4 view, hand reaching toward the left edge.

ELEMENTS: A cascade of gold coins and a few playing cards (all aces) falling around her, small purple gem shards glinting.

ACCENT COLOR: gold #d4a73a rim light.
```

**PROPS:** `8 gold coins at different angles, 4 playing cards, 3 small purple gem shards, gold sparkles`

---

## 7. Za'drak

- **Sensação:** "nasceu há 17 dias e já é perigoso"
- **Lado:** esquerda
- **Cor:** verde infernal `#5fd35a`
- **Base:** Sorian (meio-demônio), 17 dias de vida, 1,65 m, 87 kg; na arte atual: pele roxa, chifres pequenos, asas de morcego, um olho brilhando branco, cabelo castanho bagunçado, sorriso com presas, jaqueta marrom.

```
CHARACTER: Za'drak, a Sorian (half-demon) who is only 17 days old but looks like a young man, 1.65 m, solid build. Dusky purple skin, messy brown hair, small dark horns, pointed ears, large leathery bat wings, one eye glowing pure white, a wild fanged grin. Brown hooded jacket over a black shirt.

POSE & CAMERA: Mid-pounce toward the camera, wings spread wide and framing him, one clawed hand reaching toward the viewer (closest element), grin aimed straight into the lens: curious, feral, unpredictable. Wide-angle foreshortening, slightly high camera as if he is diving at you, 3/4 view, claw toward the right edge.

ELEMENTS: Wisps of green hellfire (#5fd35a) trailing from his claws and wing edges, small floating ember-runes, a few torn bat-wing membrane shreds.

ACCENT COLOR: hellish green #5fd35a rim light.
```

**PROPS:** `5 wisps of green hellfire, 6 small glowing green runes, green embers`

---

## 8. Annatar Erendil (falecido)

- **Sensação:** "o vento que ainda sopra depois que ele se foi"
- **Lado:** direita
- **Cor:** azul-céu esverdeado `#8fe3e0`
- **Base:** alto-elfo, 100 anos, 1,80 m, cabelo loiro longo, olhos castanho-escuros, pele clara; Predestinação da Guerra; **Brasão de Drachen (Vento)**; lotriano; arco e flechas, túnica branca e couro.
- No site ele recebe o filtro de "falecido". A arte é normal.

```
CHARACTER: Annatar Erendil, high elf warrior, 100 years old, tall (1.80 m). Long straight blond hair, dark brown eyes, fair skin, noble calm face. White and cream long tunic with brown leather vest, bracers and belts, a quiver of arrows, a longsword at the hip. On the back of his hand a glowing wind crest (a dragon-wing sigil).

POSE & CAMERA: He sweeps his crest hand toward the camera (closest element) and a gale bursts from it; hair and tunic whip violently in the wind, his other hand on the sword hilt. Serene, focused gaze into the lens. Wide-angle foreshortening, 3/4 view, hand toward the left edge.

ELEMENTS: Visible spiraling gusts of wind in pale teal (#8fe3e0), swirling leaves, a few feathers, thin air streaks.

ACCENT COLOR: pale sky-teal #8fe3e0 rim light.
```

**PROPS:** `4 spiral gusts of pale teal wind, 8 swirling leaves, 3 feathers, thin air streaks`

---

## 9. Ophilia (em coma)

- **Sensação:** "um sonho bonito que nunca acordou"
- **Lado:** esquerda
- **Cor:** rosa-sonho `#f4a6c6`
- **Base:** arqueira; o **coelho dela se transforma num arco espectral**; na arte atual: orelhas de coelho, cabelo branco com toques de verde-menta, olhos de cores diferentes (vermelho e azul), blusa clara de babados com colete verde.
- No site ela recebe o filtro de "em coma". A arte é normal, com um ar onírico.

```
CHARACTER: Ophilia, a young archer with soft rabbit ears, short wavy white hair with mint-green tips, heterochromia (one red eye, one blue eye), gentle dreamy expression. Cream ruffled blouse with a sage-green vest.

POSE & CAMERA: She draws a translucent spectral bow that is clearly made from her rabbit companion transforming (a ghostly rabbit shape stretching into the bow limbs), aiming toward the viewer at a slight angle; a glowing spectral arrow is the closest element. Her hair and clothes float as if underwater or in a dream. Wide-angle foreshortening, 3/4 view, arrow toward the right edge.

ELEMENTS: Floating dream bubbles, soft mist wisps, small glowing petals, all in dreamy pink (#f4a6c6) and pale mint.

ACCENT COLOR: dreamy pink #f4a6c6 rim light.
```

**PROPS:** `8 translucent dream bubbles of different sizes, 3 soft mist wisps, 6 glowing petals, 2 spectral arrows`

---

## Folha de elementos (parallax)

Os elementos soltos de cada personagem, em arquivos separados, para o site animar com o mouse:

```
Set of isolated game-art props on a solid flat pure black #000000 background, in the same painterly cel-shaded style as the attached reference. Each element separate, evenly spaced, not overlapping, not cropped. No text.
ACCENT: {cor do personagem}
PROPS: {lista de PROPS do personagem}
```

---

## Prompt de correção (edição pontual)

```
Edit the attached image. This is a correction pass, not a redesign. Keep exactly the same character, face, expression, pose, camera, crop, colors and art style.
FIX ONLY: {descreva o erro: corda do arco ligada às duas pontas / mãos com cinco dedos / arma inteira / etc.}
Background: solid flat pure black #000000, no checkerboard, no text.
```

---

## Ordem na página

| # | Personagem | Lado | Cor | Estado no site |
|---|---|---|---|---|
| 1 | Mike Bluefin | esquerda | `#3a7bd5` | ativo |
| 2 | Kael'Tharis | direita | `#7b4fd1` | ativo |
| 3 | Paimon | esquerda | `#c0262d` | ativo |
| 4 | Bhalin | direita | `#e8913a` | saiu |
| 5 | Corvo | esquerda | `#d0682e` | ativo |
| 6 | Morgana Castellano | direita | `#d4a73a` | ativo |
| 7 | Za'drak | esquerda | `#5fd35a` | saiu |
| 8 | Annatar Erendil | direita | `#8fe3e0` | falecido |
| 9 | Ophilia | esquerda | `#f4a6c6` | em coma |

> A ordem e o estado de cada um são provisórios. Confira a situação real (ativo, saiu, falecido) antes de fechar.
