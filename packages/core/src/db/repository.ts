import {
  autoGroup, isGroupKey, isInternal, isInvestmentMovement, normalizeDescription,
  type Account, type AccountKind, type CardSummary, type GroupKey, type Investment, type MonthSummary, type PeriodReport,
  type Source, type Transaction, type TransactionPatch, type TransactionStatus,
} from "@meus-gastos/shared";
import type { Db } from "./sql";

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

/** Linha completa do banco: dados da Pluggy + correcoes do usuario (que a sync nunca sobrescreve). */
export type StoredTransactionRow = TransactionRow & {
  user_group: string | null;
  user_internal: number | null;
  paired_internal: number;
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
  /** So lancamentos manuais (ou so os da Pluggy). */
  source?: Source;
};

/** yyyy-mm-dd de hoje no fuso de Brasilia (a API roda no Brasil, mas nao depende do fuso da maquina). */
export function todayBR(now = new Date()): string {
  return new Date(now.getTime() - 3 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

/** Saldo de uma conta `a`: manual = saldo inicial + lancamentos; Pluggy = o informado pelo banco. */
const BALANCE_SQL = `CASE WHEN a.source = 'manual'
  THEN a.balance_cents + (SELECT COALESCE(SUM(t.amount_cents), 0) FROM transactions t WHERE t.account_id = a.id)
  ELSE a.balance_cents END`;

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
// user_group, user_internal e paired_internal ficam de fora de proposito: a sync nao os sobrescreve.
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
      insertIfAbsent: db.prepare(`INSERT OR IGNORE INTO transactions (${TRANSACTION_COLUMNS.join(", ")})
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
    const txs = this.db.prepare("SELECT * FROM transactions WHERE account_id = :id");
    const rules = this.rules();
    const last = this.db.prepare(`SELECT * FROM bills WHERE account_id = :id ORDER BY due_date DESC LIMIT 1`);

    return cards.map(({ id }) => {
      // Pagamento da fatura anterior entra no cartao como credito: e interno, nao abate a fatura aberta.
      const rows = (txs.all({ id }) as StoredTransactionRow[])
        .filter((r) => !resolve(r, rules).internal)
        .map((r) => ({ ...r, day: r.date.slice(0, 10) }));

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
   * - movimentacoes internas (aplicacao/resgate, fatura, entre contas, correcoes do usuario)
   *   ficam fora dos dois;
   * - guardado = entradas - gastos.
   */
  monthSummary(month: string): MonthSummary {
    const { incomeCents, byGroup, appliedCents, redeemedCents } = this.monthTotals(month);
    const groups = [...byGroup.entries()]
      .filter(([, cents]) => cents > 0)
      .sort((a, b) => b[1] - a[1])
      .map(([group, cents]) => ({ group, total: cents / 100 }));
    const expensesCents = groups.reduce((s, g) => s + Math.round(g.total * 100), 0);
    const totals = this.db
      .prepare(`SELECT
          (SELECT COALESCE(SUM(balance_cents), 0) FROM investments WHERE balance_cents > 0) AS invested,
          (SELECT COALESCE(SUM(${BALANCE_SQL}), 0) FROM accounts a WHERE a.kind = 'BANK') AS bank`)
      .get() as { invested: number; bank: number };

    return {
      month,
      income: incomeCents / 100,
      expenses: expensesCents / 100,
      saved: (appliedCents - redeemedCents) / 100,
      applied: appliedCents / 100,
      redeemed: redeemedCents / 100,
      goal: this.getSavingsGoal(),
      byGroup: groups,
      invested: totals.invested / 100,
      bankBalance: totals.bank / 100,
    };
  }

  /**
   * Entradas, gastos por grupo e aplicacoes/resgates de um mes, em centavos
   * (base do resumo e do historico da meta). Guardado = aplicado - resgatado.
   */
  monthTotals(month: string): {
    incomeCents: number; byGroup: Map<GroupKey, number>; appliedCents: number; redeemedCents: number;
  } {
    const rows = this.db
      .prepare(`SELECT t.*, a.kind FROM transactions t
        JOIN accounts a ON a.id = t.account_id
        WHERE substr(t.date, 1, 7) = :month`)
      .all({ month }) as (StoredTransactionRow & { kind: AccountKind })[];
    const rules = this.rules();

    let incomeCents = 0;
    let appliedCents = 0;
    let redeemedCents = 0;
    const byGroup = new Map<GroupKey, number>();
    for (const r of rows) {
      const f = flowOf(r, rules);
      if (f.flow === "internal") {
        const investment = isInvestmentMovement(r.category, r.description) || (r.source === "manual" && f.group === "investimentos");
        if (r.kind === "BANK" && investment) {
          if (r.amount_cents < 0) appliedCents -= r.amount_cents;
          else redeemedCents += r.amount_cents;
        }
      } else if (f.flow === "income") {
        incomeCents += f.cents;
      } else if (f.flow === "expense") {
        byGroup.set(f.group, (byGroup.get(f.group) ?? 0) + f.cents);
      }
    }
    return { incomeCents, byGroup, appliedCents, redeemedCents };
  }

  /**
   * Relatorio de `from` a `to` (yyyy-mm-dd, inclusivo): entradas, gastos, mes a mes, por dia,
   * por grupo e maiores gastos. Mesmas regras do resumo do mes (ver `flowOf`).
   */
  periodReport(from: string, to: string, topLimit = 5): PeriodReport {
    const rows = this.db
      .prepare(`SELECT t.*, a.kind FROM transactions t
        JOIN accounts a ON a.id = t.account_id
        WHERE substr(t.date, 1, 10) >= :from AND substr(t.date, 1, 10) <= :to`)
      .all({ from, to }) as (StoredTransactionRow & { kind: AccountKind })[];
    const rules = this.rules();

    const months = new Map<string, { income: number; expenses: number }>();
    for (let m = from.slice(0, 7); m <= to.slice(0, 7); m = nextMonth(m)) months.set(m, { income: 0, expenses: 0 });
    const daily = new Map<string, number>();
    const groups = new Map<GroupKey, { cents: number; count: number }>();
    const outflows: StoredTransactionRow[] = [];
    let incomeCents = 0;
    let expensesCents = 0;

    for (const r of rows) {
      const f = flowOf(r, rules);
      const month = months.get(r.date.slice(0, 7));
      if (f.flow === "income") {
        incomeCents += f.cents;
        if (month) month.income += f.cents;
      } else if (f.flow === "expense") {
        expensesCents += f.cents;
        if (month) month.expenses += f.cents;
        const day = r.date.slice(0, 10);
        daily.set(day, (daily.get(day) ?? 0) + f.cents);
        const g = groups.get(f.group) ?? { cents: 0, count: 0 };
        g.cents += f.cents;
        if (r.amount_cents < 0) {
          g.count++;
          outflows.push(r);
        }
        groups.set(f.group, g);
      }
    }

    const top = outflows
      .sort((a, b) => a.amount_cents - b.amount_cents || b.date.localeCompare(a.date))
      .slice(0, topLimit)
      .map((r) => toTransaction(r, rules));
    return {
      from,
      to,
      income: incomeCents / 100,
      expenses: expensesCents / 100,
      days: Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000) + 1,
      months: [...months].map(([month, v]) => ({ month, income: v.income / 100, expenses: v.expenses / 100 })),
      daily: Object.fromEntries([...daily].filter(([, c]) => c > 0).map(([d, c]) => [d, c / 100])),
      byGroup: [...groups]
        .filter(([, g]) => g.cents > 0)
        .sort((a, b) => b[1].cents - a[1].cents)
        .map(([group, g]) => ({ group, total: g.cents / 100, count: g.count })),
      top,
    };
  }

  /** Gastos de um grupo de `from` a `to`, do mais recente para o mais antigo (detalhe da categoria). */
  groupExpenses(group: GroupKey, from: string, to: string): Transaction[] {
    const rows = this.db
      .prepare(`SELECT t.*, a.kind FROM transactions t
        JOIN accounts a ON a.id = t.account_id
        WHERE substr(t.date, 1, 10) >= :from AND substr(t.date, 1, 10) <= :to
        ORDER BY t.date DESC, t.id`)
      .all({ from, to }) as (StoredTransactionRow & { kind: AccountKind })[];
    const rules = this.rules();
    return rows
      .filter((r) => {
        const f = flowOf(r, rules);
        return f.flow === "expense" && f.group === group;
      })
      .map((r) => toTransaction(r, rules));
  }

  /* ---------------- Correcoes, regras e configuracoes ---------------- */

  /** Regras "descricao normalizada -> grupo". */
  rules(): Map<string, GroupKey> {
    const rows = this.db.prepare("SELECT pattern, group_key FROM category_rules").all() as {
      pattern: string; group_key: string;
    }[];
    return new Map(rows.filter((r) => isGroupKey(r.group_key)).map((r) => [r.pattern, r.group_key as GroupKey]));
  }

  /**
   * Aplica a correcao do usuario numa transacao. `null` volta ao automatico.
   * Com applyToSimilar + group, grava uma regra que vale para todas com a mesma descricao
   * (inclusive as que ainda vao chegar); as correcoes individuais continuam tendo prioridade.
   */
  patchTransaction(id: string, patch: TransactionPatch): Transaction | undefined {
    const row = this.stmts.getTransaction.get({ id }) as StoredTransactionRow | undefined;
    if (!row) return undefined;
    if (patch.group !== undefined) {
      if (patch.applyToSimilar && patch.group !== null) {
        this.setRule(normalizeDescription(row.description), patch.group);
        // A regra passa a valer para esta tambem.
        this.db.prepare("UPDATE transactions SET user_group = NULL WHERE id = :id").run({ id });
      } else {
        this.db.prepare("UPDATE transactions SET user_group = :g WHERE id = :id").run({ id, g: patch.group });
      }
    }
    if (patch.internal !== undefined) {
      const value = patch.internal === null ? null : patch.internal ? 1 : 0;
      this.db.prepare("UPDATE transactions SET user_internal = :v WHERE id = :id").run({ id, v: value });
    }
    return this.getTransaction(id);
  }

  /** Grava (ou troca) a regra "descricao normalizada -> grupo". */
  setRule(pattern: string, group: GroupKey): void {
    this.db
      .prepare(`INSERT INTO category_rules (pattern, group_key, created_at) VALUES (:p, :g, :at)
        ON CONFLICT(pattern) DO UPDATE SET group_key = excluded.group_key`)
      .run({ p: pattern, g: group, at: new Date().toISOString() });
  }

  /** Quantas transacoes uma regra para esta descricao afetaria. */
  countSimilar(id: string): number {
    const row = this.stmts.getTransaction.get({ id }) as StoredTransactionRow | undefined;
    if (!row) return 0;
    const pattern = normalizeDescription(row.description);
    const all = this.db.prepare("SELECT description FROM transactions").all() as { description: string }[];
    return all.filter((r) => normalizeDescription(r.description) === pattern).length;
  }

  getSavingsGoal(): number {
    const row = this.db.prepare("SELECT value FROM settings WHERE key = 'savings_goal_cents'").get() as
      | { value: string }
      | undefined;
    return Number(row?.value ?? 0) / 100;
  }

  setSavingsGoal(value: number): void {
    this.db
      .prepare(`INSERT INTO settings (key, value) VALUES ('savings_goal_cents', :v)
        ON CONFLICT(key) DO UPDATE SET value = excluded.value`)
      .run({ v: String(Math.round(value * 100)) });
  }

  /** Configuracao generica (ex.: data da ultima sync no celular). */
  getSetting(key: string): string | undefined {
    const row = this.db.prepare("SELECT value FROM settings WHERE key = :key").get({ key }) as
      | { value: string }
      | undefined;
    return row?.value;
  }

  setSetting(key: string, value: string): void {
    this.db
      .prepare(`INSERT INTO settings (key, value) VALUES (:key, :value)
        ON CONFLICT(key) DO UPDATE SET value = excluded.value`)
      .run({ key, value });
  }

  /** Marca como internos os pares de transferencia detectados (zera os anteriores). */
  setPairedInternal(ids: string[]): void {
    this.db.exec("UPDATE transactions SET paired_internal = 0 WHERE paired_internal = 1");
    const mark = this.db.prepare("UPDATE transactions SET paired_internal = 1 WHERE id = :id");
    for (const id of ids) mark.run({ id });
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
    const row = this.stmts.getTransaction.get({ id }) as StoredTransactionRow | undefined;
    return row && toTransaction(row, this.rules());
  }

  /** Grava um lancamento manual novo. `group` fixa o grupo so deste lancamento. */
  insertManualTransaction(row: TransactionRow, group?: GroupKey): Transaction {
    this.stmts.insertTransaction.run({ ...row, source: "manual" });
    if (group) this.db.prepare("UPDATE transactions SET user_group = :g WHERE id = :id").run({ id: row.id, g: group });
    return this.getTransaction(row.id)!;
  }

  /** Grava um lancamento importado de extrato; false se ja existia (mesmo id). */
  insertImportedTransaction(row: TransactionRow): boolean {
    return Number(this.stmts.insertIfAbsent.run({ ...row, source: "manual" }).changes) > 0;
  }

  /** Cria uma conta manual (tipo BANK). O saldo inicial fica em balance_cents e nao conta como entrada. */
  insertManualAccount(id: string, name: string, openingCents: number, at: string): void {
    this.db
      .prepare(`INSERT INTO accounts (id, item_id, kind, subtype, name, balance_cents, currency, synced_at, source)
        VALUES (:id, NULL, 'BANK', 'MANUAL', :name, :cents, 'BRL', :at, 'manual')`)
      .run({ id, name, cents: openingCents, at });
  }

  /** Ajusta o saldo de uma conta manual para `targetCents` sem criar lancamento (muda o saldo inicial). */
  setManualBalance(id: string, targetCents: number): void {
    const { sum } = this.db
      .prepare("SELECT COALESCE(SUM(amount_cents), 0) AS sum FROM transactions WHERE account_id = :id")
      .get({ id }) as { sum: number };
    this.db
      .prepare("UPDATE accounts SET balance_cents = :cents WHERE id = :id AND source = 'manual'")
      .run({ id, cents: targetCents - sum });
  }

  /** Apaga uma conta manual e todos os lancamentos dela. Contas da Pluggy nunca sao apagadas aqui. */
  deleteManualAccount(id: string): boolean {
    const account = this.getAccount(id);
    if (!account || account.source !== "manual") return false;
    this.db.prepare("DELETE FROM transactions WHERE account_id = :id AND source = 'manual'").run({ id });
    this.db.prepare("DELETE FROM sync_state WHERE account_id = :id").run({ id });
    return Number(this.db.prepare("DELETE FROM accounts WHERE id = :id AND source = 'manual'").run({ id }).changes) > 0;
  }

  /** Descricoes ja usadas nos lancamentos manuais, das mais usadas para as menos (para autocompletar). */
  manualDescriptions(limit = 60): string[] {
    const rows = this.db
      .prepare(`SELECT description, COUNT(*) AS n, MAX(date) AS last FROM transactions
        WHERE source = 'manual' GROUP BY description ORDER BY n DESC, last DESC LIMIT :limit`)
      .all({ limit }) as { description: string }[];
    return rows.map((r) => r.description);
  }

  /** Apaga so lancamentos manuais; transacoes da Pluggy nunca sao apagadas por aqui. */
  deleteManualTransaction(id: string): boolean {
    return Number(this.stmts.deleteManual.run({ id }).changes) > 0;
  }

  listAccounts(): Account[] {
    // Contas manuais (vales inclusive): saldo = saldo inicial + soma dos lancamentos.
    const rows = this.db
      .prepare(`SELECT a.*, s.last_synced_at,
          COALESCE(i.institution, CASE WHEN a.kind = 'BENEFIT' THEN 'Alelo' END) AS institution,
          ${BALANCE_SQL} AS computed_balance_cents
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
    if (filter.source) {
      where.push("source = :source");
      params.source = filter.source;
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
      .all(params) as StoredTransactionRow[];
    const rules = this.rules();
    return rows.map((r) => toTransaction(r, rules));
  }

  /** Todas as transacoes ate hoje desde `from` (yyyy-mm-dd), ja resolvidas, com o tipo da conta. */
  resolvedSince(from: string): (Transaction & { kind: AccountKind })[] {
    const rows = this.db
      .prepare(`SELECT t.*, a.kind FROM transactions t JOIN accounts a ON a.id = t.account_id
        WHERE substr(t.date, 1, 10) >= :from AND substr(t.date, 1, 10) <= :today ORDER BY t.date`)
      .all({ from, today: todayBR() }) as (StoredTransactionRow & { kind: AccountKind })[];
    const rules = this.rules();
    return rows.map((r) => ({ ...toTransaction(r, rules), kind: r.kind }));
  }
}

function nextMonth(month: string): string {
  const [y, m] = month.split("-").map(Number);
  return m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, "0")}`;
}

/**
 * Como uma transacao entra nos totais (resumo do mes, meta e relatorios usam a mesma regra):
 * - interna (transferencia entre contas proprias, fatura, aplicacao/resgate, marcada pelo usuario): fora;
 * - entrada em conta: entrada; credito em vale: fora (a recarga nao e renda);
 * - o resto e gasto: saida soma, estorno no cartao abate (`cents` negativo).
 */
export function flowOf(
  r: StoredTransactionRow & { kind: AccountKind },
  rules: Map<string, GroupKey>,
): { flow: "internal" | "ignore"; group: GroupKey } | { flow: "income" | "expense"; group: GroupKey; cents: number } {
  const { internal, group } = resolve(r, rules);
  if (internal) return { flow: "internal", group };
  if (r.amount_cents > 0 && r.kind === "BANK") return { flow: "income", group, cents: r.amount_cents };
  if (r.amount_cents > 0 && r.kind === "BENEFIT") return { flow: "ignore", group };
  return { flow: "expense", group, cents: -r.amount_cents };
}

/**
 * Decide se a transacao e interna e em que grupo ela cai.
 * Prioridade: correcao do usuario > regra por descricao > deteccao automatica.
 */
export function resolve(
  r: StoredTransactionRow,
  rules: Map<string, GroupKey>,
): { internal: boolean; group: GroupKey; groupSource: Transaction["groupSource"] } {
  const { group, groupSource } = resolveGroup(r, rules);
  // Lancamento manual em "Investimentos" e dinheiro guardado: conta na meta, nao como gasto.
  const internal =
    r.user_internal != null
      ? r.user_internal === 1
      : r.paired_internal === 1 || isInternal(r.category, r.description) ||
        (r.source === "manual" && r.account_id !== "vale-refeicao" && r.account_id !== "vale-alimentacao" &&
          group === "investimentos");
  return { internal, group, groupSource };
}

function resolveGroup(
  r: StoredTransactionRow,
  rules: Map<string, GroupKey>,
): { group: GroupKey; groupSource: Transaction["groupSource"] } {
  if (r.user_group && isGroupKey(r.user_group)) return { group: r.user_group, groupSource: "user" };
  const ruled = rules.get(normalizeDescription(r.description));
  if (ruled) return { group: ruled, groupSource: "rule" };
  const auto = autoGroup(r.category, r.account_id, r.description);
  // Entrada manual sem palavra-chave (ex.: "Pagamento do cliente") e renda.
  if (auto === "outros" && r.source === "manual" && r.amount_cents > 0) return { group: "renda", groupSource: "auto" };
  return { group: auto, groupSource: "auto" };
}

function toTransaction(r: StoredTransactionRow, rules: Map<string, GroupKey>): Transaction {
  const { internal, group, groupSource } = resolve(r, rules);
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
    internal,
    group,
    groupSource,
  };
}
