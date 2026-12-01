---
name: validar-visual
description: Valida visualmente o site do Selderom com capturas headless (landing, wiki, mapa) em desktop e mobile, checando erros de console e comparando com a identidade visual. Use antes de dar qualquer mudança de UI por pronta, ou quando o usuário pedir para "ver como ficou".
---

# Validar visual

O MCP do Playwright não abre janela aqui (sem display). Use os scripts:

```bash
# dev server: se não estiver rodando, suba com compozy__terminal_exec (npx vite --port 5173 --strictPort)
node scripts/dev/shot.mjs <url> /tmp/v/nome --size 1440x900 --steps "<passos>"
node scripts/dev/sheet.mjs /tmp/v/folha.jpg /tmp/v/nome-01.png /tmp/v/nome-02.png ...
```
Passos separados por `;` (nunca use `;` dentro de um passo): `wait:ms` · `enter` / `enter:som` (botões do loader; ignora se já entrou) · `scrollpx:N` · `scroll:0..1` · `move:x,y` · `eval:<expressão js>` · `shot`. O script imprime erros/avisos do console.

Roteiros prontos:
- **Landing completa:** `wait:5500;enter;wait:800;shot;move:300,450;move:1100,470;shot;scrollpx:1300;wait:1200;shot;scrollpx:4100;wait:1800;shot;scrollpx:11100;wait:2500;shot;scrollpx:12300;wait:1800;shot;scroll:0.86;wait:1500;shot;scroll:1;wait:6000;shot`
- **Wiki:** `/wiki`, `/wiki/teorias/estado-atual`, `/wiki/grafo`, `/wiki/canvas/teorias/teoria-llm` com `wait:3500;shot`.
- **Mobile:** repita com `--size 390x844`.

Revise as imagens (Read na folha de contatos) contra `docs/ESTILO.md`: paleta, tipografia, sobreposição de texto, legibilidade, cortes, erros. Relate o que viu com os caminhos das imagens. Não declare pronto sem ter olhado.
