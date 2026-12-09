import { describe, expect, it, vi } from "vitest";
import { PluggyClient, PluggyError } from "@meus-gastos/core";
import { detectInstitution } from "@meus-gastos/core";
import type { PluggyAccount } from "@meus-gastos/core";

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

function makeClient(handler: (url: URL, init?: RequestInit) => Response) {
  const fetchImpl = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) =>
    handler(new URL(input.toString()), init),
  );
  const client = new PluggyClient({
    clientId: "id",
    clientSecret: "secret",
    fetchImpl: fetchImpl as unknown as typeof fetch,
  });
  return { client, fetchImpl };
}

describe("PluggyClient", () => {
  it("autentica uma vez e reutiliza a apiKey", async () => {
    const { client, fetchImpl } = makeClient((url) =>
      url.pathname === "/auth" ? json({ apiKey: "k1" }) : json({ results: [] }),
    );
    await client.listAccounts("item-1");
    await client.listAccounts("item-1");
    const authCalls = fetchImpl.mock.calls.filter(([u]) => u.toString().endsWith("/auth"));
    expect(authCalls).toHaveLength(1);
  });

  it("percorre todas as paginas de transacoes seguindo o cursor do v2", async () => {
    const seen: URL[] = [];
    const { client } = makeClient((url) => {
      if (url.pathname === "/auth") return json({ apiKey: "k" });
      seen.push(url);
      expect(url.pathname).toBe("/v2/transactions");
      return url.searchParams.get("after") === "c+1="
        ? json({ results: [{ id: "t2" }], next: null })
        : json({ results: [{ id: "t1" }], next: "?accountId=acc-1&after=c%2B1%3D" });
    });
    const txs = await client.listTransactions("acc-1", { from: "2026-01-01", to: "2026-01-31" });
    expect(txs.map((t) => t.id)).toEqual(["t1", "t2"]);
    expect(seen[0].searchParams.get("dateFrom")).toBe("2026-01-01");
    expect(seen[0].searchParams.get("dateTo")).toBe("2026-01-31");
    expect(seen[0].searchParams.has("page")).toBe(false);
    expect(seen[0].searchParams.has("after")).toBe(false);
  });

  it("renova a apiKey ao receber 401 e tenta novamente", async () => {
    let authCount = 0;
    const { client } = makeClient((url, init) => {
      if (url.pathname === "/auth") return json({ apiKey: `k${++authCount}` });
      const key = (init?.headers as Record<string, string>)["X-API-KEY"];
      return key === "k1" ? json({}, 401) : json({ results: [{ id: "a" }] });
    });
    const accounts = await client.listAccounts("item-1");
    expect(accounts).toHaveLength(1);
    expect(authCount).toBe(2);
  });

  it("lanca PluggyError sem vazar o corpo da resposta", async () => {
    const { client } = makeClient((url) =>
      url.pathname === "/auth" ? json({ apiKey: "k" }) : json({ secret: "dado" }, 500),
    );
    await expect(client.getItem("x")).rejects.toThrow(PluggyError);
    await expect(client.getItem("x")).rejects.not.toThrow(/dado/);
  });
});

describe("detectInstitution", () => {
  const acc = (name: string, marketingName?: string) =>
    ({ id: "x", itemId: "i", type: "BANK", name, marketingName, balance: 0, currencyCode: "BRL" }) as PluggyAccount;
  it("identifica pelo nome das contas", () => {
    expect(detectInstitution([acc("Banco Bradesco"), acc("VISA SIGNATURE")])).toBe("Bradesco");
    expect(detectInstitution([acc("Nu Pagamentos S.A. - Instituicao de Pagamento"), acc("platinum")])).toBe("Nubank");
  });
  it("reconhece Santander e 99Pay", () => {
    expect(detectInstitution([acc("BANCO SANTANDER (BRASIL) S.A."), acc("SANTANDER FREE")])).toBe("Santander");
    expect(detectInstitution([acc("99PAY IP S.A.")])).toBe("99Pay");
  });
  it("banco fora da lista: usa o nome da conta corrente, nunca o conector", () => {
    expect(detectInstitution([acc("BANCO EXEMPLO S.A.")])).toBe("Exemplo");
    expect(detectInstitution([acc("Fintech Qualquer Ltda")])).toBe("Fintech Qualquer");
    expect(detectInstitution([])).toBeNull();
  });
});
