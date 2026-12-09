/**
 * Cria agora um backup criptografado do banco (alem do automatico diario da API).
 * Uso: npm run backup
 */
import { statSync } from "node:fs";
import { createBackup } from "../src/backup.js";
import { loadConfig } from "../src/config.js";
import { openDatabase } from "../src/db/database.js";

const config = loadConfig();
const { passphrase, dir, keep } = config.backup;
if (!passphrase) {
  console.error("Defina BACKUP_PASSPHRASE no .env (minimo 12 caracteres).");
  process.exit(1);
}
const db = openDatabase(config.dbPath);
try {
  const file = await createBackup(db, { dir, passphrase, keep });
  console.log(`Backup criado: ${file} (${Math.round(statSync(file).size / 1024)} KB)`);
} finally {
  db.close();
}
