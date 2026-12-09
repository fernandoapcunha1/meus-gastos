/**
 * Abre um backup criptografado e grava o banco em data/restaurado-<data>.db.
 * Nunca sobrescreve o banco em uso: voce confere e troca manualmente.
 * Uso: npm run restore                 (o backup mais recente de BACKUP_DIR)
 *      npm run restore -- <arquivo.db.enc>
 */
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { decrypt, listBackups } from "../src/backup.js";
import { loadConfig } from "../src/config.js";

const config = loadConfig();
if (!config.backup.passphrase) {
  console.error("Defina BACKUP_PASSPHRASE no .env (a mesma usada para criar o backup).");
  process.exit(1);
}
const file = process.argv[2] ?? listBackups(config.backup.dir)[0];
if (!file) {
  console.error(`Nenhum backup em ${config.backup.dir}.`);
  process.exit(1);
}

const plain = decrypt(readFileSync(file), config.backup.passphrase);
const out = join(dirname(config.dbPath), `restaurado-${new Date().toISOString().slice(0, 19).replace(/:/g, "-")}.db`);
writeFileSync(out, plain, { mode: 0o600 });

const db = new DatabaseSync(out, { readOnly: true });
const ok = (db.prepare("PRAGMA integrity_check").get() as { integrity_check: string }).integrity_check;
const n = (db.prepare("SELECT COUNT(*) AS n FROM transactions").get() as { n: number }).n;
db.close();

console.log(`Restaurado em ${out}\nIntegridade: ${ok} | transacoes: ${n}`);
console.log(`Para usar: pare a API, troque ${config.dbPath} por este arquivo e inicie de novo.`);
