/** Tipos compartilhados entre a API e o app mobile. */

/** BENEFIT = vale (Alelo), lancado manualmente. */
export type AccountKind = "BANK" | "CREDIT" | "BENEFIT";

/** pluggy = veio da sincronizacao; manual = lancado pelo usuario. */
export type Source = "pluggy" | "manual";

export type Account = {
  id: string;
  itemId: string;
  kind: AccountKind;
  subtype?: string;
  name: string;
  /**
   * Em reais. Conta: saldo; cartao: fatura/valor utilizado (como informado pela Pluggy);
   * vale: soma dos lancamentos.
   */
  balance: number;
  currency: string;
  source: Source;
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
  source: Source;
};

/** Corpo de POST /api/manual-transactions (lancamento em vale). */
export type NewManualTransaction = {
  accountId: string;
  /** credit = beneficio recebido; expense = gasto. */
  kind: "credit" | "expense";
  /** Sempre positivo, em reais; o `kind` define o sinal. */
  amount: number;
  /** yyyy-mm-dd */
  date: string;
  description: string;
  category?: string;
};

export type Investment = {
  id: string;
  itemId: string;
  name: string;
  /** Ex.: FIXED_INCOME */
  type: string;
  /** Ex.: CDB */
  subtype?: string;
  /** ACTIVE ou TOTAL_WITHDRAWAL (resgatado). */
  status?: string;
  /** Valor atual liquido, em reais. */
  balance: number;
  /**
   * Valor aplicado originalmente, em reais. Nao use para calcular rendimento:
   * apos resgates parciais ele nao bate com o saldo (validado com dados reais).
   */
  invested?: number;
  currency: string;
  issuer?: string;
  /** Ex.: rate 102 + rateType "CDI" = 102% do CDI. */
  rate?: number;
  rateType?: string;
  dueDate?: string;
};

export type ItemStatus = {
  id: string;
  connector: string;
  status: string;
  lastUpdatedAt?: string;
};

export type SyncResult = {
  accounts: number;
  investments: number;
  /** Transacoes novas ou alteradas gravadas no banco. */
  upserted: number;
  /** Transacoes pendentes que sumiram da Pluggy (viraram outra ou foram canceladas). */
  removed: number;
  startedAt: string;
  finishedAt: string;
};
