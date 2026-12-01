---
name: deploy
description: Publica o site do Selderom na Vercel (build estático com vault/ versionado, rewrites de SPA e noindex). Use quando o usuário pedir para publicar, fazer deploy, ou atualizar o site no ar.
---

# Deploy (Vercel)

Pré-requisitos (uma vez, feitos pelo usuário): conta Vercel; `npx vercel login`; repositório privado no GitHub ligado ao projeto **ou** deploy direto pela CLI.

1. Garanta `npm run build` verde localmente (gera `public/data`, typecheck e `dist/`).
2. `vault/` precisa estar commitado (a Vercel não enxerga `~/Downloads`).
3. Commit e push. Com integração Git, a Vercel publica sozinha. Sem ela: `npx vercel --prod`.
4. Configuração do projeto na Vercel: Framework = Vite, Build = `npm run build`, Output = `dist`. `vercel.json` já tem rewrite de SPA e `X-Robots-Tag: noindex`.
5. Depois do deploy, valide a URL pública com `scripts/dev/shot.mjs` (landing + /wiki) e teste o login OpenRouter: o callback é `https://<domínio>/ia/callback`.

Nunca publique sem confirmação explícita do usuário. Publicar é ação externa.
