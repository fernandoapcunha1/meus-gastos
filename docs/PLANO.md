# Plano do projeto

App privado de financas pessoais: Bradesco e Nubank via Pluggy (Open Finance), Alelo com lancamento manual.

    Celular (app Expo/Android) --rede privada (Tailscale)--> API (Fastify) --> Pluggy
                                                              |
                                                              +--> SQLite (data/meus-gastos.db)

## Fases

- [x] 0. Fundacao: monorepo, protecao de segredos, CI
- [x] 1. Pluggy: validado com Bradesco e Nubank (via MeuPluggy), transacoes pelo /v2 com cursor
- [x] 2. Banco de dados (SQLite) e sincronizacao incremental (sem duplicar)
- [x] 3. Alelo: vales como contas BENEFIT com lancamento manual na API (a Alelo nao esta no Open Finance nem exporta extrato, entao nao ha CSV)
- [x] 4. App ligado na API via Tailscale: inicio (investido em destaque), transacoes, cartoes, vales. Orcamento fica para a fase 5
- [x] 5. Grupos de categoria com correcao manual e regras, meta de economia com historico, recorrencias, transferencias internas (orcamento por categoria ficou de fora por escolha)
- [x] 6. Local-first: o app roda sozinho no celular (SQLite local, sync direto com a Pluggy, backup criptografado) e e instalado por APK (EAS). Servidor descartado (Oracle exigiu CNPJ; Hetzner e pago). Historia completa em docs/CONSTRUCAO.md
- [x] 7. Modo manual: usar sem Pluggy, contas manuais, classificacao por palavras-chave e aprendida, guia de uso (docs/GUIA.md) e de instalacao para amigos (docs/INSTALAR.md)
- [x] 8. Atualizacao sem reinstalar (EAS Update), importar extrato OFX/CSV, boas-vindas no primeiro uso, meses anteriores no Inicio

## Seguranca

- Credenciais da Pluggy so no `.env` do backend.
- Rotas `/api/*` exigem `API_TOKEN`.
- API escuta apenas em 127.0.0.1 por padrao; nunca expor na internet publica.
- Logs sem tokens nem dados financeiros.
- Se um segredo vazar: gerar outro na hora (apagar o commit nao basta).

## Pendencias para validar com dados reais

- ~~Convencao de sinal de `amount`~~: resolvido. A Pluggy manda conta com negativo = saida e
  cartao invertido (compra positiva); normalizamos no sync para negativo = saida em ambos.
- Validade do consentimento Open Finance e limites do plano Pluggy.
