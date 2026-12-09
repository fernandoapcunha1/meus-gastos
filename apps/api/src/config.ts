export type Config = {
  host: string;
  port: number;
  apiToken: string;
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
