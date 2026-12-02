---
name: atualizar-conteudo
description: Atualiza o site do Selderom depois de uma sessão nova ou de mudanças no vault do Obsidian — sync do vault, regeneração do conteúdo, checagem de privacidade e links, ajuste de progresso/antagonistas e commit. Use quando o usuário disser que jogou uma sessão, atualizou o vault, ou pedir "atualiza o site".
---

# Atualizar conteúdo

Siga `docs/CONTEUDO.md`. Resumo operacional:

1. `npm run sync` — confira o resumo (arquivos copiados/ignorados).
2. Privacidade (tem que sair vazio):
   `grep -rE 'Fuyuki|Pipopirito|Yakkuni|emanuelgondim|pedro H\.|Xícara de Leite|\*\*ID\*\*' vault/ public/data/ || echo ok`
3. `npm run content` — anote links quebrados novos (os de notas excluídas de propósito são esperados).
4. Leia o resumo da sessão nova em `vault/Resumos/` e verifique se algo muda em:
   - `content/antagonistas.json` (filha revelada/morta) — **pergunte ao usuário antes de revelar**;
   - `content/personagens.json` (morte, saída, entrada; fala marcante nova com `fraseSessao`);
   - `content/progresso.json` (fim de arco; sessão avulsa entre arcos em `interludios`; revise o palpite e os motivos com a voz de `docs/ESTILO.md`). Atualize o número por extenso do título em `src/landing/sections/Progress.tsx`.
5. Valide com a skill `validar-visual` (no mínimo landing + /wiki + a nota da sessão nova).
6. Commit: `content: sessão N` (+ o que mudou). Deploy com a skill `deploy` se o usuário pedir.

Relate: sessão importada, mudanças nos JSON, links quebrados novos, capturas verificadas.
