# Como o Meus Gastos foi construído

Registro da construção de um app pessoal de finanças para Android: decisões, arquitetura,
armadilhas e o que reaproveitar em projetos futuros.

---

## 1. Visão geral

**O que o app faz:** junta contas e cartões (Bradesco e Nubank via Open Finance, pela Pluggy)
e vales (Alelo, lançados à mão) num só lugar:

- gastos do mês por grupo, com gráfico de rosca;
- faturas dos cartões (aberta, última fechada, parcelas futuras);
- investimentos (total investido em destaque);
- meta de economia mensal com histórico;
- gastos recorrentes;
- correção de categoria com regras para transações parecidas;
- bloqueio por PIN/digital e botão para ocultar valores;
- backup criptografado diário.

**Restrições que guiaram tudo:**

- **Custo zero.** Não usar nada pago, nem servidor mensal.
- **Privacidade.** Os dados financeiros ficam só no celular e na Pluggy. Nenhum segredo vai para o código, para o Git ou para os logs.
- **Ver o app enquanto é construído.** O desenvolvimento foi todo no Expo Go, no celular real.

**Arquitetura final (local-first):**

```
Celular (APK)
 ├─ telas (Expo Router + React Query)
 ├─ @meus-gastos/core  ← toda a lógica (sync, cálculos, regras)
 ├─ SQLite local (expo-sqlite)
 ├─ SecureStore: credenciais da Pluggy, PIN (hash), senha do backup
 └─ HTTPS direto → API da Pluggy
```

Não há servidor. O PC só é usado para desenvolver e para gerar o QR de configuração.

---

## 2. Stack

| Camada | Escolha | Por quê |
|---|---|---|
| Monorepo | npm workspaces | Simples, sem ferramenta extra |
| App | Expo SDK 58, React Native, Expo Router | Expo Go para ver no celular durante o desenvolvimento; EAS Build grátis para o APK |
| Dados no app | React Query + expo-sqlite | Cache/invalidação prontos; SQLite com o mesmo schema do backend |
| Lógica | pacote `packages/core` (TypeScript puro) | Roda igual no Node (testes, scripts) e no celular |
| Tipos | pacote `packages/shared` | Contrato único entre telas e lógica |
| Backend (fase intermediária) | Fastify 5 + node:sqlite | Leve, sem dependência nativa (SQLite embutido no Node 24) |
| Testes | Vitest | Rápido, ESM nativo |
| Agregador bancário | Pluggy (conector MeuPluggy) | Open Finance com plano de desenvolvedor gratuito |
| Rede privada (fase intermediária) | Tailscale | Acesso celular → PC sem expor nada na internet |
| Criptografia no app | @noble/hashes + @noble/ciphers | JS puro e auditado; funciona no Hermes |
| CI | GitHub Actions (typecheck + testes) | Grátis em repositório privado no volume usado |

---

## 3. Linha do tempo

| Etapa | O que foi feito | Decisão-chave |
|---|---|---|
| 0. Fundação | Monorepo, `.env.example`, hook de pré-commit contra segredos, CI | Segredos só no `.env` desde o primeiro commit |
| 1. Pluggy | Cliente HTTP, autenticação, contas e transações | Migração para `/v2/transactions` (o v1 começou a responder 410) |
| 2. Banco | SQLite com migrations versionadas e sync incremental | Upsert por id: repetir a sync nunca duplica |
| 3. Vales | Contas BENEFIT com lançamento manual | A Alelo não está no Open Finance nem exporta extrato |
| 4. App ligado | API no PC, celular pela Tailscale, pareamento por QR | Token só no SecureStore; API escuta em 127.0.0.1 |
| Correções | Parcelas futuras, fatura inflada, aplicação contada como gasto | Movimentação interna fica fora dos totais |
| Tema | Testados vários temas; ficou azul-petróleo claro | Evitar as cores dos bancos (vermelho, roxo, verde) |
| 5. Inteligência | Grupos próprios, correção com regra, meta, recorrências, transferências entre contas | Prioridade: correção manual > regra > automático |
| Segurança no app | PIN/digital, ocultar valores | PIN guardado como hash com sal; nada vai para a API |
| Ajustes de lógica | Guardado = aplicado − resgatado; pagamento de fatura nunca é gasto | Ver seção 5 |
| 6. Hospedagem | Oracle (exigiu CNPJ) → Hetzner (pago) → **tudo no celular** | Local-first: custo zero e mais privado |
| APK | EAS Build, perfil `preview` (APK) | O app abre sem o PC |
| 7. Modo manual | Usar sem Pluggy, contas criadas pelo usuario, palavras-chave, regra aprendida no lancamento | Mesmo APK para todos; cada um escolhe Pluggy ou manual |
| 8. Distribuição | EAS Update, importar extrato OFX/CSV, boas-vindas, meses anteriores | Atualização sem reinstalar; extrato substitui a Pluggy para quem não quer conta |

---

## 4. Arquitetura em detalhe

### Monorepo

```
apps/
  mobile/          app Expo (telas, hooks, banco local, backup)
  api/             API Fastify + scripts de PC (pair, backup, restore, sync)
packages/
  core/            lógica: db/sql.ts (adaptador), repository, sync, insights, service, backup-crypto, pluggy/
  shared/          tipos e tabelas (grupos, categorias, normalização de descrição)
docs/              plano, deploy (não usado), este documento
```

### Núcleo portátil (`packages/core`)

- **`SqlDb`:** interface mínima (`exec`, `prepare().run/get/all`). O `DatabaseSync` do `node:sqlite` já tem esse formato. No celular, um adaptador de cerca de 30 linhas faz o mesmo sobre o `expo-sqlite`, porque lá o parâmetro nomeado precisa do prefixo `:`.
- **`MeusGastos` (service):** um método por funcionalidade (`summary`, `cards`, `patchTransaction`, `sync`...). A API e o app chamam os mesmos métodos.
- **Migrations:** controladas por `PRAGMA user_version`, cada uma dentro de uma transação, com `foreign_key_check` antes do COMMIT. **Nunca edite uma migration já aplicada; crie a próxima.**

### Sync com a Pluggy

- Primeira sync de cada conta: todo o histórico. As seguintes: janela desde a última sync, menos 45 dias de sobreposição.
- Transação pendente que sumiu da janela é apagada (a Pluggy troca o id ao efetivar).
- No fim da sync, detecção automática de transferências entre contas próprias e de pagamentos de fatura, gravada numa coluna separada da correção do usuário.
- Uma sync por vez (single-flight): chamadas simultâneas reaproveitam a que já está rodando.

### Correções do usuário

As colunas `user_group` e `user_internal` nunca são tocadas pela sync. A lista de colunas do upsert exclui essas colunas de propósito.

---

## 5. Regras de negócio (o que mais deu trabalho)

1. **Sinal dos valores.** A Pluggy manda a conta com negativo = saída e o **cartão invertido** (compra positiva). Normalizamos na sync: negativo = dinheiro saindo, sempre.
2. **Cartão.** O "saldo" do cartão na Pluggy é o **limite usado total**, com as parcelas futuras, e não a fatura. A fatura aberta é calculada assim: lançamentos com data até hoje, sem `billId` de fatura fechada, sem os internos.
3. **Parcelas futuras.** Vêm como transações com data futura. Ficam fora das "últimas transações" e dos totais, e aparecem em "próximas faturas".
4. **Movimentação interna** não é gasto nem receita:
   - aplicação e resgate (CDB, RDB, caixinha);
   - previdência privada;
   - pagamento de fatura;
   - transferência entre contas próprias.
5. **Pagamento de fatura vindo com outra categoria.** A Pluggy às vezes rotula como "Transferência" ou até "Tarifa de cartão". É detectado como pagamento quando:
   - o valor é igual ao de uma fatura (até R$ 1 de diferença), até 10 dias antes ou depois do vencimento; ou
   - é uma transferência com "FATURA" na descrição.
6. **Gasto do mês = data da compra**, não a data do pagamento. A fatura segue o ciclo de fechamento, então a fatura aberta inclui compras do mês anterior feitas depois do fechamento. Isso é esperado.
7. **"Guardado" = aplicado − resgatado no mês**, e não entradas − gastos. O salário cai num mês e é aplicado no seguinte; a conta antiga dava meses negativos sem sentido.
8. **Histórico só a partir do mês em que todas as contas têm dados.** Senão, um banco conectado depois distorce os primeiros meses.
9. **Recorrentes:** mesma descrição normalizada (sem acentos, dígitos e "DOCTO"), em 3 ou mais dos últimos 6 meses, com valor até 25% da mediana. Parcelas e internos ficam de fora.
10. **Grupos próprios (~15)** mapeados das categorias da Pluggy. A correção pode virar regra para todas as transações com a mesma descrição normalizada.

---

## 6. Segurança e privacidade

| Item | Como foi feito |
|---|---|
| Segredos | Só no `.env` (PC) e no SecureStore (celular). Hook de pré-commit bloqueia segredos; `.gitignore` cobre `.env`, `*.db`, `/data/`, `/backups/` |
| Logs | Sem valores nem descrições; só contagens |
| Inspeção de dados reais durante o desenvolvimento | Só agregados e booleanos (totais por mês ou categoria, contagens), nunca descrições |
| PIN | SHA-256 com sal aleatório no SecureStore; 5 erros travam por 30 s; volta a bloquear após 1 min em segundo plano |
| Ocultar valores | Formatador `useMoney()` em vez de `money()`; preferência lembrada |
| Backup | SQLite → AES-256-GCM, chave por scrypt (N=2^15, r=8, p=1), formato `MGBK1|sal|iv|tag|dados`. Mesmo formato no PC (node:crypto) e no celular (@noble) |
| Transferência PC → celular | Backup cifrado servido por `tailscale serve` num link aleatório, para um único download, com validade de 15 min |
| Fase com servidor | API em 127.0.0.1, exposta só na tailnet; token comparado com `timingSafeEqual` |

---

## 7. Armadilhas e soluções (guarde esta lista)

### Pluggy
- `/transactions` v1 passou a responder **410**: use `/v2/transactions`, com `dateFrom`, `dateTo` e o cursor `after`. Ele **rejeita** `from` e `pageSize`.
- `/v2/bills` responde 403 no plano gratuito: use `/bills` v1, paginado.
- Cartão invertido e saldo do cartão = limite usado (ver seção 5).
- Os dados novos dependem da atualização do item pela Pluggy (cerca de 1 vez por dia). Um PIX demora horas para aparecer. Para acelerar, existe o `PATCH /items/{id}` (não usamos).

### Expo / React Native
- **Monorepo com versões duplicadas de React**: `"overrides": { "react": "x.y.z" }` no package.json da raiz, apagar entradas velhas do lockfile e reinstalar. Confira com `npm ls react --all`.
- **O Metro não resolve `./arquivo.js` para `.ts`**: no código compartilhado, use imports sem extensão e `moduleResolution: "Bundler"` no tsconfig do Node (o tsx e o Vitest aceitam).
- **O `URL` e o `URLSearchParams` do React Native são incompletos**: monte a query string à mão.
- **`InteractionManager` não existe mais** no RN recente: use `setTimeout`.
- **O `fetch` não tem timeout**: use `AbortController`.
- **`crypto.randomUUID` e `getRandomValues`** podem não existir no Hermes: use o `expo-crypto`.
- Depois de mudar workspaces, dependências ou estrutura: **reinicie o Metro com `-c`** (cache).
- **O Expo Go guarda o bundle antigo**: aperte `r` no terminal ou feche e abra o app.
- Chaves duplicadas em listas (`Encountered two children with the same key`): não monte chaves cortando strings com `split`.

### SQLite no celular
- **Não troque o arquivo do banco com ele aberto.** Para restaurar, abra o backup em memória (`deserializeDatabaseSync`) e copie com `backupDatabaseSync` para o banco aberto: é tudo ou nada.
- **Banco em memória não suporta WAL**: antes de deserializar, troque os bytes 18 e 19 do cabeçalho de 2 para 1.
- `serializeSync()` gera um backup consistente, mesmo com WAL.
- Na abertura, se o banco estiver ilegível, recrie e avise o usuário, em vez de deixar o app travar.

### Windows / ferramentas
- **PowerShell bloqueia `npm.ps1` e `npx.ps1`**: use `npm.cmd` e `npx.cmd`, ou `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned`.
- **Vitest não achava testes com o drive em minúsculo (`c:`)**: rode a partir de `C:`.
- **`.gitignore` com `data/` ignorou `src/data`**: ancore na raiz (`/data/`).
- Scripts `.sh` no repositório: `.gitattributes` com `*.sh text eol=lf`.

### Hospedagem grátis
- **Oracle Always Free**: no Brasil, o cadastro exigiu **CNPJ** (só deu a opção Corporate).
- **Google Cloud e2-micro**: grátis, mas o IP público pode ser cobrado; confira as regras atuais.
- **Hetzner, Vultr, DigitalOcean**: bons, porém pagos (cerca de R$ 25 a 35 por mês). Evite planos só IPv6, porque o GitHub não tem IPv6.
- **Conclusão**: para app de uma pessoa só, **local-first** (tudo no celular) dispensa servidor.

### EAS Build (APK)
- Plano grátis: fila de 0 a 60 min, mais 10 a 25 min de build.
- A etapa `buildCMakeRelWithDebInfo` compila o código nativo para 4 arquiteturas e é a mais lenta. Para builds mais rápidos, compile só `arm64-v8a` com o `expo-build-properties`.
- O APK instalado tem **dados separados** do Expo Go: é preciso importar de novo.

### EAS Update (atualizar sem reinstalar)
- Mudou só código JS/TS (telas, lógica, textos)? `npm run update -- "o que mudou"` publica no
  canal `preview`. Os celulares baixam ao abrir e o app pergunta se quer reiniciar.
- Mudou algo nativo (dependência nova com código nativo, ícone, nome, permissões, `app.json`)?
  Precisa de APK novo. O `runtimeVersion` usa a política `fingerprint`: o EAS calcula uma
  "impressão" da parte nativa e só entrega a atualização para APKs compatíveis. Um update
  publicado depois de mudar algo nativo simplesmente não chega aos APKs antigos (não quebra nada).
- O primeiro APK com expo-updates é a versão 1.2.0; o 1.1.0 não recebe atualizações.
- O fingerprint inclui os **scripts do `apps/mobile/package.json`**: mudar um script muda o
  runtime version e o update deixa de chegar aos APKs instalados. Confira que o "Runtime version"
  impresso no fim do `eas update` é o mesmo do APK (1.2.0: `7197eb7b…`).
- O eas-cli novo exige `--environment` em modo não interativo. Enquanto o script não muda (ver
  acima), publique direto de `apps/mobile`:
  `npx.cmd eas-cli@latest update --channel preview --environment preview --platform android --message "..."`.
- Um alerta do Android mostra no máximo 3 botões: para menus maiores, use um modal.

---

## 8. Comandos do dia a dia

```powershell
npm run dev:mobile            # app no Expo Go (use "-- -c" para limpar o cache)
npm test                      # testes (núcleo + API)
npm run typecheck             # todos os pacotes
npm run pair                  # QR: credenciais da Pluggy + dados atuais para o celular
npm run pair -- --sem-dados   # só credenciais
npm run backup                # backup cifrado do banco do PC
npm run restore -- <arquivo>  # abre um backup em data/restaurado-*.db
cd apps/mobile; npx.cmd eas-cli@latest build -p android --profile preview   # novo APK
```

---

## 9. Receita para o próximo projeto

1. **Fundação antes de código:**
   - `.env.example`, `.gitignore` ancorado na raiz, hook contra segredos, CI com typecheck e testes;
   - identidade do Git com e-mail noreply.
2. **Valide a integração externa primeiro** (API de terceiros) com um script de linha de comando que imprime só contagens.
3. **Lógica num pacote puro em TypeScript**, sem depender de Node nem de React Native. Banco por trás de uma interface mínima. Assim você testa no Node e roda no celular.
4. **Migrations versionadas desde o dia 1.** Nunca edite uma já aplicada, e faça backup do banco antes de migrar dados reais.
5. **Separe o dado do provedor da correção do usuário** (colunas distintas); a sync nunca sobrescreve a correção.
6. **Mostre cedo no aparelho real** (Expo Go) e ajuste o visual por feedback.
7. **Antes de escolher hospedagem, pergunte se precisa de servidor.** Para uso pessoal, local-first costuma ganhar em custo e privacidade.
8. **Segurança no app**: segredos no armazenamento seguro, PIN com hash e sal, opção de ocultar valores, backup cifrado com senha guardada fora do aparelho.
9. **APK pelo EAS** quando o app estiver validado; mantenha o Expo Go para desenvolver.

### Checklist de "pronto"
- [ ] `npm test` e `npm run typecheck` verdes; CI verde
- [ ] Bundle Android compila (`npx expo export --platform android`)
- [ ] `expo-doctor` sem problemas
- [ ] Nenhum segredo no diff (`git diff --cached` revisado)
- [ ] Testado no aparelho real
- [ ] Backup criado e restaurado pelo menos uma vez

---

## 10. Ideias que ficaram de fora
- Pedir atualização do item à Pluggy ao puxar a tela (`PATCH /items/{id}`).
- Build só `arm64-v8a` para APKs mais rápidos.
- ~~Versão para família e amigos~~: feito na etapa 7 (modo manual + docs/INSTALAR.md).
- Transferência entre contas manuais num passo só (hoje: gasto numa, entrada na outra, e marcar como interna).
- Mudar a conta ou editar valor de um lançamento manual (hoje: apagar e lançar de novo).
- Backup automático no Google Drive.
- Lançamentos fixos (aluguel, salário) que se repetem sozinhos.
- Atualização do app sem reinstalar (EAS Update).
- Orçamento por categoria (preterido em favor da meta de economia).
