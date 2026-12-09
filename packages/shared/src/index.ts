/** Tipos compartilhados entre a API e o app mobile. */

/** BENEFIT = vale (Alelo), lancado manualmente. */
export type AccountKind = "BANK" | "CREDIT" | "BENEFIT";

/** pluggy = veio da sincronizacao; manual = lancado pelo usuario. */
export type Source = "pluggy" | "manual";

export type Account = {
  id: string;
  itemId: string;
  /** "Bradesco", "Nubank"... (identificado pelos nomes das contas da conexao). */
  institution?: string;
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
  /** So cartoes: limite total e disponivel (reais), vencimento da fatura (ISO) e bandeira. */
  creditLimit?: number;
  availableLimit?: number;
  dueDate?: string;
  brand?: string;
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
  /** Mes (yyyy-mm) da fatura em que o lancamento do cartao cai, segundo o banco. */
  billMonth?: string;
  installment?: { number: number; total: number };
  source: Source;
  /**
   * Movimentacao entre contas/aplicacoes proprias (aplicar no CDB, resgatar, pagar fatura...).
   * Nao e gasto nem receita: fica fora de todos os totais.
   */
  internal: boolean;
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
  institution?: string;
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

/** GET /api/summary?month=yyyy-mm */
export type MonthSummary = {
  month: string;
  /** Entradas no mes (reais, positivo), sem movimentacoes internas. */
  income: number;
  /** Gastos no mes (reais, positivo), sem movimentacoes internas; inclui vales. */
  expenses: number;
  /** Gastos por categoria (chave original da Pluggy, ou "Vales"), do maior para o menor. */
  byCategory: { category: string; total: number }[];
  /** Soma dos investimentos ativos. */
  invested: number;
  /** Soma dos saldos das contas (BANK). */
  bankBalance: number;
};

/**
 * Categorias da Pluggy (em ingles) -> nome em portugues para exibir.
 * Categoria sem traducao aparece como veio.
 */
export const CATEGORY_PT: Record<string, string> = {
  "Taxi and ride-hailing": "Transporte por app",
  Groceries: "Mercado",
  "Eating out": "Restaurantes",
  Transfers: "Transferencias",
  Investments: "Investimentos",
  "Food delivery": "Delivery",
  Services: "Servicos",
  "Transfer - PIX": "PIX",
  Shopping: "Compras",
  "Transfer - Bank Slip": "Boletos",
  Pharmacy: "Farmacia",
  "Pet supplies and vet": "Pet",
  Healthcare: "Saude",
  "Fixed income": "Renda fixa",
  "Credit card payment": "Pagamento de fatura",
  "Tax on financial operations": "IOF",
  "Digital services": "Servicos digitais",
  "Music streaming": "Streaming de musica",
  "Video streaming": "Streaming de video",
  "Food and drinks": "Alimentacao",
  "Wellness and fitness": "Bem-estar e academia",
  Housing: "Moradia",
  Gaming: "Jogos",
  "Same person transfer": "Entre minhas contas",
  Electricity: "Energia",
  Clothing: "Roupas",
  Salary: "Salario",
  "Loans and financing": "Emprestimos",
  Leisure: "Lazer",
  "Proceeds interests and dividends": "Rendimentos",
  "Entrepreneurial activities": "Atividade empresarial",
  Bookstore: "Livraria",
  Transportation: "Transporte",
  Pension: "Previdencia",
  Optometry: "Otica",
  "Credit card fees": "Tarifas do cartao",
  "Cinema, theater and concerts": "Cinema e shows",
  Telecommunications: "Telefone",
  School: "Educacao",
  "Office supplies": "Papelaria",
  "Late payment and overdraft costs": "Juros e atraso",
  "Third party transfer - TED": "TED",
  "Sports goods": "Esportes",
  Internet: "Internet",
  "Interests charged": "Juros",
  Insurance: "Seguros",
  Houseware: "Casa",
  Gambling: "Apostas",
  Cashback: "Cashback",
  "Bank fees": "Tarifas bancarias",
  Water: "Agua",
  Gas: "Gas",
  "Gas stations": "Combustivel",
  Parking: "Estacionamento",
  Travel: "Viagem",
};

/**
 * Movimentacoes entre as proprias contas/aplicacoes: nao sao gasto nem receita.
 * Ficam fora dos totais do mes (aplicar no CDB ou pagar a fatura nao e "gastar").
 */
export const INTERNAL_CATEGORIES = new Set([
  "Investments",
  "Fixed income",
  "Credit card payment",
  "Same person transfer",
]);

/** Descricoes de aplicacao/resgate que os bancos usam (Bradesco CDB, Nubank RDB/caixinha). */
const INTERNAL_DESCRIPTION =
  /\b(APLICA[CÇ][AÃ]O|RESG(ATE)?|RESG\/VENCTO)\b.*\b(CDB|RDB|LCI|LCA|CAIXINHA|POUPAN[CÇ]A)\b|\bCAIXINHA\b/i;

export function isInternal(category?: string | null, description?: string | null): boolean {
  if (category && INTERNAL_CATEGORIES.has(category)) return true;
  return !!description && INTERNAL_DESCRIPTION.test(description);
}

export function categoryLabel(category?: string | null): string {
  if (!category) return "Outros";
  return CATEGORY_PT[category] ?? category;
}

/** GET /api/cards: um item por cartao. Valores em reais, positivos = a pagar. */
export type CardSummary = {
  accountId: string;
  /** Soma dos lancamentos que ainda nao entraram numa fatura fechada (ate hoje). */
  openBill: number;
  /** Mes (yyyy-mm) previsto para a fatura aberta, quando o banco informa. */
  openBillMonth?: string;
  lastBill?: { total: number; dueDate: string; closingDate?: string };
  /** Parcelas ja lancadas para as proximas faturas, por mes (yyyy-mm). */
  upcoming: { month: string; total: number; count: number }[];
};
