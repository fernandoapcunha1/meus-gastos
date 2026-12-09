import { timingSafeEqual } from "node:crypto";
import Fastify, { type FastifyInstance } from "fastify";
import { GROUPS, type NewManualTransaction, type SyncResult, type TransactionPatch } from "@meus-gastos/shared";
import type { Config } from "./config.js";
import type { Repository } from "./db/repository.js";
import { recurringExpenses, savingsHistory } from "./insights.js";
import { createManualTransaction, ManualEntryError } from "./manual.js";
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
    if (error instanceof ManualEntryError) {
      return reply.code(error.status).send({ error: error.message });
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

  app.get<{ Querystring: { month?: string } }>(
    "/api/summary",
    {
      schema: {
        querystring: {
          type: "object",
          properties: { month: { type: "string", pattern: "^\\d{4}-(0[1-9]|1[0-2])$" } },
          additionalProperties: false,
        },
      },
    },
    async (request) => repo.monthSummary(request.query.month ?? new Date().toISOString().slice(0, 7)),
  );

  app.get("/api/cards", async () => repo.cardSummaries());

  app.get<{ Querystring: { all?: boolean } }>(
    "/api/investments",
    {
      schema: {
        querystring: {
          type: "object",
          properties: { all: { type: "boolean" } },
          additionalProperties: false,
        },
      },
    },
    async (request) => repo.listInvestments({ all: request.query.all }),
  );

  app.get<{
    Querystring: { accountId?: string; from?: string; to?: string; limit?: number; includeFuture?: boolean };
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
            includeFuture: { type: "boolean" },
          },
          additionalProperties: false,
        },
      },
    },
    async (request) => repo.listTransactions(request.query),
  );

  // Correcao manual de grupo / interno, com opcao de regra para as parecidas.
  app.patch<{ Params: { id: string }; Body: TransactionPatch }>(
    "/api/transactions/:id",
    {
      schema: {
        body: {
          type: "object",
          additionalProperties: false,
          properties: {
            group: { anyOf: [{ type: "string", enum: Object.keys(GROUPS) }, { type: "null" }] },
            internal: { type: ["boolean", "null"] },
            applyToSimilar: { type: "boolean" },
          },
        },
      },
    },
    async (request, reply) => {
      const updated = repo.patchTransaction(request.params.id, request.body);
      if (!updated) return reply.code(404).send({ error: "Transacao nao encontrada." });
      return updated;
    },
  );

  app.get<{ Params: { id: string } }>("/api/transactions/:id", async (request, reply) => {
    const t = repo.getTransaction(request.params.id);
    return t ?? reply.code(404).send({ error: "Transacao nao encontrada." });
  });

  app.get<{ Params: { id: string } }>("/api/transactions/:id/similar", async (request) => ({
    count: repo.countSimilar(request.params.id),
  }));

  // Meta de economia mensal.
  app.get("/api/goal", async () => ({ monthly: repo.getSavingsGoal() }));
  app.put<{ Body: { monthly: number } }>(
    "/api/goal",
    {
      schema: {
        body: {
          type: "object",
          required: ["monthly"],
          additionalProperties: false,
          properties: { monthly: { type: "number", minimum: 0, maximum: 10_000_000 } },
        },
      },
    },
    async (request) => {
      repo.setSavingsGoal(request.body.monthly);
      return { monthly: repo.getSavingsGoal() };
    },
  );

  app.get<{ Querystring: { months?: number } }>(
    "/api/savings",
    {
      schema: {
        querystring: {
          type: "object",
          additionalProperties: false,
          properties: { months: { type: "integer", minimum: 1, maximum: 36 } },
        },
      },
    },
    async (request) => savingsHistory(repo, request.query.months ?? 12),
  );

  app.get("/api/recurring", async () => recurringExpenses(repo));

  // Uma sync por vez: chamadas simultaneas recebem o resultado da que ja esta rodando.
  let running: Promise<SyncResult> | undefined;
  app.decorate("runSync", () => {
    running ??= syncAll({ pluggy, repo, itemIds: config.pluggy.itemIds }).finally(() => {
      running = undefined;
    });
    return running;
  });

  app.post("/api/sync", async () => app.runSync());

  // Lancamentos manuais nos vales (Alelo).
  app.post<{ Body: NewManualTransaction }>(
    "/api/manual-transactions",
    {
      schema: {
        body: {
          type: "object",
          required: ["accountId", "kind", "amount", "date", "description"],
          additionalProperties: false,
          properties: {
            accountId: { type: "string", minLength: 1 },
            kind: { type: "string", enum: ["credit", "expense"] },
            amount: { type: "number", exclusiveMinimum: 0, maximum: 1_000_000 },
            date: { type: "string", format: "date" },
            description: { type: "string", minLength: 1, maxLength: 200 },
            category: { type: "string", maxLength: 60 },
          },
        },
      },
    },
    async (request, reply) => reply.code(201).send(createManualTransaction(repo, request.body)),
  );

  app.delete<{ Params: { id: string } }>("/api/manual-transactions/:id", async (request, reply) => {
    if (!repo.deleteManualTransaction(request.params.id)) {
      return reply.code(404).send({ error: "Lancamento manual nao encontrado." });
    }
    return reply.code(204).send();
  });

  return app;
}

declare module "fastify" {
  interface FastifyInstance {
    runSync(): Promise<SyncResult>;
  }
}
