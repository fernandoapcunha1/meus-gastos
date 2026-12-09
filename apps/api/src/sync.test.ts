import { describe, expect, it } from "vitest";
import { openDatabase } from "./db/database.js";
import { Repository } from "./db/repository.js";
import type { PluggyAccount, PluggyInvestment, PluggyTransaction } from "./pluggy/types.js";
import { syncAll, type SyncDeps } from "./sync.js";

const bank: PluggyAccount = {
  id: "acc-bank", itemId: "item-1", type: "BANK", subtype: "CHECKING_ACCOUNT",
  name: "Banco Bradesco", balance: 1234.56, currencyCode: "BRL",
};
const card: PluggyAccount = {
  id: "acc-card", itemId: "item-1", type: "CREDIT", subtype: "CREDIT_CARD",
  name: "Cartao", marketingName: "Platinum", balance: 500, currencyCode: "BRL",
  creditData: { brand: "VISA", creditLimit: 8000, availableCreditLimit: 7500.5, balanceDueDate: "2026-12-10T00:00:00.000Z" },
};

function tx(p: Partial<PluggyTransaction> & Pick<PluggyTransaction, "id" | "accountId">): PluggyTransaction {
  return { description: "x", amount: -10, currencyCode: "BRL", date: "2026-11-10T00:00:00.000Z", status: "POSTED", ...p };
}

function setup(data: Record<string, PluggyTransaction[]>, investments: { list: PluggyInvestment[] } = { list: [] }) {
  const repo = new Repository(openDatabase(":memory:"));
  const calls: { accountId: string; from?: string }[] = [];
  let clock = new Date("2026-12-08T12:00:00.000Z");
  const pluggy: SyncDeps["pluggy"] = {
    getItem: async () => ({ id: "item-1", status: "UPDATED", connector: { id: 1, name: "Banco" } }),
    listAccounts: async () => [bank, card],
    listTransactions: async (accountId, range = {}) => {
      calls.push({ accountId, from: range.from });
      return data[accountId] ?? [];
    },
    listInvestments: async () => investments.list,
  };
  const run = () => syncAll({ pluggy, repo, itemIds: ["item-1"], now: () => clock });
  return { repo, calls, run, data, setNow: (d: string) => (clock = new Date(d)) };
}

describe("syncAll", () => {
  it("normaliza o sinal: negativo = saida, em conta e em cartao", async () => {
    const { repo, run } = setup({
      "acc-bank": [tx({ id: "b1", accountId: "acc-bank", amount: -50.1, type: "DEBIT" }),
                   tx({ id: "b2", accountId: "acc-bank", amount: 1000, type: "CREDIT" })],
      "acc-card": [tx({ id: "c1", accountId: "acc-card", amount: 89.9, type: "DEBIT" }),
                   tx({ id: "c2", accountId: "acc-card", amount: -300, type: "CREDIT" })],
    });
    await run();
    const byId = Object.fromEntries(repo.listTransactions().map((t) => [t.id, t.amount]));
    expect(byId).toEqual({ b1: -50.1, b2: 1000, c1: -89.9, c2: 300 });
  });

  it("usa o valor em reais em compra internacional e guarda o original", async () => {
    const { repo, run } = setup({
      "acc-card": [tx({ id: "fx", accountId: "acc-card", amount: 20, currencyCode: "USD", amountInAccountCurrency: 110.37 })],
    });
    await run();
    const [t] = repo.listTransactions({ accountId: "acc-card" });
    expect(t).toMatchObject({ amount: -110.37, currency: "BRL", originalAmount: -20, originalCurrency: "USD" });
  });

  it("guarda parcelamento e fatura do cartao", async () => {
    const { repo, run } = setup({
      "acc-card": [tx({ id: "p", accountId: "acc-card", amount: 100,
        creditCardMetadata: { billId: "bill-1", installmentNumber: 2, totalInstallments: 10 } })],
    });
    await run();
    expect(repo.listTransactions()[0]).toMatchObject({ billId: "bill-1", installment: { number: 2, total: 10 } });
  });

  it("repetir a sync atualiza sem duplicar", async () => {
    const { repo, run, data } = setup({ "acc-bank": [tx({ id: "b1", accountId: "acc-bank", description: "antes" })] });
    await run();
    data["acc-bank"] = [tx({ id: "b1", accountId: "acc-bank", description: "depois" })];
    await run();
    const txs = repo.listTransactions();
    expect(txs).toHaveLength(1);
    expect(txs[0].description).toBe("depois");
  });

  it("primeira sync busca tudo; as seguintes so a janela com sobreposicao", async () => {
    const { calls, run, setNow } = setup({});
    await run();
    setNow("2026-12-09T12:00:00.000Z");
    await run();
    expect(calls.filter((c) => c.accountId === "acc-bank").map((c) => c.from)).toEqual([undefined, "2026-11-08"]);
  });

  it("remove pendente que sumiu da Pluggy, mas mantem os efetivados", async () => {
    const { repo, run, data } = setup({
      "acc-card": [tx({ id: "pend", accountId: "acc-card", status: "PENDING" }),
                   tx({ id: "post", accountId: "acc-card" })],
    });
    await run();
    // A Pluggy efetivou a compra com outro id e parou de devolver os antigos.
    data["acc-card"] = [tx({ id: "pend-efetivada", accountId: "acc-card" })];
    const r = await run();
    expect(r.removed).toBe(1);
    expect(repo.listTransactions().map((t) => t.id).sort()).toEqual(["pend-efetivada", "post"]);
  });

  it("grava contas com saldo e data da ultima sync", async () => {
    const { repo, run } = setup({});
    await run();
    expect(repo.listAccounts().filter((a) => a.source === "pluggy")).toEqual([
      expect.objectContaining({ id: "acc-bank", balance: 1234.56, lastSyncedAt: "2026-12-08T12:00:00.000Z" }),
      expect.objectContaining({
        id: "acc-card", name: "Platinum", kind: "CREDIT", institution: "Bradesco",
        creditLimit: 8000, availableLimit: 7500.5, dueDate: "2026-12-10T00:00:00.000Z", brand: "VISA",
      }),
    ]);
    expect(repo.listAccounts().find((a) => a.kind === "BENEFIT")?.institution).toBe("Alelo");
  });
});

describe("Repository.listTransactions", () => {
  it("filtra por conta e periodo (inclusivo) e ordena do mais recente", async () => {
    const { repo, run } = setup({
      "acc-bank": [
        tx({ id: "a", accountId: "acc-bank", date: "2026-10-31T23:00:00.000Z" }),
        tx({ id: "b", accountId: "acc-bank", date: "2026-11-01T00:00:00.000Z" }),
        tx({ id: "c", accountId: "acc-bank", date: "2026-11-30T15:00:00.000Z" }),
      ],
      "acc-card": [tx({ id: "d", accountId: "acc-card", date: "2026-11-15T00:00:00.000Z" })],
    });
    await run();
    const ids = repo.listTransactions({ accountId: "acc-bank", from: "2026-11-01", to: "2026-11-30" }).map((t) => t.id);
    expect(ids).toEqual(["c", "b"]);
    expect(repo.listTransactions({ limit: 1 })).toHaveLength(1);
  });
});

describe("investimentos", () => {
  const cdb = (p: Partial<PluggyInvestment> & Pick<PluggyInvestment, "id">): PluggyInvestment => ({
    itemId: "item-1", name: "CDB", type: "FIXED_INCOME", subtype: "CDB", status: "ACTIVE",
    balance: 1000, amountOriginal: 900, currencyCode: "BRL", rate: 102, rateType: "CDI", ...p,
  });

  it("lista so os ativos, do maior para o menor", async () => {
    const inv = { list: [
      cdb({ id: "a", balance: 1000.5, amountOriginal: 900 }),
      cdb({ id: "b", balance: 5000, amountOriginal: 4800.25 }),
      cdb({ id: "resgatado", status: "TOTAL_WITHDRAWAL", balance: 0 }),
    ] };
    const { repo, run } = setup({}, inv);
    const r = await run();
    expect(r.investments).toBe(3);
    expect(repo.listInvestments().map((i) => [i.id, i.balance, i.invested, i.rate, i.rateType])).toEqual([
      ["b", 5000, 4800.25, 102, "CDI"],
      ["a", 1000.5, 900, 102, "CDI"],
    ]);
    expect(repo.listInvestments({ all: true })).toHaveLength(3);
  });

  it("atualiza valores e remove investimentos que deixaram de vir", async () => {
    const inv = { list: [cdb({ id: "a" }), cdb({ id: "b" })] };
    const { repo, run } = setup({}, inv);
    await run();
    inv.list = [cdb({ id: "a", balance: 1010 })];
    await run();
    expect(repo.listInvestments().map((i) => [i.id, i.balance])).toEqual([["a", 1010]]);
  });
});
