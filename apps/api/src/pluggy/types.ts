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
  amount: number;
  currencyCode: string;
  date: string;
  category?: string | null;
  type?: "DEBIT" | "CREDIT";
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
