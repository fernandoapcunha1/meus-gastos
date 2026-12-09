/**
 * Roda no PC: copia os backups criptografados do servidor para a pasta local de backups,
 * pela rede Tailscale (SSH). Os arquivos continuam cifrados.
 * Uso: npm run backup:pull               (servidor de BACKUP_SERVER no .env)
 *      npm run backup:pull -- ubuntu@meus-gastos
 */
import { execFileSync } from "node:child_process";
import { mkdirSync } from "node:fs";
import { BACKUP_SUFFIX, listBackups, pruneBackups } from "../src/backup.js";
import { loadConfig } from "../src/config.js";

const config = loadConfig();
const server = process.argv[2] ?? process.env.BACKUP_SERVER?.trim();
if (!server) {
  console.error("Informe o servidor: npm run backup:pull -- ubuntu@meus-gastos (ou BACKUP_SERVER no .env)");
  process.exit(1);
}
mkdirSync(config.backup.dir, { recursive: true });
execFileSync("scp", ["-q", `${server}:meus-gastos/backups/*${BACKUP_SUFFIX}`, config.backup.dir], { stdio: "inherit" });
pruneBackups(config.backup.dir, config.backup.keep);
console.log(`${listBackups(config.backup.dir).length} backups em ${config.backup.dir}`);
