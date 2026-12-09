/**
 * Verifica a conexao com a Pluggy: autentica, lista os itens configurados,
 * as contas e a quantidade de transacoes dos ultimos 30 dias.
 * Uso: npm run pluggy:check
 * Imprime apenas contagens e nomes de instituicao, sem valores nem descricoes.
 */
import { loadConfig } from "../src/config.js";
import { PluggyClient } from "../src/pluggy/client.js";

const config = loadConfig();
const pluggy = new PluggyClient({
  clientId: config.pluggy.clientId,
  clientSecret: config.pluggy.clientSecret,
});

if (config.pluggy.itemIds.length === 0) {
  console.error("Defina PLUGGY_ITEM_IDS no .env (ids separados por virgula).");
  process.exit(1);
}

const from = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);

for (const itemId of config.pluggy.itemIds) {
  const item = await pluggy.getItem(itemId);
  console.log(`\n[${item.connector.name}] status=${item.status} atualizado=${item.lastUpdatedAt ?? "?"}`);

  for (const account of await pluggy.listAccounts(itemId)) {
    const txs = await pluggy.listTransactions(account.id, { from });
    console.log(`  - ${account.type} "${account.marketingName || account.name}": ${txs.length} transacoes nos ultimos 30 dias`);
  }
}
