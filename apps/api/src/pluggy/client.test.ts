import { describe, expect, it, vi } from "vitest";
import { PluggyClient, PluggyError } from "./client.js";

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

  it("percorre todas as paginas de transacoes", async () => {
    const { client } = makeClient((url) => {
      if (url.pathname === "/auth") return json({ apiKey: "k" });
      const page = Number(url.searchParams.get("page"));
      return json({ total: 2, totalPages: 2, page, results: [{ id: `t${page}` }] });
    });
    const txs = await client.listTransactions("acc-1");
    expect(txs.map((t) => t.id)).toEqual(["t1", "t2"]);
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
