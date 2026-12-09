import { timingSafeEqual } from "node:crypto";
import Fastify, { type FastifyInstance } from "fastify";
import type { SyncResult } from "@meus-gastos/shared";
import type { Config } from "./config.js";
import type { Repository } from "./db/repository.js";
import { PluggyClient, PluggyError } from "./pluggy/client.js";
import { toItemStatus } from "./pluggy/mappers.js";
import { syncAll } from "./sync.js";

function tokensMatch(received: string, expected: string): boolean {
  const a = Buffer.from(received);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

export type AppDeps = {
  pluggy: PluggyClient;
  repo: Repository;
};

export function buildApp(config: Config, { pluggy, repo }: AppDeps): FastifyInstance {
  const app = Fastify({
    logger: {
      level: "info",
      // Nunca registra credenciais nos logs.
      redact: ["req.headers.authorization", "req.headers.cookie"],
    },
  });

  // Tudo sob /api exige o token; /health fica aberto para checagem de disponibilidade.
  app.addHook("onRequest", async (request, reply) => {
    if (!request.url.startsWith("/api")) return;
    const header = request.headers.authorization ?? "";
    const token = header.startsWith("Bearer ") ? header.slice(7) : "";
    if (!tokensMatch(token, config.apiToken)) {
      return reply.code(401).send({ error: "unauthorized" });
    }
  });

  app.setErrorHandler((error, _request, reply) => {
    if (error instanceof PluggyError) {
      app.log.error({ status: error.status }, error.message);
      return reply.code(502).send({ error: "pluggy_error" });
    }
    if ((error as { validation?: unknown }).validation) {
      return reply.code(400).send({ error: "invalid_request" });
    }
    app.log.error(error);
    return reply.code(500).send({ error: "internal_error" });
  });

  app.get("/health", async () => ({ status: "ok" }));

  app.get("/api/items", async () => {
    const items = await Promise.all(config.pluggy.itemIds.map((id) => pluggy.getItem(id)));
    return items.map(toItemStatus);
  });

  // Contas e transacoes saem do banco local (rapido, sem gastar chamadas a Pluggy).
  app.get("/api/accounts", async () => repo.listAccounts());

  app.get<{
    Querystring: { accountId?: string; from?: string; to?: string; limit?: number };
  }>(
    "/api/transactions",
    {
      schema: {
        querystring: {
          type: "object",
          properties: {
            accountId: { type: "string", minLength: 1 },
            from: { type: "string", format: "date" },
            to: { type: "string", format: "date" },
            limit: { type: "integer", minimum: 1, maximum: 5000 },
          },
          additionalProperties: false,
        },
      },
    },
    async (request) => repo.listTransactions(request.query),
  );

  // Uma sync por vez: chamadas simultaneas recebem o resultado da que ja esta rodando.
  let running: Promise<SyncResult> | undefined;
  app.decorate("runSync", () => {
    running ??= syncAll({ pluggy, repo, itemIds: config.pluggy.itemIds }).finally(() => {
      running = undefined;
    });
    return running;
  });

  app.post("/api/sync", async () => app.runSync());

  return app;
}

declare module "fastify" {
  interface FastifyInstance {
    runSync(): Promise<SyncResult>;
  }
}
