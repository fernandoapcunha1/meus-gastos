# Meus Gastos

App privado de financas pessoais. Plano e status em [docs/PLANO.md](docs/PLANO.md).

- `apps/mobile`: app Expo / React Native.
- `apps/api`: API Node.js (Fastify) que guarda as credenciais e fala com a Pluggy.
- `packages/shared`: tipos compartilhados.

## Configurar

Requer Node.js 24+ e Git.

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
npm run sync               # sincroniza a Pluggy com o banco local (data/meus-gastos.db)
npm run dev:api            # API em http://127.0.0.1:3000
npm run dev:mobile         # app
npm test
npm run typecheck
```

## Rotas

| Rota | Token | Retorna |
|---|---|---|
| `GET /health` | nao | status da API |
| `GET /api/items` | sim | conexoes e status (direto da Pluggy) |
| `GET /api/accounts` | sim | contas e cartoes (do banco local) |
| `GET /api/transactions?accountId=&from=&to=&limit=` | sim | transacoes do banco local, mais recentes primeiro; todos os filtros opcionais |
| `POST /api/sync` | sim | sincroniza agora e retorna as contagens |

A API tambem sincroniza sozinha ao iniciar e a cada `SYNC_INTERVAL_HOURS` (padrao 6).

## Dados

- Banco SQLite em `data/meus-gastos.db` (fora do Git). Valores gravados em centavos.
- `amount` ja vem normalizado: **negativo = dinheiro saindo**, positivo = entrando, em conta e em cartao.
- Compras internacionais: `amount` em reais e `originalAmount`/`originalCurrency` com o valor original.
- Sincronizacao incremental: a primeira busca todo o historico; as seguintes, os ultimos 30 dias
  desde a ultima sync. Regravar a mesma transacao atualiza, nunca duplica.

Enviar `Authorization: Bearer <API_TOKEN>`.
