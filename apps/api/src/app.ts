import { timingSafeEqual } from "node:crypto";
import Fastify, { type FastifyInstance } from "fastify";
import { GROUPS, type NewManualTransaction, type SyncResult, type TransactionPatch } from "@meus-gastos/shared";
import type { Config } from "./config.js";
import { ManualEntryError, MeusGastos, PluggyError, type PluggyClient, type Repository } from "@meus-gastos/core";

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
  // Toda a logica fica no nucleo (@meus-gastos/core); aqui so a casca HTTP.
  const svc = new MeusGastos({ repo, pluggy, itemIds: config.pluggy.itemIds });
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

  app.get("/api/items", async () => svc.items());

  // Contas e transacoes saem do banco local (rapido, sem gastar chamadas a Pluggy).
  app.get("/api/accounts", async () => svc.accounts());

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
    async (request) => svc.summary(request.query.month ?? new Date().toISOString().slice(0, 7)),
  );

  app.get("/api/cards", async () => svc.cards());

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
    async (request) => svc.investments(request.query.all),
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
    async (request) => svc.transactions(request.query),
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
    async (request) => svc.patchTransaction(request.params.id, request.body),
  );

  app.get<{ Params: { id: string } }>("/api/transactions/:id", async (request) => svc.transaction(request.params.id));

  app.get<{ Params: { id: string } }>("/api/transactions/:id/similar", async (request) => ({
    count: svc.similarCount(request.params.id),
  }));

  // Meta de economia mensal.
  app.get("/api/goal", async () => ({ monthly: svc.goal() }));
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
    async (request) => ({ monthly: svc.setGoal(request.body.monthly) }),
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
    async (request) => svc.savings(request.query.months ?? 12),
  );

  app.get("/api/recurring", async () => svc.recurring());

  // Uma sync por vez (o servico reaproveita a que ja esta rodando).
  app.decorate("runSync", () => svc.sync());

  app.post("/api/sync", async () => app.runSync());

  // Lancamentos manuais (vales e contas manuais).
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
            group: { type: "string", maxLength: 40 },
          },
        },
      },
    },
    async (request, reply) => reply.code(201).send(svc.createManual(request.body)),
  );

  app.delete<{ Params: { id: string } }>("/api/manual-transactions/:id", async (request, reply) => {
    svc.deleteManual(request.params.id);
    return reply.code(204).send();
  });

  return app;
}

declare module "fastify" {
  interface FastifyInstance {
    runSync(): Promise<SyncResult>;
  }
}
