/**
 * Mostra um QR code para configurar o app: endereco da API (pela rede Tailscale) + API_TOKEN.
 * Uso: npm run pair   (ou API_PUBLIC_URL=http://... npm run pair)
 * O QR contem o token: mostre so para o seu celular e nao tire print.
 */
import { execFileSync } from "node:child_process";
import qrcode from "qrcode-terminal";
import { loadConfig } from "../src/config.js";

const TAILSCALE_WIN = "C:\\Program Files\\Tailscale\\tailscale.exe";

function tailscaleUrl(port: number): string | undefined {
  for (const bin of ["tailscale", TAILSCALE_WIN]) {
    try {
      const status = JSON.parse(execFileSync(bin, ["status", "--json"], { encoding: "utf8" }));
      const dns = String(status.Self?.DNSName ?? "").replace(/\.$/, "");
      if (dns) return `http://${dns}:${port}`;
    } catch {
      // tenta o proximo caminho
    }
  }
  return undefined;
}

const config = loadConfig();
const url = process.env.API_PUBLIC_URL?.trim() || tailscaleUrl(config.port);
if (!url) {
  console.error("Nao achei o Tailscale. Rode com API_PUBLIC_URL=http://<endereco>:<porta> npm run pair");
  process.exit(1);
}

console.log(`\nEscaneie no app (Configuracoes > Escanear QR do PC).\nAPI: ${url}\n`);
qrcode.generate(JSON.stringify({ url, token: config.apiToken }), { small: true });
console.log("\nO QR contem o seu token. Feche este terminal depois de escanear.\n");
