# O mapa 3D

Um papiro numa mesa escura. Ele se desenrola, a terra sobe do papel e o lampião segue o mouse. O mesmo papiro abre na landing (seção "O mundo") e em `/mapa`.

## Mapas que existem
| id | O que é | Planta gerada por |
|---|---|---|
| `selderom` | o mapa-múndi (a arte vem do vault) | `node scripts/relevo.mjs` |
| `serentia` (Lys), `mirlana` | cidades, lidas da arte em `content/mapas/` | `node scripts/cidade.mjs <id>` |
| `cratera` | a cratera da grande explosão, no fim do arco I (S021 e S022). Desenhada por código | `node scripts/cratera.mjs` |

Os scripts gravam em `public/mapas/` (versionado). Todos aceitam `--debug <png>`. São determinísticos: rodar de novo dá o mesmo arquivo.

Estradas, lagos, vilarejos, o traçado da ferrovia, moinhos, faróis, muros e barcos do mapa-múndi são **cenário inventado**, com autorização do usuário. Não viram fato da campanha.

## Mexer nos lugares
- **Pino, texto, acontecimentos:** `content/mapa.json`. `/mapa?editar` copia a coordenada do clique. `sessao` esconde o lugar de quem está antes dela.
- **Lugar em que se entra:** `"lugar": "<id>"` no pino põe o botão "Entrar" na ficha e leva a `/lugares/<id>` (ver `docs/CONTEUDO.md`).
- **Construção feita à mão:** `src/map/maquete/marcos.ts` (e `cratera.ts`). A chave é o `id` do pino; o que começa com `_` é só cenário. Medidas em pixels da arte.
- **Cidade nova:** arte em `content/mapas/`, traçado em `scripts/lib/cidades.config.mjs`, `node scripts/cidade.mjs <id>`, mapa em `content/mapa.json`, marcos em `marcos.ts`, posição em `NO_MUNDO` (`src/map/Cena.tsx`) e `"mapa": "<id>"` no pino do mapa-múndi.
- **Mudou o formato do relevo?** `FAIXA` e `FUNDO` são iguais em `scripts/lib/relevo.mjs` e `src/map/medidas.ts`. Suba `VERSAO` em `src/map/planta.ts`.

- **Ferrovia de Sorvine:** o traçado está em `FERROVIAS` (`scripts/relevo.mjs`). Mudou? Rode o script e suba `VERSAO` em `src/map/planta.ts`. O leito, os trilhos e as estações saem de `src/map/maquete/ferrovia.ts`; os trens, de `Trens` (`Efeitos.tsx`). O anel passa por Mirlana, pelos vilarejos e por Arindor. O ramal de Krondur está partido no rio porque a linha foi destruída (S033, S064). Se a mesa a consertar, o ramal precisa perder o `corte` e entrar num anel: trem só anda em linha `fechada`.

## Como funciona
1. `planta.ts` encomenda o mapa à **oficina** (`oficina.ts`, num worker): ela decodifica o relevo, ergue as construções, tece a malha e planta o bosque. Nada disso trava a página. `oficina.ts`, `medidas.ts`, `construtor.ts`, `marcos.ts` e `cratera.ts` **não podem importar three nem usar DOM**.
2. `maquete/assar.ts` **pinta a folha uma vez**, em três texturas, em tiras de poucos milissegundos, esperando a placa terminar cada uma.
3. `maquete/acervo.ts` guarda tudo por renderizador. Entrar de novo num mapa não monta, não compila e não pinta outra vez.
4. `MapPage.tsx` adianta os mapas vizinhos quando a cena sossega (`Preparo`): uns 10 segundos de tiras curtas. Clicou antes? O destino passa na frente da fila.
   O `Vigia` baixa a nitidez depois de 5 s abaixo de 50 FPS e devolve depois de 15 s bons.
5. `Cena.tsx` cuida da câmera, da descida e da subida, dos rótulos e do lampião. Nada vai à tela antes de os shaders compilarem.

## O que não pode voltar a acontecer
Medido em GPU Intel integrada, 1440×900, com vsync:
- **Não calcule no shader de cada quadro o que é parado.** Vai para a pintura (`assar.ts`).
- **Não mude o número de luzes da cena.** O three recompila todos os materiais. Clarão é uniforme (`uClarao`), não `pointLight`.
- **`compileAsync` não cobre os materiais de sombra.** Material novo com sombra entra em `compilar` (`acervo.ts`). Na landing, `compilar` recebe `calma` e faz um material por vez, nas pausas da rolagem.
- **Não descarte material nem geometria ao trocar de mapa.** O próximo teria de fazer tudo de novo.
- **O ritmo da pintura só se mede com pressa** (`trabalhar`, em `assar.ts`). No silêncio, a espera inclui o quadro da cena: a tira parece lenta, encolhe, e a pintura das vizinhas passa de um minuto roubando FPS de quem está parado.
- **Canvas dentro da página que rola leva `resize={{ scroll: false, debounce: 0 }}`.** O padrão do R3F só mede o canvas depois de 50 ms sem rolagem, e ele acaba nascendo na chegada.
- **Imagem grande se reduz no worker** (`imagem`, em `oficina.ts`). Subir 4000 x 3000 para a placa prende a página no meio da rolagem.
- Trocar de mapa: pior quadro abaixo de 60 ms. Antes desta estrutura, a página parava de 3 a 4 segundos.

## Medir
```bash
# captura e procura de engasgo: como no navegador de verdade
node scripts/dev/shot.mjs "http://localhost:5173/mapa?cidade=mirlana" /tmp/v/m --gpu --vsync --steps "wait:6000;shot"
# quadros por segundo, sem limite
node scripts/dev/shot.mjs http://localhost:5173/mapa /tmp/v/m --gpu --steps "wait:9000;fps:2000"
```
`/mapa?medir` expõe `window.__cena` (`gl`, `scene`, `camera`) no build de produção. Abertura, trocas e FPS parado: `node scripts/dev/engasgo.mjs mapa|parado <url>`. FPS caiu sem motivo? `engasgo.mjs placa` mostra quem mais usa a placa. O roteiro inteiro está na skill `otimizar`.
