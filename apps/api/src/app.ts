import { timingSafeEqual } from "node:crypto";
import Fastify, { type FastifyInstance } from "fastify";
import type { Config } from "./config.js";
import { PluggyClient, PluggyError } from "./pluggy/client.js";
import { toAccount, toItemStatus, toTransaction } from "./pluggy/mappers.js";

function tokensMatch(received: string, expected: string): boolean {
  const a = Buffer.from(received);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

export function buildApp(config: Config, pluggy: PluggyClient): FastifyInstance {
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

  app.get("/api/accounts", async () => {
    const lists = await Promise.all(
      config.pluggy.itemIds.map((id) => pluggy.listAccounts(id)),
    );
    return lists.flat().map(toAccount);
  });

  app.get<{ Querystring: { accountId: string; from?: string; to?: string } }>(
    "/api/transactions",
    {
      schema: {
        querystring: {
          type: "object",
          required: ["accountId"],
          properties: {
            accountId: { type: "string", minLength: 1 },
            from: { type: "string", format: "date" },
            to: { type: "string", format: "date" },
          },
        },
      },
    },
    async (request) => {
      const { accountId, from, to } = request.query;
      const txs = await pluggy.listTransactions(accountId, { from, to });
      return txs.map(toTransaction);
    },
  );

  return app;
}
