import { buildApp } from "./app.js";
import { createBackup, hasRecentBackup } from "./backup.js";
import { loadConfig } from "./config.js";
import { openDatabase } from "./db/database.js";
import { Repository } from "./db/repository.js";
import { PluggyClient } from "./pluggy/client.js";

const config = loadConfig();
const pluggy = new PluggyClient({
  clientId: config.pluggy.clientId,
  clientSecret: config.pluggy.clientSecret,
});
const db = openDatabase(config.dbPath);
const app = buildApp(config, { pluggy, repo: new Repository(db) });

async function scheduledSync() {
  try {
    const r = await app.runSync();
    // So contagens: nada de valores ou descricoes no log.
    app.log.info({ accounts: r.accounts, upserted: r.upserted, removed: r.removed }, "sync ok");
  } catch (error) {
    app.log.error({ err: error }, "sync falhou");
  }
}

const DAY_MS = 24 * 60 * 60 * 1000;

/** Um backup por dia: confere de hora em hora e so cria se o ultimo tiver mais de 24h. */
async function scheduledBackup() {
  const { passphrase, dir, keep } = config.backup;
  if (!passphrase || hasRecentBackup(dir, DAY_MS - 60_000)) return;
  try {
    await createBackup(db, { dir, passphrase, keep });
    app.log.info("backup ok");
  } catch (error) {
    app.log.error({ err: error }, "backup falhou");
  }
}

app.addHook("onClose", async () => db.close());
for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.once(signal, () => void app.close());
}

try {
  await app.listen({ host: config.host, port: config.port });
  if (config.syncIntervalHours > 0) {
    void scheduledSync();
    setInterval(scheduledSync, config.syncIntervalHours * 60 * 60 * 1000).unref();
  }
  if (config.backup.passphrase) {
    void scheduledBackup();
    setInterval(scheduledBackup, 60 * 60 * 1000).unref();
  } else {
    app.log.warn("BACKUP_PASSPHRASE vazia: backup automatico desligado");
  }
} catch (error) {
  app.log.error(error);
  process.exitCode = 1;
}
