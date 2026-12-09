import type { AccountKind, ItemStatus } from "@meus-gastos/shared";
import type { AccountRow, InvestmentRow, ItemRow, TransactionRow } from "../db/repository.js";
import type { PluggyAccount, PluggyInvestment, PluggyItem, PluggyTransaction } from "./types.js";

/** Converte reais (float da Pluggy) para centavos inteiros. */
export function toCents(value: number): number {
  return Math.round(value * 100);
}

export function toItemStatus(item: PluggyItem): ItemStatus {
  return {
    id: item.id,
    connector: item.connector.name,
    status: item.status,
    lastUpdatedAt: item.lastUpdatedAt ?? undefined,
  };
}

export function toItemRow(item: PluggyItem, syncedAt: string): ItemRow {
  return {
    id: item.id,
    connector: item.connector.name,
    status: item.status,
    last_updated_at: item.lastUpdatedAt ?? null,
    synced_at: syncedAt,
  };
}

export function toAccountRow(account: PluggyAccount, syncedAt: string): AccountRow {
  return {
    id: account.id,
    item_id: account.itemId,
    kind: account.type,
    subtype: account.subtype ?? null,
    name: account.marketingName || account.name,
    balance_cents: toCents(account.balance),
    currency: account.currencyCode,
    synced_at: syncedAt,
    source: "pluggy",
  };
}

/**
 * Normaliza o sinal: negativo = dinheiro saindo.
 * A Pluggy manda conta com esse sinal, mas cartao invertido (compra positiva).
 * Validado com dados reais de Bradesco e Nubank em 2026-12.
 */
export function toTransactionRow(
  tx: PluggyTransaction,
  accountKind: AccountKind,
  accountCurrency: string,
  syncedAt: string,
): TransactionRow {
  const sign = accountKind === "CREDIT" ? -1 : 1;
  const converted = tx.amountInAccountCurrency;
  const isForeign = converted != null && tx.currencyCode !== accountCurrency;
  const meta = tx.creditCardMetadata ?? {};

  return {
    id: tx.id,
    account_id: tx.accountId,
    date: tx.date,
    description: tx.description,
    amount_cents: sign * toCents(isForeign ? converted : tx.amount),
    currency: isForeign ? accountCurrency : tx.currencyCode,
    original_amount_cents: isForeign ? sign * toCents(tx.amount) : null,
    original_currency: isForeign ? tx.currencyCode : null,
    status: tx.status ?? "POSTED",
    type: tx.type ?? null,
    category: tx.category ?? null,
    bill_id: meta.billId ?? null,
    installment_number: meta.installmentNumber ?? null,
    total_installments: meta.totalInstallments ?? null,
    created_at: tx.createdAt ?? syncedAt,
    synced_at: syncedAt,
    source: "pluggy",
  };
}

export function toInvestmentRow(inv: PluggyInvestment, syncedAt: string): InvestmentRow {
  return {
    id: inv.id,
    item_id: inv.itemId,
    name: inv.name,
    type: inv.type,
    subtype: inv.subtype ?? null,
    status: inv.status ?? null,
    balance_cents: toCents(inv.balance),
    gross_cents: inv.amount != null ? toCents(inv.amount) : null,
    invested_cents: inv.amountOriginal != null ? toCents(inv.amountOriginal) : null,
    currency: inv.currencyCode,
    issuer: inv.issuer ?? null,
    rate: inv.rate ?? null,
    rate_type: inv.rateType ?? null,
    due_date: inv.dueDate ?? null,
    purchase_date: inv.purchaseDate ?? null,
    synced_at: syncedAt,
  };
}
