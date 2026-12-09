import { describe, expect, it } from "vitest";
import { MeusGastos, Repository, syncAll, type PluggyAccount, type PluggyClient, type PluggyTransaction } from "@meus-gastos/core";
import { openDatabase } from "./db/database.js";

const accounts: Record<string, PluggyAccount[]> = {
  "item-1": [
    { id: "brad", itemId: "item-1", type: "BANK", name: "Banco Bradesco", balance: 0, currencyCode: "BRL" },
    { id: "card", itemId: "item-1", type: "CREDIT", subtype: "CREDIT_CARD", name: "VISA", balance: 0, currencyCode: "BRL" },
  ],
  "item-2": [{ id: "nu", itemId: "item-2", type: "BANK", name: "Nu Pagamentos S.A.", balance: 0, currencyCode: "BRL" }],
};

/** Valores como a Pluggy manda: no cartao, positivo = compra. */
function tx(id: string, accountId: string, amount: number, description: string, category: string | null, date: string): PluggyTransaction {
  return { id, accountId, amount, description, category, date: `${date}T15:00:00.000Z`, currencyCode: "BRL", status: "POSTED" };
}

async function setup(txs: PluggyTransaction[]) {
  const repo = new Repository(openDatabase(":memory:"));
  const pluggy = {
    getItem: async (id: string) => ({ id, status: "UPDATED", connector: { id: 1, name: "MeuPluggy" } }),
    listAccounts: async (itemId: string) => accounts[itemId],
    listTransactions: async (accountId: string) => txs.filter((t) => t.accountId === accountId),
    listInvestments: async () => [],
    listBills: async () => [],
  } as unknown as PluggyClient;
  await syncAll({ pluggy, repo, itemIds: ["item-1", "item-2"] });
  return { repo, svc: new MeusGastos({ repo }) };
}

const base = [
  tx("salario", "brad", 5000, "SALARIO EMPRESA X", "Salary", "2026-10-05"),
  tx("mercado", "card", 200, "SUPERMERCADO BOM", "Groceries", "2026-10-06"),
  tx("estorno", "card", -50, "ESTORNO SUPERMERCADO BOM", "Groceries", "2026-10-07"),
  tx("uber", "brad", -30, "UBER *TRIP", "Taxi and ride-hailing", "2026-10-06"),
  // Pagar a fatura nao e gasto: a compra ja contou no cartao.
  tx("fatura", "brad", -200, "PAGAMENTO FATURA CARTAO", "Credit card payment", "2026-10-10"),
  // Entre contas proprias: sai de uma, entra na outra, nao e gasto nem entrada.
  tx("ted-out", "brad", -1000, "TED MESMA TITULARIDADE", "Same person transfer", "2026-10-11"),
  tx("ted-in", "nu", 1000, "TED MESMA TITULARIDADE", "Same person transfer", "2026-10-11"),
  // Aplicar no CDB e guardar, nao gastar.
  tx("cdb", "brad", -500, "APLICACAO CDB", null, "2026-10-12"),
  tx("aluguel", "brad", -1500, "ALUGUEL OUTUBRO", "Rent", "2026-10-01"),
  tx("nov-mercado", "card", 80, "SUPERMERCADO BOM", "Groceries", "2026-11-03"),
  tx("nov-salario", "brad", 5000, "SALARIO EMPRESA X", "Salary", "2026-11-05"),
];

describe("relatorio do periodo", () => {
  it("fatura, transferencias entre contas proprias e aplicacoes ficam fora", async () => {
    const { svc } = await setup(base);
    const r = svc.report("2026-10-01", "2026-10-31");
    expect(r.income).toBe(5000);
    // aluguel 1500 + mercado (200 - 50 de estorno) + uber 30
    expect(r.expenses).toBe(1680);
    expect(r.days).toBe(31);
  });

  it("bate com o resumo do mes do Inicio", async () => {
    const { svc } = await setup(base);
    const r = svc.report("2026-10-01", "2026-10-31");
    const s = svc.summary("2026-10");
    expect(r.income).toBe(s.income);
    expect(r.expenses).toBe(s.expenses);
  });

  it("agrupa por categoria: estorno abate o total mas nao conta como compra", async () => {
    const { svc } = await setup(base);
    const r = svc.report("2026-10-01", "2026-10-31");
    expect(r.byGroup.map((g) => g.group)).toEqual(["moradia", "mercado", "transporte"]);
    expect(r.byGroup.find((g) => g.group === "mercado")).toEqual({ group: "mercado", total: 150, count: 1 });
  });

  it("gasto por dia e maiores gastos", async () => {
    const { svc } = await setup(base);
    const r = svc.report("2026-10-01", "2026-10-31");
    expect(r.daily["2026-10-06"]).toBe(230);
    // dia so com estorno: nada a mostrar no calendario
    expect(r.daily["2026-10-07"]).toBeUndefined();
    expect(r.daily["2026-10-10"]).toBeUndefined();
    expect(r.top.map((t) => t.id)).toEqual(["aluguel", "mercado", "uber"]);
  });

  it("mes a mes inclui meses sem lancamento", async () => {
    const { svc } = await setup(base);
    const r = svc.report("2026-09-01", "2026-11-30");
    expect(r.months).toEqual([
      { month: "2026-09", income: 0, expenses: 0 },
      { month: "2026-10", income: 5000, expenses: 1680 },
      { month: "2026-11", income: 5000, expenses: 80 },
    ]);
  });

  it("o que o usuario marca como interno sai dos totais", async () => {
    const { svc } = await setup(base);
    svc.patchTransaction("uber", { internal: true });
    const r = svc.report("2026-10-01", "2026-10-31");
    expect(r.expenses).toBe(1650);
    expect(r.byGroup.some((g) => g.group === "transporte")).toBe(false);
  });

  it("periodo vazio", async () => {
    const { svc } = await setup(base);
    const r = svc.report("2025-01-01", "2025-01-31");
    expect(r).toMatchObject({ income: 0, expenses: 0, byGroup: [], top: [], daily: {} });
  });

  it("detalhe da categoria: historico de 6 meses e gastos do mes", async () => {
    const { svc } = await setup(base);
    expect(svc.groupHistory("mercado", "2026-11", 3)).toEqual([
      { month: "2026-09", total: 0 },
      { month: "2026-10", total: 150 },
      { month: "2026-11", total: 80 },
    ]);
    expect(svc.groupExpenses("mercado", "2026-10-01", "2026-10-31").map((t) => t.id)).toEqual(["estorno", "mercado"]);
    // a fatura e interna: nao aparece em nenhuma categoria
    expect(svc.groupExpenses("transferencias", "2026-10-01", "2026-10-31")).toEqual([]);
  });
});
