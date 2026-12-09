/** Tipos compartilhados entre a API e o app mobile. */

export type AccountKind = "BANK" | "CREDIT";

export type Account = {
  id: string;
  itemId: string;
  kind: AccountKind;
  name: string;
  /** Saldo (conta) ou fatura/valor utilizado (cartao), como informado pela Pluggy. */
  balance: number;
  currency: string;
};

export type Transaction = {
  id: string;
  accountId: string;
  description: string;
  /** Valor como informado pela Pluggy. A convencao de sinal sera normalizada na fase de sync. */
  amount: number;
  currency: string;
  /** Data ISO 8601. */
  date: string;
  category?: string;
  type?: "DEBIT" | "CREDIT";
};

export type ItemStatus = {
  id: string;
  connector: string;
  status: string;
  lastUpdatedAt?: string;
};
