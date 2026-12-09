import { describe, expect, it } from "vitest";
import { buildApp } from "./app.js";
import type { Config } from "./config.js";
import { openDatabase } from "./db/database.js";
import { Repository } from "./db/repository.js";
import type { PluggyClient } from "./pluggy/client.js";

const config: Config = {
  host: "127.0.0.1",
  port: 0,
  apiToken: "t".repeat(40),
  dbPath: ":memory:",
  syncIntervalHours: 0, backup: { dir: "backups", keep: 30 },
  pluggy: { clientId: "id", clientSecret: "s", itemIds: ["item-1"] },
};

const fakePluggy = {
  getItem: async () => ({
    id: "item-1",
    status: "UPDATED",
    connector: { id: 1, name: "Banco Teste" },
  }),
  listAccounts: async () => [],
  listTransactions: async () => [],
  listInvestments: async () => [],
  listBills: async () => [],
} as unknown as PluggyClient;

const deps = () => ({ pluggy: fakePluggy, repo: new Repository(openDatabase(":memory:")) });
const auth = { authorization: `Bearer ${config.apiToken}` };

describe("API", () => {
  it("/health e publico", async () => {
    const res = await buildApp(config, deps()).inject({ url: "/health" });
    expect(res.statusCode).toBe(200);
  });

  it("/api/* sem token retorna 401", async () => {
    const res = await buildApp(config, deps()).inject({ url: "/api/items" });
    expect(res.statusCode).toBe(401);
  });

  it("/api/* com token errado retorna 401", async () => {
    const res = await buildApp(config, deps()).inject({
      url: "/api/items",
      headers: { authorization: "Bearer errado" },
    });
    expect(res.statusCode).toBe(401);
  });

  it("/api/items com token correto retorna os itens", async () => {
    const res = await buildApp(config, deps()).inject({
      url: "/api/items",
      headers: { authorization: `Bearer ${config.apiToken}` },
    });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual([
      { id: "item-1", connector: "Banco Teste", status: "UPDATED" },
    ]);
  });

  it("/api/transactions rejeita data invalida", async () => {
    const res = await buildApp(config, deps()).inject({
      url: "/api/transactions?from=ontem",
      headers: auth,
    });
    expect(res.statusCode).toBe(400);
  });

  it("POST /api/sync grava no banco e /api/transactions le de la", async () => {
    const app = buildApp(config, deps());
    const sync = await app.inject({ method: "POST", url: "/api/sync", headers: auth });
    expect(sync.statusCode).toBe(200);
    expect(sync.json()).toMatchObject({ accounts: 0, investments: 0, upserted: 0, removed: 0 });
    const txs = await app.inject({ url: "/api/transactions", headers: auth });
    expect(txs.json()).toEqual([]);
  });

  it("/api/investments exige token e responde lista", async () => {
    const app = buildApp(config, deps());
    expect((await app.inject({ url: "/api/investments" })).statusCode).toBe(401);
    const res = await app.inject({ url: "/api/investments?all=true", headers: auth });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual([]);
  });

  it("POST /api/sync exige token", async () => {
    const res = await buildApp(config, deps()).inject({ method: "POST", url: "/api/sync" });
    expect(res.statusCode).toBe(401);
  });
});
