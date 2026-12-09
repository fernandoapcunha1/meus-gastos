# Portar o visual do Finanças para o Meus Gastos

Pedido: trazer para este app (o que conecta com a Pluggy) três coisas do outro app pessoal, o **Finanças**
(`C:\dev\financas-app`), que ficaram boas lá:

1. **Tema escuro** (claro / escuro / seguir o sistema).
2. **Ícone com cor para cada tipo de gasto** (o "balão" colorido com o ícone da categoria).
3. **Uma aba de Relatórios** parecida com a do Finanças.

Os dois apps são do mesmo dono, então pode copiar o código do Finanças à vontade. **Leia os arquivos de
referência antes de escrever código.** Eles já resolvem vários detalhes do Android (veja "Armadilhas").

## Arquivos de referência (no Finanças)

| O quê | Arquivo |
|---|---|
| Tema claro/escuro, `useColors()`, `makeStyles()` | `C:\dev\financas-app\apps\mobile\src\theme.tsx` |
| Gráficos (barras, rosca, calendário, barras horizontais) | `C:\dev\financas-app\apps\mobile\src\charts\charts.tsx` |
| Tela de Relatórios | `C:\dev\financas-app\apps\mobile\app\(tabs)\relatorios.tsx` |
| Detalhe de uma categoria (histórico de 6 meses) | `C:\dev\financas-app\apps\mobile\app\categoria-detalhe\[id].tsx` |
| Seletor de mês (‹ Dezembro 2026 ›) | `C:\dev\financas-app\apps\mobile\src\components\MonthSwitcher.tsx` |
| `IconBubble`, `Chip`, `ChipRow`, `Card`, `SectionHeader` | `C:\dev\financas-app\apps\mobile\src\components\ui.tsx` |
| Fundo em gradiente e `fitFont` (correções do Android) | `C:\dev\financas-app\apps\mobile\src\components\GradientFill.tsx` |
| Cores e ícones das categorias | `C:\dev\financas-app\packages\core\src\catalog.ts` |
| Escolha do tema na tela de configurações | `C:\dev\financas-app\apps\mobile\app\config.tsx` |

## Como está o Meus Gastos hoje

- `apps/mobile/src/theme.ts` exporta um objeto **fixo** `colors`, e as telas usam `StyleSheet.create` com ele.
  Não há tema escuro, e `app/_layout.tsx` fixa `<StatusBar style="dark" />`.
- Categorias são os **grupos** de `packages/shared/src/index.ts` (`GROUPS`: `label` + ícone `*-outline`), sem cor própria.
  A Pluggy é mapeada para esses grupos em `PLUGGY_TO_GROUP`.
- Já existe `apps/mobile/src/components/DonutChart.tsx`, com cores por posição (`SLICE_COLORS`), e `react-native-svg` instalado.
- Os dados vêm da API (`apps/api`) pelos hooks de `apps/mobile/src/api/hooks.ts`.

## Parte 1: Tema escuro

1. Troque `theme.ts` por um `theme.tsx` no formato do Finanças:
   - tipo `Colors` com `scheme: "light" | "dark"`;
   - objetos `light` e `dark`;
   - `ThemeProvider` com a preferência `"system" | "light" | "dark"`, salva onde o app já guarda configurações;
   - `useColors()`, `useTheme()` e `makeStyles((c) => ({ ... }))`, que recria o StyleSheet só quando o tema muda.
2. Mantenha os nomes de cor que o Meus Gastos já usa (`surfaceMuted`, `accent`, `pending`, `institutions`,
   `refeicao`, `alimentacao`, `manual`) e crie a versão escura de cada um. Para as cores base, use as do Finanças:

   | Cor | Claro | Escuro |
   |---|---|---|
   | background | `#f3f6f8` | `#0d1417` |
   | surface | `#ffffff` | `#162125` |
   | surfaceAlt / surfaceMuted | `#eaf0f2` | `#1e2b30` |
   | border | `#dde5e9` | `#26363c` |
   | text | `#13232a` | `#ecf3f5` |
   | textMuted | `#55666d` | `#a2b3b9` |
   | textSubtle | `#8a989d` | `#6f8288` |
   | primary | `#2a8199` | `#45b2cc` |
   | primaryDark | `#1b5d70` | `#1d6c80` |
   | primarySoft | `#dcf0f5` | `#173a44` |
   | income | `#1f9d63` | `#3dd68c` |
   | expense | `#e0484d` | `#ff6b70` |
   | warning / pending | `#d98e04` | `#ffb224` |
   | gridLine | `#e7edf0` | `#22313a` |
   | chartIncome (gráficos) | `#257de0` | `#338ced` |
   | chartExpense (gráficos) | `#f47230` | `#e76624` |

   As cores das **instituições** (`institutions`) podem continuar iguais nos dois temas, porque aparecem como fundo
   de cartão com texto branco. Confira só se o ícone delas sobre `surface` escuro continua legível.
3. Migre as telas uma por uma: `StyleSheet.create({...colors.x...})` vira `const useStyles = makeStyles((c) => ({...c.x...}))`
   e, dentro do componente, `const s = useStyles()`. Cores usadas direto no JSX passam a vir de `useColors()`.
   Procure todos os usos com `grep -rn "colors\." apps/mobile`.
4. `StatusBar` com `style={scheme === "dark" ? "light" : "dark"}`, e `app.json` com `"userInterfaceStyle": "automatic"`.
   Cabeçalhos e barra de abas do Expo Router precisam receber as cores do tema (`headerStyle`, `tabBarStyle`,
   `contentStyle`).
5. Na tela de configurações, seção "Aparência": um seletor segmentado com "Automático", "Claro" e "Escuro"
   (componente `Segmented` de `ui.tsx`, usado em `config.tsx` do Finanças).

## Parte 2: Ícone colorido por tipo de gasto

1. Dê uma **cor** a cada grupo em `GROUPS` e use os ícones **preenchidos** (sem `-outline`), como no Finanças:

   | Grupo | Ícone | Cor |
   |---|---|---|
   | moradia | `home` | `#5b6ee1` |
   | mercado | `cart` | `#22a06b` |
   | alimentacao | `restaurant` | `#f47230` |
   | transporte | `car` | `#2d8fd5` |
   | saude | `medkit` | `#e5484d` |
   | lazer | `happy` | `#12a594` |
   | assinaturas | `repeat` | `#8e4ec6` |
   | compras | `bag-handle` | `#d6409f` |
   | pet | `paw` | `#a18072` |
   | educacao | `school` | `#3e63dd` |
   | servicos | `construct` | `#f2a600` |
   | transferencias | `swap-horizontal` | `#6f6e77` |
   | renda | `cash` | `#22a06b` |
   | investimentos | `trending-up` | `#0090ff` |
   | outros | `pricetag` | `#8b8d98` |

2. Troque o `IconBubble` pelo do Finanças: fundo com a cor da categoria a 13% (`${color}22`), ícone na cor cheia
   com metade do tamanho do balão, e `borderRadius: size / 2.6` (quadrado arredondado, não círculo).
   Esse fundo translúcido funciona igual no tema claro e no escuro.
3. Use o balão em todo lugar onde aparece um gasto: lista de transações, detalhe da transação, ranking dos relatórios.
4. Na rosca (`DonutChart`), a cor da fatia deve ser **a cor da categoria**, nunca a posição na lista.
   Assim "Mercado" é sempre verde em qualquer gráfico. Use o `toSlices` do Finanças: as 5 maiores fatias mais "Outras".
5. Aproveite e corrija os acentos dos rótulos (`Alimentação fora`, `Saúde`, `Educação`, `Serviços e taxas`,
   `Transferências`). Mude só o `label`, nunca a chave (`saude`, `educacao`...), que pode estar gravada no banco.

## Parte 3: Aba de Relatórios

Crie `app/(tabs)/relatorios.tsx` seguindo a do Finanças, de cima para baixo:

1. **Período**: chips "Mês", "3 meses", "6 meses", "12 meses", "Este ano". Em "Mês", mostrar o `MonthSwitcher`.
2. **Quatro cartões** em grade 2×2: Entradas (verde), Gastos (vermelho), Resultado (com sinal), Gasto médio por dia.
   A média por dia conta só os dias até hoje quando o período inclui hoje.
3. **Frase de resumo** com ícone: "Você guardou 23% do que entrou neste período." ou "Você gastou 12% a mais do que entrou."
4. **Mês a mês** (só se o período tiver mais de um mês): barras pareadas de entradas (azul) e gastos (laranja)
   com legenda. Tocar numa barra mostra os valores. Componente `MonthBars`.
5. **Calendário de gastos** (só no período "Mês"): mapa de calor por dia. Componente `SpendCalendar`.
6. **Gastos por categoria**: rosca (`Donut`) com o total no centro. Tocar numa fatia abre o detalhe da categoria.
7. **Ranking**: cada categoria com o balão colorido, nome, valor, barra proporcional ao maior (`HBar`) e a linha
   "34% dos gastos · 12 lançamentos · R$ 410/mês".
8. **Maiores gastos**: as 5 maiores transações do período, tocáveis.
9. **Detalhe da categoria** (tela nova, como `categoria-detalhe/[id].tsx`): histórico de 6 meses (`SimpleBars`),
   média mensal e lista das transações do mês.

Dados (adapte ao formato da API do Meus Gastos; pode ser um endpoint novo, `GET /reports?from=&to=`):

```ts
type PeriodReport = {
  income: number; expenses: number; days: number;
  months: { month: string; income: number; expenses: number }[];   // "2026-12"
  daily: Record<string, number>;                                    // "2026-12-09" -> gasto do dia
  byCategory: { group: GroupKey; total: number; count: number }[];  // do maior para o menor
};
```

**Regras de conta (importante num app com Pluggy):** fora de "gastos" e "entradas" ficam as transferências entre
contas próprias, os pagamentos de fatura de cartão (a compra já contou quando foi feita no cartão) e o que já for
marcado como interno no app. Sem isso, os relatórios contam o mesmo dinheiro duas vezes. Escreva testes na API
para essas regras.

## Armadilhas do Android (já resolvidas no Finanças)

- **SVG com `width="100%"` posicionado em absoluto** é medido errado no Android e alarga o cartão, deixando a
  tela desalinhada. Meça com `onLayout` e desenhe com tamanho em pixels (veja `GradientFill`). Isso vale para
  fundos em gradiente e para gráficos (o `charts.tsx` usa um `useWidth()` pelo mesmo motivo).
- **`adjustsFontSizeToFit`** calcula mal a altura no Android, e valores grandes invadem a linha de baixo.
  Para valores em destaque, use `fitFont(texto, larguraDisponível, tamanhoMáximo)` com `lineHeight` fixo.
- **Cores dos gráficos:** azul e laranja para entradas e gastos, porque verde e vermelho não funcionam para quem
  tem daltonismo. Verde e vermelho continuam nos textos de valor, junto com o sinal + ou −.

## Ordem sugerida e quando está pronto

1. Tema (Parte 1), um commit. Pronto quando todas as telas ficam legíveis no escuro e a troca é instantânea.
2. Cores e ícones dos grupos (Parte 2), um commit.
3. API do relatório com testes, depois a aba e o detalhe da categoria (Parte 3), um commit cada.

Rodar `npm test` e `npm run typecheck` antes de cada commit e testar no celular: tema claro e escuro, valores
grandes (R$ 100.000,00) e um mês sem nenhum lançamento.
