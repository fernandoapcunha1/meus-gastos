/** Subconjunto dos campos da API da Pluggy que usamos. */

export type PluggyItem = {
  id: string;
  status: string;
  lastUpdatedAt?: string | null;
  connector: { id: number; name: string };
};

export type PluggyAccount = {
  id: string;
  itemId: string;
  type: "BANK" | "CREDIT";
  subtype?: string;
  name: string;
  marketingName?: string | null;
  balance: number;
  currencyCode: string;
  creditData?: {
    brand?: string | null;
    level?: string | null;
    creditLimit?: number | null;
    availableCreditLimit?: number | null;
    /** Vencimento da fatura atual (ISO). */
    balanceDueDate?: string | null;
  } | null;
};

export type PluggyTransaction = {
  id: string;
  accountId: string;
  description: string;
  /**
   * Na moeda `currencyCode`. Sinal: em conta, negativo = saida;
   * em cartao, positivo = compra (invertido). Normalizamos no sync.
   */
  amount: number;
  /** Valor convertido para a moeda da conta em compras internacionais; mesmo sinal de `amount`. */
  amountInAccountCurrency?: number | null;
  currencyCode: string;
  date: string;
  category?: string | null;
  type?: "DEBIT" | "CREDIT";
  status?: "POSTED" | "PENDING";
  createdAt?: string;
  creditCardMetadata?: {
    billId?: string | null;
    /** Mes previsto da fatura (ISO). */
    billForecastDate?: string | null;
    installmentNumber?: number | null;
    totalInstallments?: number | null;
  } | null;
};

export type PluggyInvestment = {
  id: string;
  itemId: string;
  name: string;
  /** Ex.: FIXED_INCOME, MUTUAL_FUND, EQUITY... */
  type: string;
  /** Ex.: CDB, LCI, TESOURO... */
  subtype?: string | null;
  /** ACTIVE, PENDING ou TOTAL_WITHDRAWAL (resgatado; saldo zero). */
  status?: string | null;
  /** Valor atual liquido. */
  balance: number;
  /** Valor bruto. */
  amount?: number | null;
  /** Valor aplicado originalmente. */
  amountOriginal?: number | null;
  currencyCode: string;
  issuer?: string | null;
  /** Taxa contratada, ex.: 102 (% do CDI) quando rateType = CDI. */
  rate?: number | null;
  rateType?: string | null;
  dueDate?: string | null;
  purchaseDate?: string | null;
};

export type PluggyBill = {
  id: string;
  dueDate: string;
  billClosingDate?: string | null;
  totalAmount: number;
  minimumPaymentAmount?: number | null;
};

export type PluggyPage<T> = {
  total: number;
  totalPages: number;
  page: number;
  results: T[];
};

/** Pagina por cursor (ex.: GET /v2/transactions). `next` e null na ultima pagina. */
export type PluggyCursorPage<T> = {
  results: T[];
  next: string | null;
};
