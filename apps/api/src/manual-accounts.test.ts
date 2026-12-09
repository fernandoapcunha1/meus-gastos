import { describe, expect, it } from "vitest";
import { guessGroup } from "@meus-gastos/shared";
import { MeusGastos, Repository, savingsHistory, todayBR } from "@meus-gastos/core";
import { openDatabase } from "./db/database.js";

let n = 0;
function setup() {
  const repo = new Repository(openDatabase(":memory:"));
  const svc = new MeusGastos({ repo, newId: () => `id${++n}` });
  return { repo, svc };
}

const today = todayBR();
const month = today.slice(0, 7);

describe("palavras-chave", () => {
  it("classifica descricoes comuns", () => {
    expect(guessGroup("Almoço no restaurante")).toBe("alimentacao");
    expect(guessGroup("iFood")).toBe("alimentacao");
    expect(guessGroup("Supermercado Dia")).toBe("mercado");
    expect(guessGroup("Mercado Livre - fone")).toBe("compras");
    expect(guessGroup("Uber pra casa")).toBe("transporte");
    expect(guessGroup("Drogaria São Paulo")).toBe("saude");
    expect(guessGroup("Aluguel dezembro")).toBe("moradia");
    expect(guessGroup("Netflix")).toBe("assinaturas");
    expect(guessGroup("Salário")).toBe("renda");
    expect(guessGroup("Guardei na poupança")).toBe("investimentos");
    expect(guessGroup("Presente da Ana")).toBe("compras");
    expect(guessGroup("xyz")).toBeUndefined();
  });
});

describe("contas manuais", () => {
  it("cria conta com saldo inicial que nao conta como entrada", () => {
    const { svc } = setup();
    const acc = svc.createAccount({ name: "Carteira", openingBalance: 150 });
    expect(acc).toMatchObject({ name: "Carteira", kind: "BANK", source: "manual", balance: 150 });
    expect(svc.summary(month)).toMatchObject({ income: 0, bankBalance: 150 });
  });

  it("saldo = inicial + lancamentos; entradas e gastos entram no resumo", () => {
    const { svc } = setup();
    const acc = svc.createAccount({ name: "Conta Itau", openingBalance: 1000 });
    svc.createManual({ accountId: acc.id, kind: "credit", amount: 3000, date: today, description: "Salario" });
    svc.createManual({ accountId: acc.id, kind: "expense", amount: 80, date: today, description: "iFood" });
    expect(svc.accounts().find((a) => a.id === acc.id)?.balance).toBe(3920);
    const s = svc.summary(month);
    expect(s).toMatchObject({ income: 3000, expenses: 80, bankBalance: 3920 });
    expect(s.byGroup).toEqual([{ group: "alimentacao", total: 80 }]);
  });

  it("ajustar saldo nao cria lancamento", () => {
    const { svc } = setup();
    const acc = svc.createAccount({ name: "Carteira" });
    svc.createManual({ accountId: acc.id, kind: "expense", amount: 30, date: today, description: "Padaria" });
    expect(svc.setAccountBalance(acc.id, 200).balance).toBe(200);
    expect(svc.transactions({ accountId: acc.id })).toHaveLength(1);
    expect(svc.summary(month).income).toBe(0);
  });

  it("apaga a conta com os lancamentos, mas nunca conta da Pluggy", () => {
    const { svc, repo } = setup();
    const acc = svc.createAccount({ name: "Carteira" });
    svc.createManual({ accountId: acc.id, kind: "expense", amount: 30, date: today, description: "Padaria" });
    svc.deleteAccount(acc.id);
    expect(svc.accounts().some((a) => a.id === acc.id)).toBe(false);
    expect(svc.transactions({ source: "manual" })).toHaveLength(0);

    repo.upsertItem({ id: "it", connector: "x", status: "UPDATED", last_updated_at: null, synced_at: today, institution: null });
    repo.upsertAccount({
      id: "px", item_id: "it", kind: "BANK", subtype: null, name: "Banco", balance_cents: 0, currency: "BRL",
      synced_at: today, source: "pluggy", credit_limit_cents: null, available_limit_cents: null, due_date: null, brand: null,
    });
    expect(() => svc.deleteAccount("px")).toThrow();
  });

  it("os vales tambem podem ser apagados", () => {
    const { svc } = setup();
    svc.deleteAccount("vale-refeicao");
    expect(svc.accounts().map((a) => a.id)).toEqual(["vale-alimentacao"]);
  });
});

describe("classificacao dos lancamentos manuais", () => {
  it("sugere pela palavra-chave e entrada sem palavra-chave vira renda", () => {
    const { svc } = setup();
    const acc = svc.createAccount({ name: "Carteira" });
    expect(svc.suggestGroup("Uber")).toBe("transporte");
    expect(svc.suggestGroup("Pagamento do cliente", "credit")).toBe("renda");
    expect(svc.suggestGroup("Coisa qualquer")).toBe("outros");
    const t = svc.createManual({ accountId: acc.id, kind: "credit", amount: 50, date: today, description: "Pagamento do cliente" });
    expect(t.group).toBe("renda");
  });

  it("grupo diferente do sugerido vira regra para os proximos", () => {
    const { svc } = setup();
    const acc = svc.createAccount({ name: "Carteira" });
    const first = svc.createManual({
      accountId: acc.id, kind: "expense", amount: 20, date: today, description: "Dona Maria", group: "mercado",
    });
    expect(first).toMatchObject({ group: "mercado", groupSource: "rule" });
    expect(svc.suggestGroup("dona maria")).toBe("mercado");
    const next = svc.createManual({ accountId: acc.id, kind: "expense", amount: 25, date: today, description: "Dona Maria" });
    expect(next.group).toBe("mercado");
  });

  it("aceitar a sugestao nao cria regra", () => {
    const { svc, repo } = setup();
    const acc = svc.createAccount({ name: "Carteira" });
    svc.createManual({ accountId: acc.id, kind: "expense", amount: 20, date: today, description: "Uber", group: "transporte" });
    expect(repo.rules().size).toBe(0);
  });

  it("lancamento recusado nao grava regra", () => {
    const { svc, repo } = setup();
    expect(() =>
      svc.createManual({ accountId: "nao-existe", kind: "expense", amount: 20, date: today, description: "Dona Maria", group: "mercado" }),
    ).toThrow();
    expect(repo.rules().size).toBe(0);
  });

  it("autocompletar traz as descricoes mais usadas primeiro", () => {
    const { svc } = setup();
    const acc = svc.createAccount({ name: "Carteira" });
    for (const d of ["Padaria", "Uber", "Padaria"]) {
      svc.createManual({ accountId: acc.id, kind: "expense", amount: 10, date: today, description: d });
    }
    expect(svc.manualDescriptions()).toEqual(["Padaria", "Uber"]);
  });
});

describe("meta sem Pluggy", () => {
  it("lancamento em Investimentos conta como guardado, nao como gasto", () => {
    const { svc, repo } = setup();
    const acc = svc.createAccount({ name: "Conta", openingBalance: 5000 });
    svc.createManual({ accountId: acc.id, kind: "expense", amount: 500, date: today, description: "Guardei na poupanca" });
    svc.createManual({ accountId: acc.id, kind: "expense", amount: 100, date: today, description: "Aporte", group: "investimentos" });
    svc.createManual({ accountId: acc.id, kind: "credit", amount: 50, date: today, description: "Tirei da poupanca", group: "investimentos" });
    const s = svc.summary(month);
    expect(s).toMatchObject({ expenses: 0, income: 0, applied: 600, redeemed: 50, saved: 550 });
    const history = savingsHistory(repo, 3);
    expect(history.at(-1)).toMatchObject({ month, saved: 550, current: true });
  });
});
