import type { Account, AccountKind, Transaction, TransactionStatus } from "@meus-gastos/shared";
import type { Db } from "./database.js";

export type ItemRow = {
  id: string;
  connector: string;
  status: string;
  last_updated_at: string | null;
  synced_at: string;
};

export type AccountRow = {
  id: string;
  item_id: string;
  kind: AccountKind;
  subtype: string | null;
  name: string;
  balance_cents: number;
  currency: string;
  synced_at: string;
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
  installment_number: number | null;
  total_installments: number | null;
  created_at: string;
  synced_at: string;
};

export type TransactionFilter = {
  accountId?: string;
  /** Datas yyyy-mm-dd, inclusivas. */
  from?: string;
  to?: string;
  limit?: number;
};

/** Monta "INSERT ... ON CONFLICT(id) DO UPDATE": regravar a mesma linha atualiza, nunca duplica. */
function upsertSql(table: string, columns: string[]): string {
  const updates = columns.filter((c) => c !== "id").map((c) => `${c} = excluded.${c}`);
  return `INSERT INTO ${table} (${columns.join(", ")})
    VALUES (${columns.map((c) => `:${c}`).join(", ")})
    ON CONFLICT(id) DO UPDATE SET ${updates.join(", ")}`;
}

const ITEM_COLUMNS = ["id", "connector", "status", "last_updated_at", "synced_at"];
const ACCOUNT_COLUMNS = [
  "id", "item_id", "kind", "subtype", "name", "balance_cents", "currency", "synced_at",
];
const TRANSACTION_COLUMNS = [
  "id", "account_id", "date", "description", "amount_cents", "currency",
  "original_amount_cents", "original_currency", "status", "type", "category",
  "bill_id", "installment_number", "total_installments", "created_at", "synced_at",
];

export class Repository {
  private readonly stmts;

  constructor(readonly db: Db) {
    this.stmts = {
      upsertItem: db.prepare(upsertSql("items", ITEM_COLUMNS)),
      upsertAccount: db.prepare(upsertSql("accounts", ACCOUNT_COLUMNS)),
      upsertTransaction: db.prepare(upsertSql("transactions", TRANSACTION_COLUMNS)),
      getLastSync: db.prepare("SELECT last_synced_at FROM sync_state WHERE account_id = :id"),
      setLastSync: db.prepare(`INSERT INTO sync_state (account_id, last_synced_at)
        VALUES (:id, :at) ON CONFLICT(account_id) DO UPDATE SET last_synced_at = excluded.last_synced_at`),
      pendingIds: db.prepare(`SELECT id FROM transactions
        WHERE account_id = :accountId AND status = 'PENDING' AND date >= :from`),
      deleteTransaction: db.prepare("DELETE FROM transactions WHERE id = :id"),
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

  listAccounts(): Account[] {
    const rows = this.db
      .prepare(`SELECT a.*, s.last_synced_at FROM accounts a
        LEFT JOIN sync_state s ON s.account_id = a.id ORDER BY a.kind, a.name`)
      .all() as (AccountRow & { last_synced_at: string | null })[];
    return rows.map((r) => ({
      id: r.id,
      itemId: r.item_id,
      kind: r.kind,
      subtype: r.subtype ?? undefined,
      name: r.name,
      balance: r.balance_cents / 100,
      currency: r.currency,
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
    installment:
      r.installment_number != null && r.total_installments != null
        ? { number: r.installment_number, total: r.total_installments }
        : undefined,
  };
}
