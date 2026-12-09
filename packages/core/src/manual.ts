import { isGroupKey, type NewManualTransaction, type Transaction } from "@meus-gastos/shared";
import type { Repository, TransactionRow } from "./db/repository";
import { toCents } from "./pluggy/mappers";

/** Node e navegadores tem crypto.randomUUID; no celular o app passa o do expo-crypto. */
function defaultId(): string {
  const c = (globalThis as { crypto?: { randomUUID?: () => string } }).crypto;
  if (!c?.randomUUID) throw new Error("Sem gerador de id: passe newId.");
  return c.randomUUID();
}

export class ManualEntryError extends Error {
  constructor(
    message: string,
    readonly status: 400 | 404,
  ) {
    super(message);
  }
}

/**
 * Cria um lancamento manual numa conta manual (carteira, vale...).
 * credit (beneficio recebido) entra positivo; expense (gasto) entra negativo,
 * a mesma convencao das transacoes da Pluggy.
 */
export function createManualTransaction(
  repo: Repository,
  input: NewManualTransaction,
  now: () => Date = () => new Date(),
  newId: () => string = defaultId,
): Transaction {
  const account = repo.getAccount(input.accountId);
  if (!account) throw new ManualEntryError("Conta nao encontrada.", 404);
  if (account.source !== "manual") {
    throw new ManualEntryError("So e possivel lancar em contas manuais.", 400);
  }

  const cents = toCents(input.amount);
  if (cents <= 0) throw new ManualEntryError("O valor deve ser maior que zero.", 400);

  if (input.group !== undefined && !isGroupKey(input.group)) throw new ManualEntryError("Grupo invalido.", 400);

  const at = now().toISOString();
  const row: TransactionRow = {
    id: `manual-${newId()}`,
    account_id: account.id,
    // Meio-dia UTC: a data nao muda de dia em nenhum fuso do Brasil.
    date: `${input.date}T12:00:00.000Z`,
    description: input.description.trim(),
    amount_cents: input.kind === "credit" ? cents : -cents,
    currency: account.currency,
    original_amount_cents: null,
    original_currency: null,
    status: "POSTED",
    type: input.kind === "credit" ? "CREDIT" : "DEBIT",
    category: input.category?.trim() || null,
    bill_id: null,
    bill_month: null,
    installment_number: null,
    total_installments: null,
    created_at: at,
    synced_at: at,
    source: "manual",
  };
  return repo.insertManualTransaction(row, input.group);
}
