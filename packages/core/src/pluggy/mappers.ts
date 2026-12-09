import type { AccountKind, ItemStatus } from "@meus-gastos/shared";
import type { AccountRow, BillRow, InvestmentRow, ItemRow, TransactionRow } from "../db/repository";
import type { PluggyAccount, PluggyBill, PluggyInvestment, PluggyItem, PluggyTransaction } from "./types";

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

/**
 * Pelo MeuPluggy todas as conexoes tem o mesmo conector ("MeuPluggy"),
 * entao identificamos o banco pelos nomes das contas.
 */
const KNOWN_INSTITUTIONS: [RegExp, string][] = [
  [/bradesco/, "Bradesco"],
  [/nu pagamentos|nubank|\bnu financeira/, "Nubank"],
  [/santander/, "Santander"],
  [/\b99\s?pay\b|\b99\s?(bank|ip|tecnologia)\b|^99\b/, "99Pay"],
  [/ita[uú]/, "Itaú"],
  [/caixa econ[oô]mica|\bcaixa\b/, "Caixa"],
  [/banco do brasil|ourocard/, "Banco do Brasil"],
  [/banco inter\b/, "Inter"],
  [/\bc6\b/, "C6 Bank"],
  [/picpay/, "PicPay"],
  [/mercado ?pago/, "Mercado Pago"],
  [/pagseguro|pagbank/, "PagBank"],
  [/\bbtg\b/, "BTG Pactual"],
  [/xp investimentos/, "XP"],
  [/sicredi/, "Sicredi"],
  [/sicoob/, "Sicoob"],
  [/banco original/, "Original"],
  [/\bneon\b/, "Neon"],
  [/banrisul/, "Banrisul"],
  [/banco votorantim/, "BV"],
];

/** "BANCO SANTANDER (BRASIL) S.A." -> "Santander (Brasil)"; usado quando o banco nao esta na lista. */
function cleanBankName(name: string): string | null {
  const cleaned = name
    .replace(/\s*-\s*institui[cç][aã]o de pagamento.*$/i, "")
    .replace(/(\s+(s\.?\s?\/?a\.?|ltda\.?|ip))+\s*$/i, "")
    .replace(/^banco\s+/i, "")
    .trim();
  if (!cleaned) return null;
  return cleaned
    .toLowerCase()
    .replace(/(^|[\s(])(\p{L})/gu, (_, sep: string, ch: string) => sep + ch.toUpperCase());
}

/**
 * Pelo MeuPluggy todas as conexoes tem o mesmo conector ("MeuPluggy"),
 * entao identificamos o banco pelos nomes das contas. Banco fora da lista:
 * usa o nome da conta corrente (que pelo Open Finance costuma ser o nome do banco).
 */
export function detectInstitution(accounts: PluggyAccount[]): string | null {
  const names = accounts.map((a) => `${a.name} ${a.marketingName ?? ""}`).join(" ").toLowerCase();
  for (const [pattern, label] of KNOWN_INSTITUTIONS) if (pattern.test(names)) return label;
  const bank = accounts.find((a) => a.type === "BANK");
  return bank ? cleanBankName(bank.name) : null;
}

export function toItemRow(item: PluggyItem, syncedAt: string, institution: string | null = null): ItemRow {
  return {
    id: item.id,
    connector: item.connector.name,
    status: item.status,
    last_updated_at: item.lastUpdatedAt ?? null,
    synced_at: syncedAt,
    institution: institution ?? item.connector.name,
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
    credit_limit_cents: cents(account.creditData?.creditLimit),
    available_limit_cents: cents(account.creditData?.availableCreditLimit),
    due_date: account.creditData?.balanceDueDate ?? null,
    brand: account.creditData?.brand ?? null,
  };
}

function cents(value: number | null | undefined): number | null {
  return value != null ? toCents(value) : null;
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
    bill_month: meta.billForecastDate ? meta.billForecastDate.slice(0, 7) : null,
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

export function toBillRow(bill: PluggyBill, accountId: string, syncedAt: string): BillRow {
  return {
    id: bill.id,
    account_id: accountId,
    due_date: bill.dueDate,
    closing_date: bill.billClosingDate ?? null,
    total_cents: toCents(bill.totalAmount),
    minimum_cents: bill.minimumPaymentAmount != null ? toCents(bill.minimumPaymentAmount) : null,
    synced_at: syncedAt,
  };
}
