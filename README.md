# Meus Gastos

App privado de financas pessoais. Plano e status em [docs/PLANO.md](docs/PLANO.md);
como foi construido em [docs/CONSTRUCAO.md](docs/CONSTRUCAO.md).
Para quem vai usar: [docs/INSTALAR.md](docs/INSTALAR.md) (instalar o APK) e [docs/GUIA.md](docs/GUIA.md) (como usar).

Funciona com bancos conectados pela Pluggy ou **so com lancamentos manuais** (contas criadas pelo
usuario, categoria sugerida por palavras-chave e aprendida com as correcoes).

O app roda **sozinho no celular** (banco SQLite local, sync direto com a Pluggy, backup
criptografado). O PC so serve para desenvolver e para configurar o celular (`npm run pair`).

- `apps/mobile`: app Expo / React Native.
- `packages/core`: toda a logica (banco, sync, calculos), usada pelo app e pela API.
- `apps/api`: API Fastify e scripts do PC (pair, backup, restore); opcional no uso diario.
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
npm run pair               # QR code para configurar o app (credenciais da Pluggy + dados atuais)
npm run update -- "texto"  # publica atualizacao do app sem APK novo (EAS Update, canal preview)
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
| `GET /api/summary?month=yyyy-mm` | sim | resumo do mes: entradas, gastos por grupo, guardado (aplicado - resgatado) vs meta, investido, saldo em conta |
| `GET /api/cards` | sim | por cartao: fatura aberta, ultima fatura fechada e proximas faturas (parcelas futuras) |
| `GET /api/investments?all=` | sim | investimentos ativos (do banco local); `all=true` inclui os resgatados |
| `GET /api/transactions?accountId=&from=&to=&limit=&includeFuture=` | sim | transacoes do banco local, mais recentes primeiro; sem parcelas futuras, a menos que `includeFuture=true` |
| `GET /api/transactions/:id` | sim | uma transacao, com grupo resolvido e origem (manual, regra, automatico) |
| `GET /api/transactions/:id/similar` | sim | quantas outras transacoes tem a mesma descricao normalizada |
| `PATCH /api/transactions/:id` | sim | corrige `group` e/ou `internal` (`null` volta ao automatico); `applyToSimilar: true` cria regra para as parecidas |
| `GET /api/goal` / `PUT /api/goal` | sim | meta mensal de economia (`{ "monthly": 3000 }`) |
| `GET /api/savings?months=` | sim | guardado por mes (aplicado - resgatado) e se bateu a meta |
| `GET /api/recurring` | sim | gastos que se repetem em 3+ dos ultimos 6 meses com valor parecido |
| `POST /api/sync` | sim | sincroniza agora e retorna as contagens |
| `POST /api/manual-transactions` | sim | lanca credito/gasto em um vale (`vale-refeicao`, `vale-alimentacao`) |
| `DELETE /api/manual-transactions/:id` | sim | apaga um lancamento manual (nunca transacoes da Pluggy) |

Exemplo de corpo para lancar um gasto no vale refeicao:

```json
{ "accountId": "vale-refeicao", "kind": "expense", "amount": 42.5, "date": "2026-12-07", "description": "Almoco" }
```

A API tambem sincroniza sozinha ao iniciar e a cada `SYNC_INTERVAL_HOURS` (padrao 6).

## Usar no celular (Tailscale)

1. Tailscale instalado e logado na mesma conta no PC e no celular.
2. Uma vez no PC: `tailscale serve --bg --http=3000 http://127.0.0.1:3000`
   (publica a API so dentro da sua rede Tailscale; desfazer: `tailscale serve reset`).
3. `npm run dev:api` e `npm run dev:mobile` (terminais separados); abra no Expo Go.
4. No primeiro uso o app pede a configuracao: rode `npm run pair` e escaneie o QR.
   O token fica no armazenamento seguro do Android.

## Servidor e backup

A API pode rodar 24h numa VM da Hetzner (~€4/mes), acessivel so pelo Tailscale com HTTPS: veja [docs/DEPLOY.md](docs/DEPLOY.md).
Backup diario criptografado com `BACKUP_PASSPHRASE` (`npm run backup`, `npm run restore`, `npm run backup:pull`).

## Dados

- Banco SQLite em `data/meus-gastos.db` (fora do Git). Valores gravados em centavos.
- `amount` ja vem normalizado: **negativo = dinheiro saindo**, positivo = entrando, em conta e em cartao.
- Compras internacionais: `amount` em reais e `originalAmount`/`originalCurrency` com o valor original.
- Vales (Alelo Refeicao e Alimentacao) sao contas `BENEFIT` com lancamentos manuais
  (`source: "manual"`); o saldo e a soma dos lancamentos e a sync da Pluggy nunca mexe neles.
- Contas manuais criadas pelo usuario sao `BANK` com `source: "manual"`: saldo = saldo inicial
  (`balance_cents`, nao conta como entrada) + lancamentos. Podem ser apagadas (vales inclusive).
- Grupo automatico: categoria da Pluggy > palavras-chave da descricao (`guessGroup`) > padrao do vale.
  No lancamento manual, escolher um grupo diferente do sugerido grava uma regra para a descricao.
  Lancamento manual em "Investimentos" e interno e conta como aplicado/resgatado na meta.
- Movimentacoes internas (`internal: true`): aplicacao/resgate de CDB/RDB, pagamento de fatura,
  transferencia entre contas proprias. Ficam fora de todos os totais; estorno no cartao abate dos gastos.
- Cartao: o "saldo" da Pluggy e o limite usado total (inclui parcelas futuras). A fatura aberta e
  calculada pelos lancamentos ate hoje que ainda nao entraram numa fatura fechada.
- Grupos: ~15 grupos proprios (moradia, mercado, alimentacao, ...) derivados da categoria da Pluggy.
  Prioridade: correcao manual > regra (descricao normalizada) > automatico. A sync nunca apaga correcoes.
- Pagamento de fatura pela conta e sempre interno (os gastos ja contam em cada compra do cartao).
  Alem da categoria da Pluggy, detectamos pelo valor igual ao de uma fatura (ate R$ 1, ate 10 dias
  do vencimento) e por transferencias com "FATURA" na descricao.
- Transferencia entre contas proprias: entrada e saida de mesmo valor em contas diferentes em ate 2 dias
  viram internas automaticamente (a nao ser que voce marque a transacao manualmente).
- Meta de economia: guardado = aplicado em investimentos (CDB, RDB, caixinha, previdencia) - resgatado
  no mes. Guardar e investir; o salario pode cair num mes e ser aplicado no seguinte. O historico comeca
  no primeiro mes em que todas as contas bancarias tem dados.
- Previdencia privada conta como movimentacao interna (dinheiro guardado), nao como gasto.
- App: bloqueio com PIN (hash com sal no armazenamento seguro) ou digital, e botao de olho para ocultar
  os valores.
- Sincronizacao incremental: a primeira busca todo o historico; as seguintes, os ultimos 45 dias
  desde a ultima sync. Regravar a mesma transacao atualiza, nunca duplica.

Enviar `Authorization: Bearer <API_TOKEN>`.
