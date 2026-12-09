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
    installmentNumber?: number | null;
    totalInstallments?: number | null;
  } | null;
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
