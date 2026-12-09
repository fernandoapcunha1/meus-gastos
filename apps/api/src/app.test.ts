import { describe, expect, it } from "vitest";
import { buildApp } from "./app.js";
import type { Config } from "./config.js";
import type { PluggyClient } from "./pluggy/client.js";

const config: Config = {
  host: "127.0.0.1",
  port: 0,
  apiToken: "t".repeat(40),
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
} as unknown as PluggyClient;

describe("API", () => {
  it("/health e publico", async () => {
    const res = await buildApp(config, fakePluggy).inject({ url: "/health" });
    expect(res.statusCode).toBe(200);
  });

  it("/api/* sem token retorna 401", async () => {
    const res = await buildApp(config, fakePluggy).inject({ url: "/api/items" });
    expect(res.statusCode).toBe(401);
  });

  it("/api/* com token errado retorna 401", async () => {
    const res = await buildApp(config, fakePluggy).inject({
      url: "/api/items",
      headers: { authorization: "Bearer errado" },
    });
    expect(res.statusCode).toBe(401);
  });

  it("/api/items com token correto retorna os itens", async () => {
    const res = await buildApp(config, fakePluggy).inject({
      url: "/api/items",
      headers: { authorization: `Bearer ${config.apiToken}` },
    });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual([
      { id: "item-1", connector: "Banco Teste", status: "UPDATED" },
    ]);
  });

  it("/api/transactions exige accountId", async () => {
    const res = await buildApp(config, fakePluggy).inject({
      url: "/api/transactions",
      headers: { authorization: `Bearer ${config.apiToken}` },
    });
    expect(res.statusCode).toBe(400);
  });
});
