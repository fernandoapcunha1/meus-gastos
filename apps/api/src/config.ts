import { isAbsolute, resolve } from "node:path";

/** Raiz do repositorio (apps/api/src -> ../../..). */
const REPO_ROOT = resolve(import.meta.dirname, "../../..");

export type Config = {
  host: string;
  port: number;
  apiToken: string;
  /** Caminho do arquivo SQLite. */
  dbPath: string;
  /** Intervalo da sincronizacao automatica em horas (0 = desligada). */
  syncIntervalHours: number;
  pluggy: {
    clientId: string;
    clientSecret: string;
    itemIds: string[];
  };
};

function required(env: NodeJS.ProcessEnv, name: string): string {
  const value = env[name]?.trim();
  if (!value) {
    throw new Error(`Variavel de ambiente obrigatoria ausente: ${name}`);
  }
  return value;
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const apiToken = required(env, "API_TOKEN");
  if (apiToken.length < 32) {
    throw new Error("API_TOKEN deve ter ao menos 32 caracteres.");
  }

  return {
    // Padrao local: so aceita conexoes da propria maquina (ou da rede privada, se configurado).
    host: env.HOST?.trim() || "127.0.0.1",
    port: Number(env.PORT ?? 3000),
    apiToken,
    dbPath: resolveDbPath(env.DB_PATH?.trim() || "data/meus-gastos.db"),
    syncIntervalHours: Number(env.SYNC_INTERVAL_HOURS ?? 6),
    pluggy: {
      clientId: required(env, "PLUGGY_CLIENT_ID"),
      clientSecret: required(env, "PLUGGY_CLIENT_SECRET"),
      itemIds: (env.PLUGGY_ITEM_IDS ?? "")
        .split(",")
        .map((id) => id.trim())
        .filter(Boolean),
    },
  };
}

/** Caminhos relativos sao a partir da raiz do repositorio, nao da pasta onde o comando rodou. */
function resolveDbPath(path: string): string {
  return path === ":memory:" || isAbsolute(path) ? path : resolve(REPO_ROOT, path);
}
