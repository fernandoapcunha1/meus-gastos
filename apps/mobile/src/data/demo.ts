/**
 * Dados de exemplo para ver telas e graficos no Expo Go (so em desenvolvimento: o botao
 * fica atras de __DEV__ e nunca aparece no APK). Simula dois bancos "conectados" (Itau e
 * Nubank, com conta, cartao, fatura e investimentos), uma conta manual e o vale refeicao,
 * com 5 meses de historico. Todo id comeca com "demo-": `removeDemoData` apaga so isso.
 */
import { addMonths, refreshTransferPairs, todayBR, type Repository, type TransactionRow } from "@meus-gastos/core";

const PREFIX = "demo-";
const MONTHS = 5;

/** Pseudoaleatorio com semente fixa: os mesmos dados toda vez. */
function rng(seed: number) {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}

function daysIn(month: string): number {
  const [y, m] = month.split("-").map(Number);
  return new Date(y, m, 0).getDate();
}

export function seedDemoData(repo: Repository): { transactions: number } {
  const today = todayBR();
  const thisMonth = today.slice(0, 7);
  const now = new Date().toISOString();
  const rand = rng(42);
  const between = (min: number, max: number) => Math.round((min + rand() * (max - min)) * 100);

  // Bancos "conectados"
  repo.upsertItem({ id: "demo-item-itau", connector: "MeuPluggy", status: "UPDATED", last_updated_at: now, synced_at: now, institution: "Itaú" });
  repo.upsertItem({ id: "demo-item-nu", connector: "MeuPluggy", status: "UPDATED", last_updated_at: now, synced_at: now, institution: "Nubank" });
  const nextDue = (day: number) => {
    const m = Number(today.slice(8)) < day ? thisMonth : addMonths(thisMonth, 1);
    return `${m}-${String(day).padStart(2, "0")}T00:00:00.000Z`;
  };
  const account = (id: string, item: string, kind: "BANK" | "CREDIT", name: string, balance: number, extra: Partial<Parameters<Repository["upsertAccount"]>[0]> = {}) =>
    repo.upsertAccount({
      id, item_id: item, kind, subtype: kind === "BANK" ? "CHECKING_ACCOUNT" : "CREDIT_CARD", name,
      balance_cents: Math.round(balance * 100), currency: "BRL", synced_at: now, source: "pluggy",
      credit_limit_cents: null, available_limit_cents: null, due_date: null, brand: null, ...extra,
    });
  account("demo-itau-cc", "demo-item-itau", "BANK", "Conta Corrente Itau", 4230.55);
  account("demo-itau-card", "demo-item-itau", "CREDIT", "ITAU VISA PLATINUM", 2340.1, {
    credit_limit_cents: 800000, available_limit_cents: 530000, due_date: nextDue(10), brand: "VISA",
  });
  account("demo-nu-cc", "demo-item-nu", "BANK", "Nu Pagamentos S.A. - Instituicao de Pagamento", 1250.4);
  account("demo-nu-card", "demo-item-nu", "CREDIT", "Nubank Mastercard", 980.3, {
    credit_limit_cents: 500000, available_limit_cents: 390000, due_date: nextDue(7), brand: "MASTERCARD",
  });

  // Investimentos (aparecem no Inicio e somam no patrimonio)
  const inv = (id: string, item: string, name: string, type: string, subtype: string, balance: number, invested: number, rate: number, rateType: string, due: string | null, issuer: string) => ({
    id, item_id: item, name, type, subtype, status: "ACTIVE", balance_cents: Math.round(balance * 100),
    gross_cents: Math.round(balance * 100), invested_cents: Math.round(invested * 100), currency: "BRL", issuer,
    rate, rate_type: rateType, due_date: due, purchase_date: `${addMonths(thisMonth, -14)}-10T00:00:00.000Z`, synced_at: now,
  });
  repo.replaceInvestments("demo-item-itau", [
    inv("demo-inv-cdb", "demo-item-itau", "CDB Itau Pos-fixado", "FIXED_INCOME", "CDB", 15430.22, 13500, 102, "CDI", "2028-03-15T00:00:00.000Z", "Itau Unibanco"),
    inv("demo-inv-tesouro", "demo-item-itau", "Tesouro Selic 2029", "FIXED_INCOME", "TREASURY", 8712.9, 8000, 100, "SELIC", "2029-03-01T00:00:00.000Z", "Tesouro Nacional"),
    inv("demo-inv-fundo", "demo-item-itau", "Itau Acoes Dividendos FIC", "MUTUAL_FUND", "STOCK_FUND", 4205.6, 4500, 0, "", null, "Itau Asset"),
  ]);
  repo.replaceInvestments("demo-item-nu", [
    inv("demo-inv-caixinha", "demo-item-nu", "Caixinha Reserva de emergencia", "FIXED_INCOME", "RDB", 3218.45, 3000, 100, "CDI", null, "Nu Financeira"),
  ]);

  // Conta manual (dinheiro em especie)
  if (!repo.getAccount("demo-carteira")) repo.insertManualAccount("demo-carteira", "Carteira (exemplo)", 60000, now);

  let count = 0;
  const put = (row: Omit<TransactionRow, "currency" | "original_amount_cents" | "original_currency" | "created_at" | "synced_at" | "source" | "type" | "bill_id" | "bill_month" | "installment_number" | "total_installments"> & Partial<TransactionRow>) => {
    const full: TransactionRow = {
      currency: "BRL", original_amount_cents: null, original_currency: null, created_at: now, synced_at: now,
      source: "pluggy", type: row.amount_cents < 0 ? "DEBIT" : "CREDIT", bill_id: null, bill_month: null,
      installment_number: null, total_installments: null, ...row,
    };
    if (full.source === "manual") repo.insertImportedTransaction(full);
    else repo.upsertTransaction(full);
    count++;
  };

  for (let i = MONTHS - 1; i >= 0; i--) {
    const month = addMonths(thisMonth, -i);
    const closed = month < thisMonth;
    const day = (d: number) => `${month}-${String(Math.min(d, daysIn(month))).padStart(2, "0")}`;
    const at = (d: number) => `${day(d)}T12:00:00.000Z`;
    const happened = (d: number) => day(d) <= today;
    const id = (name: string) => `${PREFIX}${month}-${name}`;
    const bank = (acc: string, d: number, name: string, desc: string, cents: number, category: string | null) => {
      if (happened(d)) put({ id: id(name), account_id: acc, date: at(d), description: desc, amount_cents: cents, status: "POSTED", category });
    };
    const card = (acc: string, d: number, name: string, desc: string, cents: number, category: string, extra: Partial<TransactionRow> = {}) => {
      if (!happened(d)) return;
      put({
        id: id(name), account_id: acc, date: at(d), description: desc, amount_cents: cents, status: "POSTED", category,
        bill_id: closed ? `${PREFIX}bill-${acc}-${month}` : null, bill_month: month, ...extra,
      });
    };

    // Conta Itau: salario, contas fixas, debito, fatura, investimento
    bank("demo-itau-cc", 5, "salario", "SALARIO EMPRESA EXEMPLO LTDA", 750000, "Salary");
    bank("demo-itau-cc", 6, "aplicacao", "APLICACAO CDB ITAU", -between(800, 1500), "Fixed income");
    if (i === 2) bank("demo-itau-cc", 18, "resgate", "RESGATE CDB ITAU", 60000, "Fixed income");
    bank("demo-itau-cc", 8, "fatura-itau", "PAGAMENTO FATURA ITAU VISA", -between(1800, 2600), "Credit card payment");
    bank("demo-itau-cc", 10, "aluguel", "ALUGUEL APTO 204", -220000, "Housing");
    bank("demo-itau-cc", 12, "luz", "CONTA DE LUZ ENEL", -between(170, 260), "Electricity");
    bank("demo-itau-cc", 14, "agua", "SABESP CONTA AGUA", -between(70, 110), "Water");
    bank("demo-itau-cc", 15, "internet", "VIVO FIBRA", -11990, "Internet");
    bank("demo-itau-cc", 16, "tarifa", "TARIFA PACOTE SERVICOS", -2490, "Bank fees");
    bank("demo-itau-cc", 3, "padaria1", "DEBITO VISA ELECTRON PADARIA DO ZE", -between(15, 35), "Eating out");
    bank("demo-itau-cc", 17, "padaria2", "DEBITO VISA ELECTRON PADARIA DO ZE", -between(15, 35), "Eating out");
    bank("demo-itau-cc", 21, "hortifruti", "DEBITO VISA ELECTRON HORTIFRUTI BOA", -between(40, 90), "Groceries");
    bank("demo-itau-cc", 20, "pix-nu", "PIX ENVIADO MESMA TITULARIDADE", -80000, "Same person transfer");

    // Conta Nubank: recebe o Pix, freela, farmacia no debito, fatura
    bank("demo-nu-cc", 20, "pix-itau", "PIX RECEBIDO MESMA TITULARIDADE", 80000, "Same person transfer");
    if (i % 2 === 1) bank("demo-nu-cc", 22, "freela", "PIX RECEBIDO CLIENTE FREELA", between(500, 1200), "Transfer - PIX");
    bank("demo-nu-cc", 11, "farmacia", "Compra no debito - Drogasil", -between(25, 80), "Pharmacy");
    bank("demo-nu-cc", 7, "fatura-nu", "Pagamento de fatura", -between(700, 1100), "Credit card payment");
    bank("demo-nu-cc", 25, "caixinha", "Aplicacao RDB Caixinha", -30000, "Investments");

    // Cartao Itau: mercado, transporte, delivery, assinaturas, combustivel, compras
    for (const [n, d] of [[1, 2], [2, 9], [3, 16], [4, 23]] as const) {
      card("demo-itau-card", d, `mercado${n}`, "SUPERMERCADO PAO DE ACUCAR", -between(180, 420), "Groceries");
    }
    for (const [n, d] of [[1, 4], [2, 11], [3, 19], [4, 26]] as const) {
      card("demo-itau-card", d, `uber${n}`, "UBER *TRIP", -between(14, 48), "Taxi and ride-hailing");
    }
    card("demo-itau-card", 6, "ifood1", "IFOOD *RESTAURANTE", -between(38, 85), "Food delivery");
    card("demo-itau-card", 20, "ifood2", "IFOOD *RESTAURANTE", -between(38, 85), "Food delivery");
    card("demo-itau-card", 3, "netflix", "NETFLIX.COM", -5590, "Video streaming");
    card("demo-itau-card", 3, "spotify", "SPOTIFY", -2190, "Music streaming");
    card("demo-itau-card", 13, "posto", "POSTO SHELL", -between(150, 260), "Gas stations");
    if (i === 1) card("demo-itau-card", 18, "cinema", "CINEMARK SHOPPING", -9600, "Cinema, theater and concerts");
    if (i % 2 === 0) card("demo-itau-card", 24, "petshop", "PETZ PET SHOP", -between(90, 180), "Pet supplies and vet");

    // Cartao Nubank: restaurante, academia, roupas, curso, estorno
    card("demo-nu-card", 8, "restaurante", "OUTBACK STEAKHOUSE", -between(120, 240), "Eating out");
    card("demo-nu-card", 5, "academia", "SMARTFIT", -9990, "Wellness and fitness");
    if (i % 2 === 0) card("demo-nu-card", 14, "roupas", "RENNER", -between(120, 350), "Clothing");
    if (i === 3) card("demo-nu-card", 9, "curso", "UDEMY", -2790, "School");
    if (i === 1) {
      card("demo-nu-card", 15, "tenis", "NETSHOES", -32900, "Clothing");
      card("demo-nu-card", 19, "estorno", "ESTORNO NETSHOES", 32900, "Clothing");
    }

    // Vale refeicao (manual): recarga e almocos
    if (happened(1)) put({ id: id("vr-recarga"), account_id: "vale-refeicao", date: at(1), description: "Recarga Alelo", amount_cents: 80000, status: "POSTED", category: null, source: "manual" });
    for (const [n, d] of [[1, 6], [2, 13], [3, 20], [4, 27]] as const) {
      if (happened(d)) put({ id: id(`vr${n}`), account_id: "vale-refeicao", date: at(d), description: "Restaurante Sabor Caseiro", amount_cents: -between(28, 45), status: "POSTED", category: null, source: "manual" });
    }
    // Carteira (manual)
    if (happened(9)) put({ id: id("feira"), account_id: "demo-carteira", date: at(9), description: "Feira livre", amount_cents: -between(30, 70), status: "POSTED", category: null, source: "manual" });

    // Faturas fechadas dos cartoes
    if (closed) {
      for (const [acc, due] of [["demo-itau-card", 10], ["demo-nu-card", 7]] as const) {
        const next = addMonths(month, 1);
        repo.replaceBills(acc, [{
          id: `${PREFIX}bill-${acc}-${month}`, account_id: acc, due_date: `${next}-${String(due).padStart(2, "0")}T00:00:00.000Z`,
          closing_date: `${next}-${String(due - 7).padStart(2, "0")}T00:00:00.000Z`, total_cents: between(900, 2400),
          minimum_cents: null, synced_at: now,
        }]);
      }
    }
  }

  // Compra parcelada em 3x: uma parcela ja passou, duas caem nas proximas faturas
  for (let n = 1; n <= 3; n++) {
    const month = addMonths(thisMonth, n - 1);
    put({
      id: `${PREFIX}parcela-notebook-${n}`, account_id: "demo-itau-card", date: `${month}-02T12:00:00.000Z`,
      description: `AMAZON MARKETPLACE NOTEBOOK ${n}/3`, amount_cents: -129900, status: n === 1 ? "POSTED" : "PENDING",
      category: "Shopping", bill_month: month, installment_number: n, total_installments: 3,
    });
  }
  // Uma compra ainda pendente hoje
  put({ id: `${PREFIX}pendente-hoje`, account_id: "demo-nu-card", date: `${today}T12:00:00.000Z`, description: "IFOOD *LANCHONETE", amount_cents: -4590, status: "PENDING", category: "Food delivery", bill_month: thisMonth });

  refreshTransferPairs(repo);
  return { transactions: count };
}

/** Apaga tudo o que `seedDemoData` criou (ids "demo-"), sem tocar nos dados reais. */
export function removeDemoData(repo: Repository): void {
  const like = `${PREFIX}%`;
  for (const sql of [
    "DELETE FROM transactions WHERE id LIKE :like",
    "DELETE FROM bills WHERE account_id LIKE :like",
    "DELETE FROM investments WHERE item_id LIKE :like",
    "DELETE FROM accounts WHERE id LIKE :like",
    "DELETE FROM items WHERE id LIKE :like",
  ]) repo.db.prepare(sql).run({ like });
  refreshTransferPairs(repo);
}
