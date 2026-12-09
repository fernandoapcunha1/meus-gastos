import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { afterEach, describe, expect, it } from "vitest";
import { buildApp } from "./app.js";
import type { Config } from "./config.js";
import { openDatabase } from "./db/database.js";
import { migrations } from "@meus-gastos/core";
import { Repository } from "@meus-gastos/core";
import type { PluggyClient } from "@meus-gastos/core";
import { createManualTransaction } from "@meus-gastos/core";
import { syncAll } from "@meus-gastos/core";

const config: Config = {
  host: "127.0.0.1", port: 0, apiToken: "t".repeat(40), dbPath: ":memory:", syncIntervalHours: 0, backup: { dir: "backups", keep: 30 },
  pluggy: { clientId: "id", clientSecret: "s", itemIds: ["item-1"] },
};
const auth = { authorization: `Bearer ${config.apiToken}` };

const fakePluggy = {
  getItem: async () => ({ id: "item-1", status: "UPDATED", connector: { id: 1, name: "Banco" } }),
  listAccounts: async () => [
    { id: "acc-bank", itemId: "item-1", type: "BANK", name: "Conta", balance: 100, currencyCode: "BRL" },
  ],
  listTransactions: async () => [],
  listInvestments: async () => [],
  listBills: async () => [],
} as unknown as PluggyClient;

function setup() {
  const repo = new Repository(openDatabase(":memory:"));
  const app = buildApp(config, { pluggy: fakePluggy, repo });
  const post = (body: object) =>
    app.inject({ method: "POST", url: "/api/manual-transactions", headers: auth, payload: body });
  return { repo, app, post };
}

const expense = { accountId: "vale-refeicao", kind: "expense", amount: 42.5, date: "2026-12-07", description: "Almoco" };

describe("vales (lancamentos manuais)", () => {
  it("cria os dois vales com saldo zero", () => {
    const { repo } = setup();
    const vales = repo.listAccounts().filter((a) => a.kind === "BENEFIT");
    expect(vales.map((v) => [v.id, v.balance, v.source])).toEqual([
      ["vale-alimentacao", 0, "manual"],
      ["vale-refeicao", 0, "manual"],
    ]);
  });

  it("credito entra positivo, gasto negativo, e o saldo e a soma", async () => {
    const { repo, post } = setup();
    const credit = await post({ ...expense, kind: "credit", amount: 880, description: "Beneficio" });
    const spent = await post(expense);
    expect(credit.statusCode).toBe(201);
    expect(credit.json()).toMatchObject({ amount: 880, type: "CREDIT", source: "manual" });
    expect(spent.json()).toMatchObject({ amount: -42.5, type: "DEBIT", date: "2026-12-07T12:00:00.000Z" });
    expect(repo.listAccounts().find((a) => a.id === "vale-refeicao")?.balance).toBe(837.5);
  });

  it("apaga lancamento manual (204) e responde 404 se nao existir", async () => {
    const { app, post, repo } = setup();
    const { id } = (await post(expense)).json();
    const del = () => app.inject({ method: "DELETE", url: `/api/manual-transactions/${id}`, headers: auth });
    expect((await del()).statusCode).toBe(204);
    expect((await del()).statusCode).toBe(404);
    expect(repo.listTransactions()).toEqual([]);
  });

  it("nao apaga transacao da Pluggy pela rota de lancamento manual", async () => {
    const { app, repo } = setup();
    await syncAll({
      pluggy: { ...fakePluggy, listTransactions: async () => [
        { id: "px", accountId: "acc-bank", description: "x", amount: -1, currencyCode: "BRL", date: "2026-12-01T00:00:00.000Z" },
      ] } as unknown as PluggyClient,
      repo, itemIds: ["item-1"],
    });
    const res = await app.inject({ method: "DELETE", url: "/api/manual-transactions/px", headers: auth });
    expect(res.statusCode).toBe(404);
    expect(repo.getTransaction("px")).toBeDefined();
  });

  it("recusa lancar em conta do banco", async () => {
    const { app, post } = setup();
    await app.inject({ method: "POST", url: "/api/sync", headers: auth });
    const res = await post({ ...expense, accountId: "acc-bank" });
    expect(res.statusCode).toBe(400);
  });

  it("valida o corpo: valor positivo, data valida, conta existente", async () => {
    const { post } = setup();
    expect((await post({ ...expense, amount: 0 })).statusCode).toBe(400);
    expect((await post({ ...expense, amount: -5 })).statusCode).toBe(400);
    expect((await post({ ...expense, date: "07/12/2026" })).statusCode).toBe(400);
    expect((await post({ ...expense, kind: "outro" })).statusCode).toBe(400);
    expect((await post({ ...expense, description: "" })).statusCode).toBe(400);
    expect((await post({ ...expense, accountId: "nao-existe" })).statusCode).toBe(404);
  });

  it("exige token", async () => {
    const { app } = setup();
    const res = await app.inject({ method: "POST", url: "/api/manual-transactions", payload: expense });
    expect(res.statusCode).toBe(401);
  });

  it("a sync da Pluggy nao mexe nos vales", async () => {
    const { app, post, repo } = setup();
    await post(expense);
    await app.inject({ method: "POST", url: "/api/sync", headers: auth });
    await app.inject({ method: "POST", url: "/api/sync", headers: auth });
    expect(repo.listTransactions({ accountId: "vale-refeicao" })).toHaveLength(1);
    expect(repo.listAccounts().filter((a) => a.kind === "BENEFIT")).toHaveLength(2);
  });
});

describe("resumo do mes", () => {
  it("ignora movimentacoes internas, abate estorno e inclui vales nos gastos", async () => {
    const repo = new Repository(openDatabase(":memory:"));
    await syncAll({
      repo, itemIds: ["item-1"],
      pluggy: {
        ...fakePluggy,
        listAccounts: async () => [
          { id: "acc-bank", itemId: "item-1", type: "BANK", name: "Banco Bradesco", balance: 100, currencyCode: "BRL" },
          { id: "acc-card", itemId: "item-1", type: "CREDIT", name: "Visa", balance: 0, currencyCode: "BRL" },
        ],
        listTransactions: async (accountId: string) => {
          const t = (id: string, amount: number, category: string, date = "2026-12-05T10:00:00.000Z") =>
            ({ id, accountId, description: id, amount, currencyCode: "BRL", date, category });
          return accountId === "acc-bank"
            ? [t("salario", 5000, "Salary"), t("aplicacao", -3000, "Investments"), t("fatura", -800, "Credit card payment"),
               t("mercado", -200, "Groceries"), t("mes-passado", -999, "Groceries", "2026-11-30T10:00:00.000Z")]
            // No cartao a Pluggy manda compra positiva; o sync inverte.
            : [t("uber", 30, "Taxi and ride-hailing"), t("estorno", -10, "Taxi and ride-hailing"), t("pgto", -800, "Credit card payment")];
        },
      } as unknown as PluggyClient,
    });
    createManualTransactionForTest(repo);

    const s = repo.monthSummary("2026-12");
    expect(s.income).toBe(5000);
    expect(s.expenses).toBe(200 + 20 + 40);
    expect(s.byGroup).toEqual([
      { group: "mercado", total: 200 },
      // Vale refeicao sem categoria cai em "Alimentacao fora".
      { group: "alimentacao", total: 40 },
      { group: "transporte", total: 20 },
    ]);
    // Guardado = aplicado - resgatado (a aplicacao de 3000).
    expect(s.saved).toBe(3000);
    expect(s.applied).toBe(3000);
    expect(s.goal).toBe(3000);
    expect(s.bankBalance).toBe(100);
  });
});

function createManualTransactionForTest(repo: Repository) {
  createManualTransaction(repo, { accountId: "vale-refeicao", kind: "credit", amount: 880, date: "2026-12-01", description: "Beneficio" });
  createManualTransaction(repo, { accountId: "vale-refeicao", kind: "expense", amount: 40, date: "2026-12-02", description: "Almoco" });
}

describe("migration 2 em banco existente", () => {
  let dir: string | undefined;
  afterEach(() => { if (dir) rmSync(dir, { recursive: true, force: true }); });

  it("preserva contas e transacoes da versao 1", () => {
    dir = mkdtempSync(join(tmpdir(), "mg-"));
    const file = join(dir, "v1.db");
    const old = new DatabaseSync(file);
    old.exec(migrations[0]);
    old.exec(`PRAGMA user_version = 1;
      INSERT INTO items VALUES ('item-1', 'Banco', 'UPDATED', NULL, '2026-12-01');
      INSERT INTO accounts VALUES ('acc-1', 'item-1', 'CREDIT', NULL, 'Cartao', 5000, 'BRL', '2026-12-01');
      INSERT INTO transactions (id, account_id, date, description, amount_cents, currency, status, created_at, synced_at)
        VALUES ('t1', 'acc-1', '2026-11-30T00:00:00.000Z', 'Compra', -1990, 'BRL', 'POSTED', '2026-12-01', '2026-12-01');
      INSERT INTO sync_state VALUES ('acc-1', '2026-12-01');`);
    old.close();

    const db = openDatabase(file);
    const repo = new Repository(db);
    expect((db.prepare("PRAGMA user_version").get() as { user_version: number }).user_version).toBe(migrations.length);
    expect(repo.listAccounts().map((a) => [a.id, a.kind, a.balance, a.source])).toEqual([
      ["acc-1", "CREDIT", 50, "pluggy"],
      ["vale-alimentacao", "BENEFIT", 0, "manual"],
      ["vale-refeicao", "BENEFIT", 0, "manual"],
    ]);
    expect(repo.listTransactions()).toEqual([expect.objectContaining({ id: "t1", amount: -19.9, source: "pluggy" })]);
    // A migration 5 zera o estado da sync de proposito: a proxima busca o historico todo.
    expect(repo.getLastSync("acc-1")).toBeUndefined();
    expect(db.prepare("PRAGMA foreign_key_check").all()).toEqual([]);
    expect((db.prepare("PRAGMA foreign_keys").get() as { foreign_keys: number }).foreign_keys).toBe(1);
    db.close();
  });
});
