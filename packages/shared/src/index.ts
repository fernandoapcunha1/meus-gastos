/** Tipos compartilhados entre a API e o app mobile. */

export type AccountKind = "BANK" | "CREDIT";

export type Account = {
  id: string;
  itemId: string;
  kind: AccountKind;
  subtype?: string;
  name: string;
  /** Saldo (conta) ou fatura/valor utilizado (cartao), em reais, como informado pela Pluggy. */
  balance: number;
  currency: string;
  /** Ultima sincronizacao bem-sucedida desta conta (ISO 8601). */
  lastSyncedAt?: string;
};

export type TransactionStatus = "POSTED" | "PENDING";

export type Transaction = {
  id: string;
  accountId: string;
  description: string;
  /**
   * Valor na moeda da conta, ja normalizado para conta e cartao:
   * negativo = dinheiro saindo (gasto), positivo = entrando (receita, estorno).
   */
  amount: number;
  currency: string;
  /** Valor e moeda originais em compras internacionais. */
  originalAmount?: number;
  originalCurrency?: string;
  /** Data ISO 8601. */
  date: string;
  status: TransactionStatus;
  category?: string;
  type?: "DEBIT" | "CREDIT";
  billId?: string;
  installment?: { number: number; total: number };
};

export type ItemStatus = {
  id: string;
  connector: string;
  status: string;
  lastUpdatedAt?: string;
};

export type SyncResult = {
  accounts: number;
  /** Transacoes novas ou alteradas gravadas no banco. */
  upserted: number;
  /** Transacoes pendentes que sumiram da Pluggy (viraram outra ou foram canceladas). */
  removed: number;
  startedAt: string;
  finishedAt: string;
};
