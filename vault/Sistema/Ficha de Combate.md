---
tipo: sistema
status: confirmado
tags: [sistema, combate, ficha]
---

# Ficha de Combate

Campos da ficha: **Acerto · Dano (ex-Ataque) · Defesa · Equilíbrio · Característica (1) · Característica (2) · Técnica de Brasão · Sobrecarga · Arte Nobre de Brasão**

> Fonte: mensagens do mestre (Kaiser), 29/05/2024.

## Explicação de cada atributo

### Acerto
Bônus somado para tentar acertar um ataque. É definido pela [[Predestinação e Valores|predestinação]] e pela arma.

### Dano (antes chamado Ataque)
É o valor do dano de um golpe comum. Desde a **ATT 1.0.5** ([[Mudanças]]), o nome passou de *Ataque* para *Dano* e o cálculo mudou:

- **Base:** dados definidos pela arma ([[Armas e Valores]]), ex.: 1d6.
- **Bônus:** o valor de dano da [[Predestinação e Valores|predestinação]], somado ao dado, além de equipamentos e aprimoramentos.
- **Crítico:** dobra **somente a quantidade de dados** da arma, sem afetar os bônus de outras fontes.
- Pode ser reduzido por penalidades; essas alterações normalmente vêm de técnicas e são temporárias.

> Antes da ATT 1.0.5, o ataque era um valor fixo, sem rolagem de dano: com 10 de ataque, um golpe que acertava causava 10 de dano, e o crítico dobrava o total. Nas demais notas, "ataque" refere-se a esse valor de dano.

### Defesa
Funciona como uma barra de proteção para os pontos de vida: é um valor **subtraído do ataque alheio**.

> Exemplo: 10 de vida e 5 de defesa. Um inimigo com 6 de ataque causa apenas 1 de dano → Atq (6) − Def (5) = dano (1).

O dano pode ser reduzido em até 100%: se o oponente não tiver mais ataque do que você tem de defesa, não causa dano (e vale o inverso). A defesa é definida pela predestinação, pela arma e por alguns equipamentos. Algumas técnicas e características podem reduzir a defesa alheia.

### Equilíbrio
É a sua estabilidade em combate. Toda vez que você é acertado, perde **1 de equilíbrio**. Ao chegar a 0, você perde a postura de combate e o oponente o ataca **ignorando a defesa**. O mesmo vale para você contra o oponente.

O efeito dura **apenas um turno**; no turno seguinte a barra volta ao valor original (ou ao máximo no fim do combate). É definido pela predestinação e só aumenta subindo de nível e/ou com técnicas.

### Características
Habilidades **passivas** (sempre ativas) criadas pelo jogador e balanceadas pelo mestre. São únicas para cada personagem; as possibilidades são numerosas. Exemplos em [[Exemplos de Técnicas e Características]].

### Técnicas
Habilidades criadas pelo jogador e balanceadas pelo mestre. São usadas como uma ação e possuem **tempo de recarga** em turnos.

> Exemplo: uma técnica com 2 turnos de recarga usada no turno 1 só pode ser usada de novo no turno 4.

### Sobrecarga
Valor que **começa sempre zerado** (salvo característica que ofereça valor inicial). Ataques normais e técnicas geram sobrecarga. O valor máximo depende da predestinação e da Arte Nobre de Brasão.

### Arte Nobre de Brasão
A técnica máxima do personagem, criada pelo jogador e balanceada pelo mestre. Deve ser a parte mais crucial do conjunto de habilidades: uma explosão massiva de dano ou cura, um aprimoramento brutal de atributo etc. Muda o rumo do combate quando usada com sabedoria, mas exige encher a barra de sobrecarga e só pode ser usada de novo ao alcançar o máximo novamente.

## C.A., deslocamento e HP

- **C.A.:** 10 + valor de destreza. Equipamentos encontrados na mesa podem aumentá-la.
- **Deslocamento:** 9 metros por padrão. Alguns caminhos de predestinação oferecem multiplicador ou bônus.
- **HP:** cada caminho da predestinação tem um multiplicador próprio de HP (ver [[Predestinação e Valores]]).
