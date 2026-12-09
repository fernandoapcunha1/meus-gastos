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
   * Movimentacao entre contas/aplicacoes proprias (aplicar no CDB, resgatar, pagar fatura,
   * transferir entre suas contas). Nao e gasto nem receita: fica fora de todos os totais.
   */
  internal: boolean;
  /** Grupo de categoria final (correcao do usuario > regra > automatico). */
  group: GroupKey;
  /** De onde veio o grupo. */
  groupSource: "user" | "rule" | "auto";
};

/** Corpo de PATCH /api/transactions/:id. `null` volta ao automatico. */
export type TransactionPatch = {
  group?: GroupKey | null;
  internal?: boolean | null;
  /** Cria regra: todas as transacoes com a mesma descricao (normalizada) vao para `group`. */
  applyToSimilar?: boolean;
};

/** Corpo de POST /api/manual-transactions (lancamento numa conta manual ou vale). */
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
  /**
   * Grupo escolhido no lancamento. Se for diferente do sugerido, vira regra para a descricao:
   * os proximos lancamentos com a mesma descricao ja vem nesse grupo.
   */
  group?: GroupKey;
};

/** Conta manual criada pelo usuario (carteira, conta de um banco sem Pluggy...). */
export type NewManualAccount = {
  name: string;
  /** Saldo que a conta ja tem hoje, em reais (pode ser negativo). Nao conta como entrada. */
  openingBalance?: number;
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

/**
 * Relatorio de um periodo (aba Relatorios). Mesmas regras do resumo do mes: transferencias
 * entre contas proprias, pagamento de fatura e o que for interno ficam fora de entradas e gastos.
 * Valores em reais.
 */
export type PeriodReport = {
  from: string;
  to: string;
  income: number;
  expenses: number;
  /** Dias do periodo (inclusivo). */
  days: number;
  /** Um item por mes do periodo, mesmo sem lancamento ("2026-12"). */
  months: { month: string; income: number; expenses: number }[];
  /** "2026-12-09" -> gasto do dia. */
  daily: Record<string, number>;
  /** Do maior para o menor; `count` = numero de compras (estornos so abatem o total). */
  byGroup: { group: GroupKey; total: number; count: number }[];
  /** As maiores saidas do periodo. */
  top: Transaction[];
};

/** GET /api/summary?month=yyyy-mm */
export type MonthSummary = {
  /** Guardado no mes: aplicado em investimentos - resgatado. */
  saved: number;
  applied: number;
  redeemed: number;
  /** Meta de economia mensal configurada. */
  goal: number;
  month: string;
  /** Entradas no mes (reais, positivo), sem movimentacoes internas. */
  income: number;
  /** Gastos no mes (reais, positivo), sem movimentacoes internas; inclui vales. */
  expenses: number;
  /** Gastos por grupo, do maior para o menor. */
  byGroup: { group: GroupKey; total: number }[];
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
  // Previdencia privada (VGBL/PGBL): e dinheiro guardado, nao gasto.
  "Pension",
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

/** Categorias de aplicacao/resgate: contam como dinheiro guardado (ou retirado) no mes. */
export const INVESTMENT_CATEGORIES = new Set(["Investments", "Fixed income", "Pension"]);

/** Aplicacao ou resgate em investimento (CDB, RDB, caixinha, previdencia...). */
export function isInvestmentMovement(category?: string | null, description?: string | null): boolean {
  if (category && INVESTMENT_CATEGORIES.has(category)) return true;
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

/* ---------------- Grupos de categoria (proprios do app) ---------------- */

export const GROUPS = {
  moradia: { label: "Moradia", icon: "home", color: "#5b6ee1" },
  mercado: { label: "Mercado", icon: "cart", color: "#22a06b" },
  alimentacao: { label: "Alimentação fora", icon: "restaurant", color: "#f47230" },
  transporte: { label: "Transporte", icon: "car", color: "#2d8fd5" },
  saude: { label: "Saúde", icon: "medkit", color: "#e5484d" },
  lazer: { label: "Lazer", icon: "happy", color: "#12a594" },
  assinaturas: { label: "Assinaturas", icon: "repeat", color: "#8e4ec6" },
  compras: { label: "Compras", icon: "bag-handle", color: "#d6409f" },
  pet: { label: "Pet", icon: "paw", color: "#a18072" },
  educacao: { label: "Educação", icon: "school", color: "#3e63dd" },
  servicos: { label: "Serviços e taxas", icon: "construct", color: "#f2a600" },
  transferencias: { label: "Transferências", icon: "swap-horizontal", color: "#6f6e77" },
  renda: { label: "Renda", icon: "cash", color: "#22a06b" },
  investimentos: { label: "Investimentos", icon: "trending-up", color: "#0090ff" },
  outros: { label: "Outros", icon: "pricetag", color: "#8b8d98" },
} as const;

export type GroupKey = keyof typeof GROUPS;

export function isGroupKey(value: unknown): value is GroupKey {
  return typeof value === "string" && Object.hasOwn(GROUPS, value);
}

/** Categoria da Pluggy -> grupo do app. Categoria desconhecida vai para "outros". */
const PLUGGY_TO_GROUP: Record<string, GroupKey> = {
  Housing: "moradia", Electricity: "moradia", Water: "moradia", Gas: "moradia",
  Internet: "moradia", Telecommunications: "moradia", Houseware: "moradia", Insurance: "moradia",
  Groceries: "mercado",
  "Eating out": "alimentacao", "Food delivery": "alimentacao", "Food and drinks": "alimentacao",
  "Taxi and ride-hailing": "transporte", Transportation: "transporte", "Gas stations": "transporte",
  Parking: "transporte",
  Pharmacy: "saude", Healthcare: "saude", Optometry: "saude", "Wellness and fitness": "saude",
  Leisure: "lazer", "Cinema, theater and concerts": "lazer", Gaming: "lazer", Travel: "lazer",
  Gambling: "lazer", "Sports goods": "lazer",
  "Music streaming": "assinaturas", "Video streaming": "assinaturas", "Digital services": "assinaturas",
  Shopping: "compras", Clothing: "compras", "Office supplies": "compras", Bookstore: "compras",
  "Pet supplies and vet": "pet",
  School: "educacao",
  Services: "servicos", "Bank fees": "servicos", "Credit card fees": "servicos",
  "Tax on financial operations": "servicos", "Interests charged": "servicos",
  "Late payment and overdraft costs": "servicos", "Loans and financing": "servicos",
  Transfers: "transferencias", "Transfer - PIX": "transferencias", "Transfer - Bank Slip": "transferencias",
  "Third party transfer - TED": "transferencias", "Same person transfer": "transferencias",
  Salary: "renda", "Proceeds interests and dividends": "renda", Cashback: "renda",
  // Como saida, sao impostos/taxas do MEI e contribuicao de previdencia privada.
  "Entrepreneurial activities": "servicos", Pension: "investimentos",
  Investments: "investimentos", "Fixed income": "investimentos", "Credit card payment": "transferencias",
};

/**
 * Palavras-chave da descricao (ja normalizada: maiusculas, sem acentos e sem numeros) -> grupo.
 * A ordem importa: a primeira que casar vence ("MERCADO LIVRE" e compra, nao mercado).
 */
const KEYWORD_GROUPS: [GroupKey, RegExp][] = [
  ["assinaturas", /\b(NETFLIX|SPOTIFY|AMAZON PRIME|PRIME VIDEO|DISNEY|HBO|GLOBOPLAY|YOUTUBE|DEEZER|ICLOUD|APPLE COM|GOOGLE ONE|CHATGPT|OPENAI|PARAMOUNT|CRUNCHYROLL|ASSINATURA)\b/],
  ["compras", /\b(MERCADO ?LIVRE|MERCADOPAGO|AMAZON|SHOPEE|SHEIN|ALIEXPRESS|MAGALU|MAGAZINE|AMERICANAS|CASAS BAHIA|RENNER|RIACHUELO|C&A|ZARA|CENTAURO|NETSHOES|KABUM|ROUPAS?|SAPATOS?|TENIS|PRESENTES?|LOJA)\b/],
  ["investimentos", /\b(POUPANCA|CDB|RDB|LCI|LCA|TESOURO|INVESTI\w*|APLICACAO|CAIXINHA|GUARDEI|RESERVA|PREVIDENCIA)\b/],
  ["mercado", /\b(SUPERMERCADOS?|MERCADOS?|MERCADINHO|ATACADAO|ATACADISTA|ASSAI|CARREFOUR|PAO DE ACUCAR|FEIRA|HORTIFRUTI|SACOLAO|ACOUGUE|QUITANDA|EMPORIO|COMPRAS DO MES)\b/],
  ["alimentacao", /\b(IFOOD|RAPPI|ZE DELIVERY|RESTAURANTES?|LANCHONETE|LANCHES?|ALMOCO|JANTAR|JANTA|CAFE|CAFETERIA|PADARIA|PIZZA\w*|HAMBURG\w*|BURGER|MC ?DONALDS?|SUBWAY|OUTBACK|SORVETE\w*|ACAI|DOCERIA|BAR|BOTECO|CERVEJA|DELIVERY|MARMITA|SALGADO)\b/],
  ["transporte", /\b(UBER|CABIFY|INDRIVE|TAXI|POSTO|GASOLINA|ETANOL|ALCOOL|DIESEL|COMBUSTIVEL|SHELL|IPIRANGA|ESTACIONAMENTO|PEDAGIO|SEM PARAR|CONECTCAR|VELOE|METRO|ONIBUS|TREM|BILHETE UNICO|RECARGA BU|PASSAGEM DE ONIBUS|OFICINA|MECANICO|IPVA|LICENCIAMENTO)\b/],
  ["saude", /\b(FARMACIA|DROGARIA|DROGA RAIA|RAIA|DROGASIL|PAGUE MENOS|PANVEL|REMEDIOS?|MEDIC\w*|CONSULTA|EXAMES?|DENTISTA|ODONTO\w*|HOSPITAL|CLINICA|LABORATORIO|PSICOLOG\w*|TERAPIA|FISIOTERAPIA|ACADEMIA|SMART ?FIT|BLUEFIT|UNIMED|AMIL|PLANO DE SAUDE)\b/],
  ["moradia", /\b(ALUGUEL|CONDOMINIO|IPTU|LUZ|ENERGIA|ENEL|CEMIG|COPEL|CPFL|AGUA|SABESP|CEDAE|COPASA|GAS|ULTRAGAZ|INTERNET|VIVO|CLARO|TIM|FIBRA|DIARISTA|FAXINA|MOVEIS|ELETRODOMESTICO|CONSTRUCAO|LEROY)\b/],
  ["pet", /\b(PET|PETZ|COBASI|PETLOVE|VETERINARI\w*|RACAO|BANHO E TOSA)\b/],
  ["educacao", /\b(ESCOLA|FACULDADE|UNIVERSIDADE|CURSO|MENSALIDADE|LIVROS?|LIVRARIA|MATERIAL ESCOLAR|UDEMY|ALURA|IDIOMAS?|INGLES)\b/],
  ["lazer", /\b(CINEMA|CINEMARK|SHOW|INGRESSOS?|TEATRO|VIAGEM|HOTEL|POUSADA|AIRBNB|PASSAGEM|PASSAGENS|AEREA|LATAM|BALADA|FESTA|STEAM|PLAYSTATION|XBOX|NINTENDO|JOGOS?|PARQUE|PASSEIO|MUSEU)\b/],
  ["servicos", /\b(TARIFA|TAXA|IOF|JUROS|ANUIDADE|CABELEIREIRO|CABELO|BARBEIRO|BARBEARIA|SALAO|MANICURE|LAVANDERIA|CONSERTO|COSTUREIRA|CARTORIO|CORREIOS|SEGURO|CONTADOR|MEI)\b/],
  ["renda", /\b(SALARIO|PRO LABORE|FREELA|FREELANCE|DECIMO TERCEIRO|FERIAS|REEMBOLSO|RENDIMENTOS?|CASHBACK|BONUS|COMISSAO|VENDA)\b/],
  ["transferencias", /\b(TRANSFERENCIA|TRANSF|PIX|TED)\b/],
];

/** Grupo sugerido pela descricao (palavras-chave). `undefined` se nenhuma casar. */
export function guessGroup(description: string | null | undefined): GroupKey | undefined {
  if (!description) return undefined;
  const text = normalizeDescription(description);
  return KEYWORD_GROUPS.find(([, re]) => re.test(text))?.[0];
}

/**
 * Grupo automatico. Prioridade: categoria da Pluggy > palavras-chave da descricao > padrao do vale
 * (Refeicao -> Alimentacao fora, Alimentacao -> Mercado) > "outros".
 */
export function autoGroup(
  category: string | null | undefined,
  accountId?: string,
  description?: string | null,
): GroupKey {
  if (category && PLUGGY_TO_GROUP[category]) return PLUGGY_TO_GROUP[category];
  const guessed = guessGroup(description);
  if (guessed) return guessed;
  if (accountId === "vale-refeicao") return "alimentacao";
  if (accountId === "vale-alimentacao") return "mercado";
  return "outros";
}

/**
 * Descricao normalizada para regras: maiusculas, sem acentos, sem numeros e sem "DOCTO".
 * "UBER *TRIP 1234" e "Uber *Trip 9876" viram a mesma regra.
 */
export function normalizeDescription(description: string): string {
  return description
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toUpperCase()
    .replace(/DOCTO:?/g, " ")
    .replace(/[0-9]+/g, " ")
    .replace(/[^A-Z*&|/ ]+/g, " ")
    .replace(/\s+/g, " ")
    .replace(/^[*&|/ ]+|[*&|/ ]+$/g, "");
}

const DEBIT_CARD = /DEBITO VISA|VISA ELECTRON|ELECTRON|MAESTRO|DEB(ITO)? MC\b|DEB(ITO)? MASTER|DEB(ITO)? ELO\b|ELO DEB|CARTAO DE? DEB|CARTAO DEBITO|COMPRA CARTAO|COMPRA NO DEBITO|COMPRA DEBITO|COMPRA DEB\b/;
const NOT_CARD = /AUTOMATICO|AUT\b|PIX|TARIFA|IOF|JUROS|ESTORNO|FATURA/;

/**
 * Compra feita com o cartao de debito, reconhecida pela descricao no extrato da conta
 * ("DEBITO VISA ELECTRON PADARIA", "COMPRA CARTAO DEB MC", "Compra no debito - Loja").
 * A Pluggy nao separa o cartao de debito: a compra aparece como saida da conta corrente.
 */
export function isDebitCardPurchase(description: string): boolean {
  const text = normalizeDescription(description);
  return DEBIT_CARD.test(text) && !NOT_CARD.test(text);
}

/** GET /api/savings: um item por mes, do mais antigo para o mais recente. */
export type SavingsMonth = {
  month: string;
  income: number;
  expenses: number;
  /** Aplicado em investimentos no mes (inclui previdencia). */
  applied: number;
  /** Resgatado de investimentos no mes. */
  redeemed: number;
  /** applied - redeemed */
  saved: number;
  goal: number;
  /** saved >= goal */
  hit: boolean;
  /** Mes atual (ainda em andamento). */
  current: boolean;
};

/** GET /api/recurring: gastos que se repetem todo mes. */
export type RecurringExpense = {
  /** Descricao normalizada (chave). */
  key: string;
  description: string;
  group: GroupKey;
  /** Valor medio mensal (positivo). */
  average: number;
  lastAmount: number;
  lastDate: string;
  /** Em quantos dos ultimos meses apareceu. */
  months: number;
  accountId: string;
};
