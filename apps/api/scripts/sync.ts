/**
 * Roda uma sincronizacao com a Pluggy e grava no banco local.
 * Uso: npm run sync
 * Imprime apenas contagens, sem valores nem descricoes.
 */
import { loadConfig } from "../src/config.js";
import { openDatabase } from "../src/db/database.js";
import { Repository } from "../src/db/repository.js";
import { PluggyClient } from "../src/pluggy/client.js";
import { syncAll } from "../src/sync.js";

const config = loadConfig();
const db = openDatabase(config.dbPath);
const pluggy = new PluggyClient({
  clientId: config.pluggy.clientId,
  clientSecret: config.pluggy.clientSecret,
});

try {
  const r = await syncAll({ pluggy, repo: new Repository(db), itemIds: config.pluggy.itemIds });
  const { total } = db.prepare("SELECT count(*) AS total FROM transactions").get() as { total: number };
  console.log(
    `Sync ok: ${r.accounts} contas, ${r.investments} investimentos, ${r.upserted} transacoes recebidas, ${r.removed} pendentes removidas. Total no banco: ${total}.`,
  );
} finally {
  db.close();
}
