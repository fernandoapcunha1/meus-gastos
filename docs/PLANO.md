# Plano do projeto

App privado de financas pessoais: Bradesco e Nubank via Pluggy (Open Finance), Alelo manual/CSV.

    Celular (app Expo/Android) --rede privada (Tailscale)--> API (Fastify) --> Pluggy
                                                              |
                                                              +--> banco de dados (fase 2)

## Fases

- [x] 0. Fundacao: monorepo, protecao de segredos, CI
- [x] 1. Pluggy: validado com Bradesco e Nubank (via MeuPluggy), transacoes pelo /v2 com cursor
- [ ] 2. Banco de dados e sincronizacao incremental (sem duplicar)
- [ ] 3. Alelo: lancamento manual e importacao de CSV
- [ ] 4. App: inicio, transacoes, cartoes, orcamento
- [ ] 5. Categorizacao, recorrencias, transferencias internas
- [ ] 6. Hospedagem, Tailscale, HTTPS e backup criptografado

## Seguranca

- Credenciais da Pluggy so no `.env` do backend.
- Rotas `/api/*` exigem `API_TOKEN`.
- API escuta apenas em 127.0.0.1 por padrao; nunca expor na internet publica.
- Logs sem tokens nem dados financeiros.
- Se um segredo vazar: gerar outro na hora (apagar o commit nao basta).

## Pendencias para validar com dados reais

- Convencao de sinal de `amount` em conta e em cartao (nao normalizada ainda).
- Validade do consentimento Open Finance e limites do plano Pluggy.
