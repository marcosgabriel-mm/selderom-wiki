@AGENTS.md

## Notas para o Claude Code
- Antes de mexer em UI, leia `docs/ESTILO.md`. Antes de mexer em conteúdo da campanha, leia `docs/CONTEUDO.md`.
- Use as skills de `.claude/skills/` sempre que a tarefa se encaixar. Elas já aplicam as regras acima.
- O MCP do Playwright não abre janela nesta máquina. Para validar o visual, use `scripts/dev/shot.mjs` (ver a skill `validar-visual`).
- Não espere processo externo com `sleep` ou laço. No Compozy, use `compozy__terminal_exec` com `compozy__monitor_create`.
- Ao terminar, diga o que mudou, como foi verificado (com o caminho das capturas) e o que ficou pendente.
