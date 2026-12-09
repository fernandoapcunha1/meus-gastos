import { describe, expect, it } from "vitest";
import { buildApp } from "./app.js";
import type { Config } from "./config.js";
import { openDatabase } from "./db/database.js";
import { Repository, todayBR } from "@meus-gastos/core";
import { addMonths, recurringExpenses, refreshTransferPairs, savingsHistory } from "@meus-gastos/core";
import type { PluggyClient } from "@meus-gastos/core";
import type { PluggyAccount, PluggyTransaction } from "@meus-gastos/core";
import { syncAll } from "@meus-gastos/core";

const config: Config = {
  host: "127.0.0.1", port: 0, apiToken: "t".repeat(40), dbPath: ":memory:", syncIntervalHours: 0, backup: { dir: "backups", keep: 30 },
  pluggy: { clientId: "id", clientSecret: "s", itemIds: ["item-1", "item-2"] },
};
const auth = { authorization: `Bearer ${config.apiToken}` };

const today = todayBR();
const thisMonth = today.slice(0, 7);
const day = (month: string, d = 5) => `${month}-${String(d).padStart(2, "0")}T15:00:00.000Z`;

const accounts: Record<string, PluggyAccount[]> = {
  "item-1": [{ id: "brad", itemId: "item-1", type: "BANK", name: "Banco Bradesco", balance: 0, currencyCode: "BRL" }],
  "item-2": [{ id: "nu", itemId: "item-2", type: "BANK", name: "Nu Pagamentos S.A.", balance: 0, currencyCode: "BRL" }],
};

function tx(id: string, accountId: string, amount: number, description: string, category: string | null, date = day(thisMonth)): PluggyTransaction {
  return { id, accountId, amount, description, category, date, currencyCode: "BRL", status: "POSTED" };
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
  return { repo, app: buildApp(config, { pluggy, repo }) };
}

describe("grupos e correcoes", () => {
  it("mapeia a categoria da Pluggy para o grupo do app", async () => {
    const { repo } = await setup([tx("a", "brad", -30, "UBER *TRIP 123", "Taxi and ride-hailing")]);
    expect(repo.getTransaction("a")).toMatchObject({ group: "transporte", groupSource: "auto" });
  });

  it("corrige so uma transacao", async () => {
    const { app, repo } = await setup([
      tx("a", "brad", -30, "PADARIA X 1", "Groceries"),
      tx("b", "brad", -20, "PADARIA X 2", "Groceries"),
    ]);
    const res = await app.inject({ method: "PATCH", url: "/api/transactions/a", headers: auth, payload: { group: "alimentacao" } });
    expect(res.json()).toMatchObject({ group: "alimentacao", groupSource: "user" });
    expect(repo.getTransaction("b")?.group).toBe("mercado");
  });

  it("aplica as parecidas com regra, inclusive as que chegarem depois", async () => {
    const { app, repo } = await setup([
      tx("a", "brad", -30, "PADARIA X 1", "Groceries"),
      tx("b", "brad", -20, "Padaria X 2", "Groceries"),
    ]);
    const similar = await app.inject({ url: "/api/transactions/a/similar", headers: auth });
    expect(similar.json()).toEqual({ count: 2 });
    await app.inject({
      method: "PATCH", url: "/api/transactions/a", headers: auth,
      payload: { group: "alimentacao", applyToSimilar: true },
    });
    expect(repo.getTransaction("a")).toMatchObject({ group: "alimentacao", groupSource: "rule" });
    expect(repo.getTransaction("b")).toMatchObject({ group: "alimentacao", groupSource: "rule" });
    // Nova transacao com a mesma descricao ja chega no grupo da regra.
    repo.upsertTransaction({
      id: "c", account_id: "brad", date: day(thisMonth), description: "PADARIA X 99", amount_cents: -500,
      currency: "BRL", original_amount_cents: null, original_currency: null, status: "POSTED", type: null,
      category: "Groceries", bill_id: null, bill_month: null, installment_number: null, total_installments: null,
      created_at: today, synced_at: today, source: "pluggy",
    });
    expect(repo.getTransaction("c")?.group).toBe("alimentacao");
  });

  it("marca e desmarca como interno; null volta ao automatico", async () => {
    const { app, repo } = await setup([tx("a", "brad", -500, "PIX ENVIADO MAE", "Transfer - PIX")]);
    const patch = (internal: boolean | null) =>
      app.inject({ method: "PATCH", url: "/api/transactions/a", headers: auth, payload: { internal } });
    expect((await patch(true)).json().internal).toBe(true);
    expect(repo.monthSummary(thisMonth).expenses).toBe(0);
    expect((await patch(null)).json().internal).toBe(false);
    expect(repo.monthSummary(thisMonth).expenses).toBe(500);
  });

  it("recusa grupo invalido e transacao inexistente", async () => {
    const { app } = await setup([tx("a", "brad", -1, "X", null)]);
    expect((await app.inject({ method: "PATCH", url: "/api/transactions/a", headers: auth, payload: { group: "nao-existe" } })).statusCode).toBe(400);
    expect((await app.inject({ method: "PATCH", url: "/api/transactions/zz", headers: auth, payload: { group: "lazer" } })).statusCode).toBe(404);
  });

  it("a sync nao apaga as correcoes do usuario", async () => {
    const txs = [tx("a", "brad", -30, "LOJA", "Shopping")];
    const { app, repo } = await setup(txs);
    await app.inject({ method: "PATCH", url: "/api/transactions/a", headers: auth, payload: { group: "pet", internal: true } });
    await app.inject({ method: "POST", url: "/api/sync", headers: auth });
    expect(repo.getTransaction("a")).toMatchObject({ group: "pet", internal: true });
  });
});

describe("transferencias entre contas proprias", () => {
  it("detecta saida numa conta e entrada igual na outra e marca as duas como internas", async () => {
    const { repo } = await setup([
      tx("out", "brad", -1000, "TRANSFERENCIA PIX DES: FULANO", "Transfer - PIX", day(thisMonth, 3)),
      tx("in", "nu", 1000, "Transferencia recebida", "Transfers", day(thisMonth, 4)),
      tx("outro", "brad", -1000, "PIX para terceiro", "Transfer - PIX", day(thisMonth, 20)),
      tx("salario", "brad", 5000, "SALARIO", "Salary", day(thisMonth, 5)),
    ]);
    expect(repo.getTransaction("out")?.internal).toBe(true);
    expect(repo.getTransaction("in")?.internal).toBe(true);
    expect(repo.getTransaction("outro")?.internal).toBe(false);
    const s = repo.monthSummary(thisMonth);
    expect(s.income).toBe(5000);
    expect(s.expenses).toBe(1000);
  });

  it("respeita quando o usuario diz que nao e interno", async () => {
    const txs = [
      tx("out", "brad", -1000, "PIX", "Transfer - PIX", day(thisMonth, 3)),
      tx("in", "nu", 1000, "PIX", "Transfers", day(thisMonth, 3)),
    ];
    const { app, repo } = await setup(txs);
    await app.inject({ method: "PATCH", url: "/api/transactions/out", headers: auth, payload: { internal: false } });
    await app.inject({ method: "POST", url: "/api/sync", headers: auth });
    expect(repo.getTransaction("out")?.internal).toBe(false);
  });
});

describe("pagamento de fatura pela conta", () => {
  it("nao conta em dobro quando vem como transferencia", async () => {
    const { repo } = await setup([
      // Valor igual ao da fatura, perto do vencimento, vindo como PIX.
      tx("pix-fatura", "brad", -300, "PIX ENVIADO", "Transfer - PIX", day(thisMonth, 10)),
      // Pagamento parcial com "FATURA" na descricao, sem fatura correspondente.
      tx("parcial", "brad", -150, "PAGTO FATURA", "Transfers", day(thisMonth, 12)),
      // Conta de telefone: "FATURA" na descricao, mas nao e transferencia nem bate com fatura.
      tx("claro", "brad", -80, "FATURA CLARO", "Telecommunications", day(thisMonth, 12)),
      // PIX qualquer, valor diferente da fatura.
      tx("pix-amigo", "brad", -45, "PIX ENVIADO", "Transfer - PIX", day(thisMonth, 10)),
    ]);
    repo.db
      .prepare("INSERT INTO bills (id, account_id, due_date, total_cents, synced_at) VALUES ('b1', 'nu', :due, 30000, :now)")
      .run({ due: day(thisMonth, 9), now: new Date().toISOString() });
    expect(refreshTransferPairs(repo)).toEqual({ pairs: 0, billPayments: 2 });

    expect(repo.getTransaction("pix-fatura")?.internal).toBe(true);
    expect(repo.getTransaction("parcial")?.internal).toBe(true);
    expect(repo.getTransaction("claro")?.internal).toBe(false);
    expect(repo.getTransaction("pix-amigo")?.internal).toBe(false);
    expect(repo.monthSummary(thisMonth).expenses).toBe(80 + 45);
  });
});

describe("meta de economia", () => {
  it("comeca em 3000, e editavel e mostra o historico com meses batidos", async () => {
    const prev = addMonths(thisMonth, -2);
    const last = addMonths(thisMonth, -1);
    const { app, repo } = await setup([
      tx("s1", "brad", 6000, "SALARIO", "Salary", day(prev)),
      tx("a1", "brad", -4000, "APLICACAO CDB", "Investments", day(prev)),
      tx("g1", "brad", -2000, "MERCADO", "Groceries", day(prev)),
      // Salario cai no fim do mes e e aplicado so no mes seguinte: guardado conta na aplicacao.
      tx("s2", "brad", 6000, "SALARIO", "Salary", day(last)),
      tx("g2", "brad", -1500, "MERCADO", "Groceries", day(last)),
      tx("a2", "brad", -2500, "APLICACAO CDB", "Investments", day(thisMonth)),
      tx("p2", "brad", -300, "VGBL PREVIDENCIA", "Pension", day(thisMonth)),
      tx("r2", "brad", 800, "RESGATE CDB", "Investments", day(thisMonth)),
    ]);
    expect((await app.inject({ url: "/api/goal", headers: auth })).json()).toEqual({ monthly: 3000 });
    expect(savingsHistory(repo, 12, today).map((m) => [m.month, m.saved, m.hit, m.current])).toEqual([
      [prev, 4000, true, false],
      [last, 0, false, false],
      [thisMonth, 2000, false, true],
    ]);
    const put = await app.inject({ method: "PUT", url: "/api/goal", headers: auth, payload: { monthly: 1500.5 } });
    expect(put.json()).toEqual({ monthly: 1500.5 });
    expect(repo.monthSummary(thisMonth)).toMatchObject({ saved: 2000, goal: 1500.5 });
    expect((await app.inject({ method: "PUT", url: "/api/goal", headers: auth, payload: { monthly: -1 } })).statusCode).toBe(400);
  });
});

describe("historico com dados incompletos", () => {
  it("comeca no primeiro mes em que todas as contas tem dados", async () => {
    const m3 = addMonths(thisMonth, -3);
    const m1 = addMonths(thisMonth, -1);
    const { repo } = await setup([
      // Nubank desde 3 meses atras; Bradesco (onde cai o salario) so desde o mes passado.
      tx("n1", "nu", -100, "MERCADO", "Groceries", day(m3)),
      tx("b1", "brad", 6000, "SALARIO", "Salary", day(m1)),
    ]);
    expect(savingsHistory(repo, 12, today).map((m) => m.month)).toEqual([m1, thisMonth]);
  });
});

describe("gastos recorrentes", () => {
  it("encontra o que se repete com valor parecido em 3+ meses", async () => {
    const months = [0, 1, 2, 3].map((n) => addMonths(thisMonth, -n));
    const { repo } = await setup([
      ...months.map((m, i) => tx(`net${i}`, "brad", -55.9, `NETFLIX ${i}`, "Video streaming", day(m))),
      ...months.slice(0, 3).map((m, i) => tx(`luz${i}`, "brad", -(180 + i * 20), "CONTA DE LUZ", "Electricity", day(m))),
      // Valor muito diferente a cada mes: nao e recorrente.
      ...months.map((m, i) => tx(`loja${i}`, "brad", -(10 + i * 300), "LOJA", "Shopping", day(m))),
      // So 2 meses.
      ...months.slice(0, 2).map((m, i) => tx(`gym${i}`, "brad", -99, "ACADEMIA", "Wellness and fitness", day(m))),
    ]);
    const r = recurringExpenses(repo, today);
    expect(r.map((x) => [x.key, x.months, x.group])).toEqual([
      ["CONTA DE LUZ", 3, "moradia"],
      ["NETFLIX", 4, "assinaturas"],
    ]);
    expect(r[1].average).toBe(55.9);
  });

  it("descricoes com '|' geram chaves distintas", async () => {
    const months = [0, 1, 2].map((n) => addMonths(thisMonth, -n));
    const { repo } = await setup([
      ...months.map((m, i) => tx(`a${i}`, "brad", -50, "PAGTO | AGUA", "Water", day(m))),
      ...months.map((m, i) => tx(`b${i}`, "brad", -90, "PAGTO | NET", "Internet", day(m))),
    ]);
    const keys = recurringExpenses(repo, today).map((x) => x.key);
    expect(keys).toHaveLength(2);
    expect(new Set(keys).size).toBe(2);
  });
});
