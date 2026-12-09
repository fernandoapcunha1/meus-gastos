import {
  isInternal,
  type Account, type CardSummary, type AccountKind, type Investment, type MonthSummary, type Source,
  type Transaction, type TransactionStatus,
} from "@meus-gastos/shared";
import type { Db } from "./database.js";

export type ItemRow = {
  id: string;
  connector: string;
  status: string;
  last_updated_at: string | null;
  synced_at: string;
  institution: string | null;
};

export type AccountRow = {
  id: string;
  item_id: string | null;
  kind: AccountKind;
  subtype: string | null;
  name: string;
  balance_cents: number;
  currency: string;
  synced_at: string;
  source: Source;
  credit_limit_cents: number | null;
  available_limit_cents: number | null;
  due_date: string | null;
  brand: string | null;
};

export type TransactionRow = {
  id: string;
  account_id: string;
  date: string;
  description: string;
  amount_cents: number;
  currency: string;
  original_amount_cents: number | null;
  original_currency: string | null;
  status: TransactionStatus;
  type: "DEBIT" | "CREDIT" | null;
  category: string | null;
  bill_id: string | null;
  bill_month: string | null;
  installment_number: number | null;
  total_installments: number | null;
  created_at: string;
  synced_at: string;
  source: Source;
};

export type InvestmentRow = {
  id: string;
  item_id: string;
  name: string;
  type: string;
  subtype: string | null;
  status: string | null;
  balance_cents: number;
  gross_cents: number | null;
  invested_cents: number | null;
  currency: string;
  issuer: string | null;
  rate: number | null;
  rate_type: string | null;
  due_date: string | null;
  purchase_date: string | null;
  synced_at: string;
};

export type BillRow = {
  id: string;
  account_id: string;
  due_date: string;
  closing_date: string | null;
  total_cents: number;
  minimum_cents: number | null;
  synced_at: string;
};

export type TransactionFilter = {
  accountId?: string;
  /** Datas yyyy-mm-dd, inclusivas. */
  from?: string;
  to?: string;
  limit?: number;
  /**
   * Inclui lancamentos com data futura (parcelas que o banco ja lancou para as proximas faturas).
   * Padrao: nao, a lista mostra so o que ja aconteceu.
   */
  includeFuture?: boolean;
};

/** yyyy-mm-dd de hoje no fuso de Brasilia (a API roda no Brasil, mas nao depende do fuso da maquina). */
export function todayBR(now = new Date()): string {
  return new Date(now.getTime() - 3 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

/** Monta "INSERT ... ON CONFLICT(id) DO UPDATE": regravar a mesma linha atualiza, nunca duplica. */
function upsertSql(table: string, columns: string[]): string {
  const updates = columns.filter((c) => c !== "id").map((c) => `${c} = excluded.${c}`);
  return `INSERT INTO ${table} (${columns.join(", ")})
    VALUES (${columns.map((c) => `:${c}`).join(", ")})
    ON CONFLICT(id) DO UPDATE SET ${updates.join(", ")}`;
}

const ITEM_COLUMNS = ["id", "connector", "status", "last_updated_at", "synced_at", "institution"];
const ACCOUNT_COLUMNS = [
  "id", "item_id", "kind", "subtype", "name", "balance_cents", "currency", "synced_at", "source",
  "credit_limit_cents", "available_limit_cents", "due_date", "brand",
];
const INVESTMENT_COLUMNS = [
  "id", "item_id", "name", "type", "subtype", "status", "balance_cents", "gross_cents",
  "invested_cents", "currency", "issuer", "rate", "rate_type", "due_date", "purchase_date", "synced_at",
];
const TRANSACTION_COLUMNS = [
  "id", "account_id", "date", "description", "amount_cents", "currency",
  "original_amount_cents", "original_currency", "status", "type", "category",
  "bill_id", "installment_number", "total_installments", "created_at", "synced_at", "source",
  "bill_month",
];
const BILL_COLUMNS = [
  "id", "account_id", "due_date", "closing_date", "total_cents", "minimum_cents", "synced_at",
];

export class Repository {
  private readonly stmts;

  constructor(readonly db: Db) {
    this.stmts = {
      upsertItem: db.prepare(upsertSql("items", ITEM_COLUMNS)),
      upsertAccount: db.prepare(upsertSql("accounts", ACCOUNT_COLUMNS)),
      upsertTransaction: db.prepare(upsertSql("transactions", TRANSACTION_COLUMNS)),
      upsertInvestment: db.prepare(upsertSql("investments", INVESTMENT_COLUMNS)),
      investmentIds: db.prepare("SELECT id FROM investments WHERE item_id = :itemId"),
      deleteInvestment: db.prepare("DELETE FROM investments WHERE id = :id"),
      getLastSync: db.prepare("SELECT last_synced_at FROM sync_state WHERE account_id = :id"),
      setLastSync: db.prepare(`INSERT INTO sync_state (account_id, last_synced_at)
        VALUES (:id, :at) ON CONFLICT(account_id) DO UPDATE SET last_synced_at = excluded.last_synced_at`),
      pendingIds: db.prepare(`SELECT id FROM transactions
        WHERE account_id = :accountId AND status = 'PENDING' AND date >= :from`),
      deleteTransaction: db.prepare("DELETE FROM transactions WHERE id = :id"),
      getAccount: db.prepare("SELECT * FROM accounts WHERE id = :id"),
      getTransaction: db.prepare("SELECT * FROM transactions WHERE id = :id"),
      insertTransaction: db.prepare(`INSERT INTO transactions (${TRANSACTION_COLUMNS.join(", ")})
        VALUES (${TRANSACTION_COLUMNS.map((c) => `:${c}`).join(", ")})`),
      deleteManual: db.prepare("DELETE FROM transactions WHERE id = :id AND source = 'manual'"),
      upsertBill: db.prepare(upsertSql("bills", BILL_COLUMNS)),
      billIds: db.prepare("SELECT id FROM bills WHERE account_id = :accountId"),
      deleteBill: db.prepare("DELETE FROM bills WHERE id = :id"),
    };
  }

  upsertItem(row: ItemRow): void {
    this.stmts.upsertItem.run(row);
  }

  upsertAccount(row: AccountRow): void {
    this.stmts.upsertAccount.run(row);
  }

  upsertTransaction(row: TransactionRow): void {
    this.stmts.upsertTransaction.run(row);
  }

  /**
   * Substitui os investimentos de um item pelo retrato atual da Pluggy:
   * grava/atualiza os recebidos e apaga os que deixaram de vir.
   */
  replaceInvestments(itemId: string, rows: InvestmentRow[]): void {
    const keep = new Set(rows.map((r) => r.id));
    for (const row of rows) this.stmts.upsertInvestment.run(row);
    for (const { id } of this.stmts.investmentIds.all({ itemId }) as { id: string }[]) {
      if (!keep.has(id)) this.stmts.deleteInvestment.run({ id });
    }
  }

  /** Substitui as faturas fechadas de um cartao pelo retrato atual da Pluggy. */
  replaceBills(accountId: string, rows: BillRow[]): void {
    const keep = new Set(rows.map((r) => r.id));
    for (const row of rows) this.stmts.upsertBill.run(row);
    for (const { id } of this.stmts.billIds.all({ accountId }) as { id: string }[]) {
      if (!keep.has(id)) this.stmts.deleteBill.run({ id });
    }
  }

  /**
   * Resumo de cada cartao:
   * - fatura aberta = lancamentos ate hoje que ainda nao entraram numa fatura fechada (sem bill_id);
   * - proximas = lancamentos com data futura (parcelas ja lancadas), agrupados pelo mes da fatura;
   * - ultima fechada = fatura mais recente informada pelo banco.
   * O "saldo" que a Pluggy da para o cartao e o limite usado total, que inclui parcelas futuras.
   */
  cardSummaries(today = todayBR()): CardSummary[] {
    const cards = this.db.prepare("SELECT id FROM accounts WHERE kind = 'CREDIT' ORDER BY name").all() as { id: string }[];
    const txs = this.db.prepare(`SELECT amount_cents, category, description, bill_id, bill_month,
        substr(date, 1, 10) AS day
      FROM transactions WHERE account_id = :id`);
    const last = this.db.prepare(`SELECT * FROM bills WHERE account_id = :id ORDER BY due_date DESC LIMIT 1`);

    return cards.map(({ id }) => {
      // Pagamento da fatura anterior entra no cartao como credito: e interno, nao abate a fatura aberta.
      const rows = (txs.all({ id }) as {
        amount_cents: number; category: string | null; description: string;
        bill_id: string | null; bill_month: string | null; day: string;
      }[]).filter((r) => !isInternal(r.category, r.description));

      const open = rows.filter((r) => r.bill_id === null && r.day <= today);
      const future = new Map<string, { cents: number; n: number }>();
      for (const r of rows.filter((r) => r.day > today)) {
        const month = r.bill_month ?? r.day.slice(0, 7);
        const cur = future.get(month) ?? { cents: 0, n: 0 };
        future.set(month, { cents: cur.cents + r.amount_cents, n: cur.n + 1 });
      }
      const openMonths = open.map((r) => r.bill_month).filter((m): m is string => !!m).sort();
      const l = last.get({ id }) as BillRow | undefined;

      return {
        accountId: id,
        // Lancamentos de cartao sao negativos (gasto); a fatura e o valor a pagar, positivo.
        openBill: -open.reduce((s, r) => s + r.amount_cents, 0) / 100,
        openBillMonth: openMonths.at(-1),
        lastBill: l
          ? { total: l.total_cents / 100, dueDate: l.due_date, closingDate: l.closing_date ?? undefined }
          : undefined,
        upcoming: [...future.entries()]
          .sort(([a], [b]) => a.localeCompare(b))
          .map(([month, v]) => ({ month, total: -v.cents / 100, count: v.n })),
      };
    });
  }

  /** Por padrao so os ativos (saldo > 0); `all` inclui os resgatados. */
  listInvestments({ all = false } = {}): Investment[] {
    const rows = this.db
      .prepare(`SELECT v.*, i.institution FROM investments v LEFT JOIN items i ON i.id = v.item_id
        ${all ? "" : "WHERE v.balance_cents > 0"}
        ORDER BY v.balance_cents DESC, v.name`)
      .all() as (InvestmentRow & { institution: string | null })[];
    return rows.map((r) => ({
      id: r.id,
      itemId: r.item_id,
      institution: r.institution ?? undefined,
      name: r.name,
      type: r.type,
      subtype: r.subtype ?? undefined,
      status: r.status ?? undefined,
      balance: r.balance_cents / 100,
      invested: r.invested_cents != null ? r.invested_cents / 100 : undefined,
      currency: r.currency,
      issuer: r.issuer ?? undefined,
      rate: r.rate ?? undefined,
      rateType: r.rate_type ?? undefined,
      dueDate: r.due_date ?? undefined,
    }));
  }

  /**
   * Resumo do mes (yyyy-mm):
   * - gastos = saidas de contas, cartoes e vales; estornos no cartao abatem os gastos;
   * - entradas = so dinheiro entrando nas contas (credito de vale nao conta);
   * - movimentacoes internas (isInternal: aplicacao/resgate, fatura, entre contas) ficam fora dos dois.
   */
  monthSummary(month: string): MonthSummary {
    const rows = this.db
      .prepare(`SELECT t.amount_cents, t.category, t.description, a.kind FROM transactions t
        JOIN accounts a ON a.id = t.account_id
        WHERE substr(t.date, 1, 7) = :month`)
      .all({ month }) as {
        amount_cents: number; category: string | null; description: string; kind: AccountKind;
      }[];

    let incomeCents = 0;
    const byCategory = new Map<string, number>();
    for (const r of rows) {
      if (isInternal(r.category, r.description)) continue;
      if (r.amount_cents > 0 && r.kind === "BANK") {
        incomeCents += r.amount_cents;
        continue;
      }
      if (r.amount_cents > 0 && r.kind === "BENEFIT") continue;
      // Saida (negativa) soma ao gasto; estorno no cartao (positivo) abate.
      const key = r.category ?? (r.kind === "BENEFIT" ? "Vales" : "Outros");
      byCategory.set(key, (byCategory.get(key) ?? 0) - r.amount_cents);
    }

    const categories = [...byCategory.entries()]
      .filter(([, cents]) => cents > 0)
      .sort((a, b) => b[1] - a[1])
      .map(([category, cents]) => ({ category, total: cents / 100 }));
    const totals = this.db
      .prepare(`SELECT
          (SELECT COALESCE(SUM(balance_cents), 0) FROM investments WHERE balance_cents > 0) AS invested,
          (SELECT COALESCE(SUM(balance_cents), 0) FROM accounts WHERE kind = 'BANK') AS bank`)
      .get() as { invested: number; bank: number };

    return {
      month,
      income: incomeCents / 100,
      expenses: categories.reduce((s, c) => s + Math.round(c.total * 100), 0) / 100,
      byCategory: categories,
      invested: totals.invested / 100,
      bankBalance: totals.bank / 100,
    };
  }

  getLastSync(accountId: string): string | undefined {
    const row = this.stmts.getLastSync.get({ id: accountId }) as
      | { last_synced_at: string }
      | undefined;
    return row?.last_synced_at;
  }

  setLastSync(accountId: string, at: string): void {
    this.stmts.setLastSync.run({ id: accountId, at });
  }

  /** Ids das transacoes pendentes da conta com data >= from (ISO; "" = todas). */
  pendingTransactionIds(accountId: string, from: string): string[] {
    const rows = this.stmts.pendingIds.all({ accountId, from }) as { id: string }[];
    return rows.map((r) => r.id);
  }

  deleteTransaction(id: string): void {
    this.stmts.deleteTransaction.run({ id });
  }

  getAccount(id: string): AccountRow | undefined {
    return this.stmts.getAccount.get({ id }) as AccountRow | undefined;
  }

  getTransaction(id: string): Transaction | undefined {
    const row = this.stmts.getTransaction.get({ id }) as TransactionRow | undefined;
    return row && toTransaction(row);
  }

  /** Grava um lancamento manual novo (vale). */
  insertManualTransaction(row: TransactionRow): Transaction {
    this.stmts.insertTransaction.run({ ...row, source: "manual" });
    return this.getTransaction(row.id)!;
  }

  /** Apaga so lancamentos manuais; transacoes da Pluggy nunca sao apagadas por aqui. */
  deleteManualTransaction(id: string): boolean {
    return Number(this.stmts.deleteManual.run({ id }).changes) > 0;
  }

  listAccounts(): Account[] {
    // Vales (BENEFIT) nao tem saldo informado: o saldo e a soma dos lancamentos.
    const rows = this.db
      .prepare(`SELECT a.*, s.last_synced_at,
          COALESCE(i.institution, CASE WHEN a.kind = 'BENEFIT' THEN 'Alelo' END) AS institution,
          CASE WHEN a.kind = 'BENEFIT'
            THEN (SELECT COALESCE(SUM(t.amount_cents), 0) FROM transactions t WHERE t.account_id = a.id)
            ELSE a.balance_cents END AS computed_balance_cents
        FROM accounts a
        LEFT JOIN sync_state s ON s.account_id = a.id
        LEFT JOIN items i ON i.id = a.item_id
        ORDER BY CASE a.kind WHEN 'BANK' THEN 1 WHEN 'CREDIT' THEN 2 ELSE 3 END, a.name`)
      .all() as (AccountRow & {
        last_synced_at: string | null; computed_balance_cents: number; institution: string | null;
      })[];
    return rows.map((r) => ({
      id: r.id,
      itemId: r.item_id ?? "",
      institution: r.institution ?? undefined,
      kind: r.kind,
      subtype: r.subtype ?? undefined,
      name: r.name,
      balance: r.computed_balance_cents / 100,
      currency: r.currency,
      source: r.source,
      creditLimit: r.credit_limit_cents != null ? r.credit_limit_cents / 100 : undefined,
      availableLimit: r.available_limit_cents != null ? r.available_limit_cents / 100 : undefined,
      dueDate: r.due_date ?? undefined,
      brand: r.brand ?? undefined,
      lastSyncedAt: r.last_synced_at ?? undefined,
    }));
  }

  listTransactions(filter: TransactionFilter = {}): Transaction[] {
    const where: string[] = [];
    const params: Record<string, string | number> = {};
    if (filter.accountId) {
      where.push("account_id = :accountId");
      params.accountId = filter.accountId;
    }
    // `date` e ISO completo; comparar pelo prefixo yyyy-mm-dd deixa o filtro inclusivo.
    if (filter.from) {
      where.push("substr(date, 1, 10) >= :from");
      params.from = filter.from;
    }
    if (filter.to) {
      where.push("substr(date, 1, 10) <= :to");
      params.to = filter.to;
    }
    if (!filter.includeFuture) {
      where.push("substr(date, 1, 10) <= :today");
      params.today = todayBR();
    }
    params.limit = filter.limit ?? 500;

    const rows = this.db
      .prepare(`SELECT * FROM transactions
        ${where.length ? `WHERE ${where.join(" AND ")}` : ""}
        ORDER BY date DESC, id LIMIT :limit`)
      .all(params) as TransactionRow[];
    return rows.map(toTransaction);
  }
}

function toTransaction(r: TransactionRow): Transaction {
  return {
    id: r.id,
    accountId: r.account_id,
    description: r.description,
    amount: r.amount_cents / 100,
    currency: r.currency,
    originalAmount: r.original_amount_cents != null ? r.original_amount_cents / 100 : undefined,
    originalCurrency: r.original_currency ?? undefined,
    date: r.date,
    status: r.status,
    category: r.category ?? undefined,
    type: r.type ?? undefined,
    billId: r.bill_id ?? undefined,
    billMonth: r.bill_month ?? undefined,
    installment:
      r.installment_number != null && r.total_installments != null
        ? { number: r.installment_number, total: r.total_installments }
        : undefined,
    source: r.source,
    internal: isInternal(r.category, r.description),
  };
}
