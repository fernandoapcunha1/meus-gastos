import type { Account, ItemStatus, Transaction } from "@meus-gastos/shared";
import type { PluggyAccount, PluggyItem, PluggyTransaction } from "./types.js";

export function toAccount(account: PluggyAccount): Account {
  return {
    id: account.id,
    itemId: account.itemId,
    kind: account.type,
    name: account.marketingName || account.name,
    balance: account.balance,
    currency: account.currencyCode,
  };
}

export function toTransaction(tx: PluggyTransaction): Transaction {
  return {
    id: tx.id,
    accountId: tx.accountId,
    description: tx.description,
    amount: tx.amount,
    currency: tx.currencyCode,
    date: tx.date,
    category: tx.category ?? undefined,
    type: tx.type,
  };
}

export function toItemStatus(item: PluggyItem): ItemStatus {
  return {
    id: item.id,
    connector: item.connector.name,
    status: item.status,
    lastUpdatedAt: item.lastUpdatedAt ?? undefined,
  };
}
