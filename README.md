# Meus Gastos

App privado de financas pessoais. Plano e status em [docs/PLANO.md](docs/PLANO.md).

- `apps/mobile`: app Expo / React Native.
- `apps/api`: API Node.js (Fastify) que guarda as credenciais e fala com a Pluggy.
- `packages/shared`: tipos compartilhados.

## Configurar

Requer Node.js 22.9+ e Git.

```powershell
npm install
npm run hooks              # ativa o bloqueio de segredos no commit
Copy-Item .env.example .env
npm run token              # cole o resultado em API_TOKEN no .env
```

Preencha no `.env`: `PLUGGY_CLIENT_ID`, `PLUGGY_CLIENT_SECRET` e `PLUGGY_ITEM_IDS`.

## Usar

```powershell
npm run pluggy:check       # testa a conexao com os bancos
npm run dev:api            # API em http://127.0.0.1:3000
npm run dev:mobile         # app
npm test
npm run typecheck
```

## Rotas

| Rota | Token | Retorna |
|---|---|---|
| `GET /health` | nao | status da API |
| `GET /api/items` | sim | conexoes e status |
| `GET /api/accounts` | sim | contas e cartoes |
| `GET /api/transactions?accountId=&from=&to=` | sim | transacoes |

Enviar `Authorization: Bearer <API_TOKEN>`.
