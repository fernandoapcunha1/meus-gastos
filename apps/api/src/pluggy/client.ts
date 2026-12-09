import type {
  PluggyAccount,
  PluggyBill,
  PluggyCursorPage,
  PluggyInvestment,
  PluggyItem,
  PluggyPage,
  PluggyTransaction,
} from "./types.js";

const BASE_URL = "https://api.pluggy.ai";
// A apiKey da Pluggy vale 2h; renovamos antes para evitar corrida no vencimento.
const KEY_TTL_MS = 110 * 60 * 1000;

export type PluggyClientOptions = {
  clientId: string;
  clientSecret: string;
  baseUrl?: string;
  fetchImpl?: typeof fetch;
  now?: () => number;
};

export class PluggyError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
    this.name = "PluggyError";
  }
}

export class PluggyClient {
  private readonly baseUrl: string;
  private readonly fetchImpl: typeof fetch;
  private readonly now: () => number;
  private apiKey?: { value: string; expiresAt: number };
  private inflightAuth?: Promise<string>;

  constructor(private readonly options: PluggyClientOptions) {
    this.baseUrl = options.baseUrl ?? BASE_URL;
    this.fetchImpl = options.fetchImpl ?? fetch;
    this.now = options.now ?? Date.now;
  }

  async getItem(itemId: string): Promise<PluggyItem> {
    return this.request<PluggyItem>(`/items/${encodeURIComponent(itemId)}`);
  }

  async listAccounts(itemId: string): Promise<PluggyAccount[]> {
    const page = await this.request<PluggyPage<PluggyAccount>>("/accounts", {
      itemId,
    });
    return page.results;
  }

  /**
   * Busca todas as transacoes de uma conta no periodo informado (datas yyyy-mm-dd).
   * O v1 (GET /transactions com page/pageSize) foi descontinuado pela Pluggy.
   */
  async listTransactions(
    accountId: string,
    range: { from?: string; to?: string } = {},
  ): Promise<PluggyTransaction[]> {
    return this.listByCursor<PluggyTransaction>("/v2/transactions", {
      accountId,
      dateFrom: range.from,
      dateTo: range.to,
    });
  }

  /** Investimentos de um item (inclusive os ja resgatados, com saldo zero). */
  async listInvestments(itemId: string): Promise<PluggyInvestment[]> {
    return this.listByCursor<PluggyInvestment>("/v2/investments", { itemId });
  }

  /** Faturas fechadas de um cartao. O /v2/bills nao esta liberado no plano; usa o v1 paginado. */
  async listBills(accountId: string): Promise<PluggyBill[]> {
    const all: PluggyBill[] = [];
    let page = 1;
    let totalPages = 1;
    do {
      const data = await this.request<PluggyPage<PluggyBill>>("/bills", {
        accountId,
        page: String(page),
      });
      all.push(...data.results);
      totalPages = data.totalPages ?? 1;
      page += 1;
    } while (page <= totalPages);
    return all;
  }

  /** Endpoints /v2 paginados por cursor: segue `next` ate vir null. */
  private async listByCursor<T>(
    path: string,
    query: Record<string, string | undefined>,
  ): Promise<T[]> {
    const all: T[] = [];
    let after: string | undefined;
    do {
      const data = await this.request<PluggyCursorPage<T>>(path, { ...query, after });
      all.push(...data.results);
      // `after` e opaco: so extraimos do `next` devolvido, sem montar nem decodificar.
      after = data.next
        ? (new URLSearchParams(data.next).get("after") ?? undefined)
        : undefined;
    } while (after);
    return all;
  }

  private async getApiKey(): Promise<string> {
    if (this.apiKey && this.apiKey.expiresAt > this.now()) {
      return this.apiKey.value;
    }
    // Evita autenticacoes paralelas quando varias chamadas chegam juntas.
    this.inflightAuth ??= this.authenticate().finally(() => {
      this.inflightAuth = undefined;
    });
    return this.inflightAuth;
  }

  private async authenticate(): Promise<string> {
    const response = await this.fetchImpl(`${this.baseUrl}/auth`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        clientId: this.options.clientId,
        clientSecret: this.options.clientSecret,
      }),
    });
    if (!response.ok) {
      throw new PluggyError(
        "Falha ao autenticar na Pluggy. Verifique CLIENT_ID e CLIENT_SECRET.",
        response.status,
      );
    }
    const { apiKey } = (await response.json()) as { apiKey: string };
    this.apiKey = { value: apiKey, expiresAt: this.now() + KEY_TTL_MS };
    return apiKey;
  }

  private async request<T>(
    path: string,
    query: Record<string, string | undefined> = {},
  ): Promise<T> {
    const url = new URL(`${this.baseUrl}${path}`);
    for (const [key, value] of Object.entries(query)) {
      if (value !== undefined) url.searchParams.set(key, value);
    }

    const send = async () =>
      this.fetchImpl(url, {
        headers: { "X-API-KEY": await this.getApiKey() },
      });

    let response = await send();
    if (response.status === 401 || response.status === 403) {
      // Chave possivelmente expirada: renova uma vez e tenta de novo.
      this.apiKey = undefined;
      response = await send();
    }
    if (!response.ok) {
      // Nao incluimos o corpo da resposta na mensagem para nao vazar dados financeiros em logs.
      throw new PluggyError(
        `Pluggy respondeu ${response.status} em ${path}`,
        response.status,
      );
    }
    return (await response.json()) as T;
  }
}
