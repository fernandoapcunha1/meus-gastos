# Guia de uso do app Minhas Finanças

O app Minhas Finanças junta seu dinheiro num lugar só e mostra para onde ele vai. Tudo fica **no seu
celular**: ninguém mais vê seus dados.

Há dois jeitos de usar, e dá para misturar os dois:

- **Lançando à mão:** você anota entradas e gastos, como numa planilha. O app classifica, soma e
  acompanha sua meta. Não precisa de conta em lugar nenhum.
- **Conectando o banco (Pluggy):** contas e cartões entram sozinhos, uma vez por dia. Exige uma
  conta na Pluggy (veja [INSTALAR.md](INSTALAR.md)).

---

## Primeiro uso

Na primeira vez, o app guia você:

1. **PIN:** crie um PIN (ou pule). Ele protege o app quando alguém pega seu celular.
2. **Conectar o banco?** O app explica o que é a Pluggy e pergunta se você quer conectar agora
   ou seguir só com lançamentos manuais. Na dúvida, siga sem conectar: dá para conectar depois em
   Configurações.
3. **Suas contas:** marque onde você tem dinheiro (Carteira, Conta corrente...) e, se quiser, o
   saldo de hoje. O saldo de hoje é só o ponto de partida: não conta como entrada. Diga também se
   recebe vale refeição ou alimentação.
4. **Senha do backup:** crie e guarde num gerenciador de senhas. Sem ela, nenhum backup abre.

Tudo isso pode ser mudado depois: contas na aba **Contas**, senha e PIN em **Configurações**.

---

## Lançar um gasto ou uma entrada

Toque no **+** do Início, ou em **Gastei** / **Recebi** no cartão de uma conta.

1. Escolha **Gastei** ou **Recebi** e a conta.
2. Digite o valor.
3. Escreva uma descrição curta ("Almoço", "Uber", "Salário"). Embaixo aparecem as descrições que
   você mais usa: toque numa para não precisar digitar.
4. A **categoria** já vem sugerida. Se estiver errada, toque na certa.
5. A data padrão é hoje. Para outro dia, toque em **Ontem**, num dos dias mostrados ou em
   **Outra** (digite dd/mm/aaaa).
6. **Salvar**.

Para corrigir ou apagar um lançamento, toque nele na lista. Na aba Contas, também dá para segurar
o dedo sobre ele para apagar.

### Como o app classifica sozinho

A sugestão de categoria segue esta ordem:

1. **O que você já ensinou.** Quando você troca a categoria sugerida, o app guarda a escolha para
   aquela descrição. Se você colocou "Dona Maria" em Mercado uma vez, os próximos lançamentos
   "Dona Maria" já vêm em Mercado.
2. **Palavras conhecidas.** "iFood" e "restaurante" vão para Alimentação fora, "Uber" e "posto"
   para Transporte, "farmácia" para Saúde, "aluguel" e "luz" para Moradia, e assim por diante.
3. **O resto** vai para Outros (gastos) ou Renda (entradas).

Quanto mais você usa, menos precisa corrigir. Use sempre a mesma descrição para a mesma coisa
("Padaria", e não "padoca" num dia e "pão" no outro).

A regra vale para todas as transações com a mesma descrição, inclusive as que vêm do banco.

### Categorias

Moradia, Mercado, Alimentação fora, Transporte, Saúde, Lazer, Assinaturas, Compras, Pet,
Educação, Serviços e taxas, Transferências, Renda, Investimentos e Outros.

---

## Importar o extrato do banco

Para não digitar tudo, importe o extrato que o seu banco exporta:

1. No app ou site do banco, abra o extrato (ou a fatura do cartão) e procure **Exportar**,
   **Baixar** ou **Compartilhar**. Escolha **OFX** (melhor) ou **CSV** e salve no celular.
2. No Minhas Finanças: **Contas › Importar extrato do banco** (ou **⋮ › Importar extrato** na conta).
3. Escolha a conta que recebe os lançamentos e o arquivo.
4. Confira o resumo (quantidade, período, entradas e saídas) e toque em **Importar**.

- **Pode importar o mesmo período de novo:** o que já está no app é ignorado. Assim, dá para
  importar todo mês um extrato que pega alguns dias do mês anterior.
- **Fatura de cartão:** se as compras aparecerem como entrada, ligue **Inverter entradas e
  saídas** antes de importar. Na fatura do Nubank em CSV isso já vem ligado.
- As categorias são sugeridas pela descrição. Corrija as erradas tocando no lançamento: o app
  aprende para as próximas.
- Pagamento de fatura e transferência entre suas contas vêm como saída comum. Abra o lançamento
  e ligue **Movimentação interna** para não contar como gasto.

---

## Casos especiais

| Situação | Como lançar |
|---|---|
| **Guardei dinheiro** (poupança, CDB, caixinha) | **Gastei**, categoria **Investimentos**. Conta como guardado na meta, não como gasto. |
| **Tirei do investimento** | **Recebi**, categoria **Investimentos**. Desconta do guardado no mês. |
| **Passei dinheiro de uma conta para outra** (saque, Pix entre suas contas) | **Gastei** numa conta e **Recebi** na outra. Depois, abra cada um e ligue **Movimentação interna**, para não contar como gasto nem como entrada. |
| **Compra no cartão de crédito** | Crie uma conta "Cartão" com saldo zero e lance cada compra nela. Quando pagar a fatura, faça uma transferência (linha acima) da conta para o cartão. |
| **Saldo não bate** com o banco | **Contas › ⋮ › Ajustar saldo** e digite o saldo real. Não cria lançamento. |
| **Pagamento de fatura** que veio do banco | O app já trata como movimentação interna. As compras contam uma a uma no cartão. |

---

## O que cada tela mostra

- **Início:** saldo em conta (ou total investido, se você tiver investimentos), entradas e gastos
  do mês, quanto você guardou contra a meta, suas contas, para onde foi o dinheiro e as últimas
  transações. Use as **setas ao lado do mês** para ver meses anteriores; toque no nome do mês
  para voltar ao atual.
- **Transações:** os últimos 90 dias, com busca e filtros (por banco, cartões, manuais). O total
  de cada dia não inclui movimentações internas.
- **Cartões** (só aparece com banco conectado): fatura aberta, última fatura e parcelas futuras.
- **Contas:** suas contas manuais, com saldo, botões Gastei/Recebi e a lista de lançamentos.
- **Planejamento:** meta de economia mensal, histórico do que foi guardado, entradas × gastos mês a mês e gastos que se repetem todo mês
  (assinaturas, aluguel...).

**Gasto do mês** conta pela data da compra. **Guardado** é o que você aplicou em investimentos
menos o que resgatou no mês. Para mudar o valor da meta, use o lápis na aba Planejamento.

---

## Privacidade e backup

- O **olho** esconde os valores na tela (bom para usar em público).
- O app bloqueia sozinho depois de 1 minuto em segundo plano. Cinco PINs errados travam por
  30 segundos.
- Com a senha de backup definida, o app faz **um backup por dia**, criptografado. Em
  **Configurações › Exportar último backup**, mande o arquivo para o seu Google Drive ou e-mail.
- **Trocar de celular ou reinstalar apaga os dados.** Antes, compartilhe um backup. No celular
  novo, use **Configurações › Restaurar de um arquivo** e digite a senha.

---

## Perguntas comuns

**Lancei na conta errada.** Apague e lance de novo (ainda não dá para mudar a conta de um
lançamento).

**O app classificou errado algo que veio do banco.** Toque na transação e escolha a categoria
certa. Se houver outras com a mesma descrição, o app pergunta se quer aplicar a todas.

**Uma transferência entre minhas contas apareceu como gasto.** Abra a transação e ligue
**Movimentação interna**.

**Com banco conectado, um Pix de hoje não apareceu.** A Pluggy atualiza cerca de uma vez por dia,
então pode levar até 24 horas.

**Como recebo versões novas?** Na maioria das vezes, sozinho: ao abrir, o app baixa a versão
nova e pergunta se quer reiniciar. Para procurar na hora: **Configurações › Procurar
atualização**. Algumas mudanças maiores exigem instalar um APK novo: instale por cima e os dados
continuam, desde que o APK venha da mesma pessoa que mandou o primeiro.
