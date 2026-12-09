/**
 * Configura o app no celular com um QR code: credenciais da Pluggy e, se houver BACKUP_PASSPHRASE,
 * um link temporario para o celular baixar os seus dados atuais (backup criptografado).
 * O link so existe dentro da sua rede Tailscale, vale para um download e expira em 15 minutos.
 *
 * Uso: npm run pair               (credenciais + dados)
 *      npm run pair -- --sem-dados (so as credenciais; o celular comeca do zero pela Pluggy)
 *
 * O QR contem o Client Secret da Pluggy: mostre so para o seu celular e nao tire print.
 */
import { execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import qrcode from "qrcode-terminal";
import { createBackup } from "../src/backup.js";
import { loadConfig } from "../src/config.js";
import { openDatabase } from "../src/db/database.js";

const TAILSCALE_WIN = "C:\\Program Files\\Tailscale\\tailscale.exe";
const PORT = Number(process.env.PAIR_PORT ?? 3001);
const EXPIRES_MS = 15 * 60 * 1000;

function tailscale(args: string[]): string | undefined {
  for (const bin of ["tailscale", TAILSCALE_WIN]) {
    try {
      return execFileSync(bin, args, { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
    } catch {
      // tenta o proximo caminho
    }
  }
  return undefined;
}

function tailscaleName(): string | undefined {
  const raw = tailscale(["status", "--json"]);
  if (!raw) return undefined;
  return String(JSON.parse(raw).Self?.DNSName ?? "").replace(/\.$/, "") || undefined;
}

const config = loadConfig();
const { clientId, clientSecret, itemIds } = config.pluggy;
if (itemIds.length === 0) {
  console.error("PLUGGY_ITEM_IDS vazio no .env.");
  process.exit(1);
}

const withData = !process.argv.includes("--sem-dados");
let backupUrl: string | undefined;
let cleanup = () => {};

if (withData) {
  const name = tailscaleName();
  if (!config.backup.passphrase) {
    console.log("\nSem BACKUP_PASSPHRASE no .env: so as credenciais vao no QR (o celular comeca do zero).");
  } else if (!existsSync(config.dbPath)) {
    console.log("\nSem banco local: so as credenciais vao no QR.");
  } else if (!name) {
    console.log("\nTailscale nao encontrado: so as credenciais vao no QR.");
  } else {
    const dir = mkdtempSync(join(tmpdir(), "meus-gastos-pair-"));
    const db = openDatabase(config.dbPath);
    const file = await createBackup(db, { dir, passphrase: config.backup.passphrase, keep: 1 });
    db.close();
    const body = readFileSync(file);
    const path = `/${randomBytes(16).toString("hex")}.db.enc`;

    const server = createServer((req, res) => {
      if (req.method !== "GET" || req.url !== path) {
        res.writeHead(404).end();
        return;
      }
      res.writeHead(200, { "content-type": "application/octet-stream", "content-length": body.length });
      res.end(body, () => {
        console.log("\nO celular baixou os dados. Pode fechar este terminal.");
        setTimeout(() => cleanup(), 1500);
      });
    });
    // Escuta so localmente; o tailscale serve publica a porta apenas na sua rede Tailscale.
    await new Promise<void>((ok) => server.listen(PORT, "127.0.0.1", ok));
    tailscale(["serve", "--bg", `--http=${PORT}`, `http://127.0.0.1:${PORT}`]);
    backupUrl = `http://${name}:${PORT}${path}`;

    const timer = setTimeout(() => {
      console.log("\nO link expirou (15 min). Rode npm run pair de novo se precisar.");
      cleanup();
    }, EXPIRES_MS);
    cleanup = () => {
      clearTimeout(timer);
      tailscale(["serve", `--http=${PORT}`, "off"]);
      server.close();
      rmSync(dir, { recursive: true, force: true });
      process.exit(0);
    };
    process.once("SIGINT", () => cleanup());
  }
}

console.log("\nNo celular: Configuracoes > Escanear QR do PC.");
if (backupUrl) console.log("Depois de escanear, o app pede a senha do backup (BACKUP_PASSPHRASE do .env).");
console.log("");
qrcode.generate(JSON.stringify({ pluggy: { clientId, clientSecret, itemIds }, backupUrl }), { small: true });
console.log("\nO QR contem o Client Secret da Pluggy. Feche este terminal depois de escanear.\n");
if (!backupUrl) process.exit(0);
