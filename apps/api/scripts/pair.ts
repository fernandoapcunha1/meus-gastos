/**
 * Mostra um QR code para configurar o app: endereco da API (pela rede Tailscale) + API_TOKEN.
 * Uso: npm run pair   (ou API_PUBLIC_URL=http://... npm run pair)
 * O QR contem o token: mostre so para o seu celular e nao tire print.
 */
import { execFileSync } from "node:child_process";
import qrcode from "qrcode-terminal";
import { loadConfig } from "../src/config.js";

const TAILSCALE_WIN = "C:\\Program Files\\Tailscale\\tailscale.exe";

/** Se o `tailscale serve` publica HTTPS (porta 443) neste nome, usa https://<nome>. */
function servesHttps(bin: string, dns: string): boolean {
  try {
    const serve = JSON.parse(execFileSync(bin, ["serve", "status", "--json"], { encoding: "utf8" }) || "{}");
    return Object.keys(serve.Web ?? {}).includes(`${dns}:443`);
  } catch {
    return false;
  }
}

function tailscaleUrl(port: number): string | undefined {
  for (const bin of ["tailscale", TAILSCALE_WIN]) {
    try {
      const status = JSON.parse(execFileSync(bin, ["status", "--json"], { encoding: "utf8" }));
      const dns = String(status.Self?.DNSName ?? "").replace(/\.$/, "");
      if (dns) return servesHttps(bin, dns) ? `https://${dns}` : `http://${dns}:${port}`;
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

console.log(`\nEscaneie no app (Configuracoes > Escanear QR).\nAPI: ${url}\n`);
qrcode.generate(JSON.stringify({ url, token: config.apiToken }), { small: true });
console.log("\nO QR contem o seu token. Feche este terminal depois de escanear.\n");
