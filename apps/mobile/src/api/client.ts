import type { ApiSettings } from "./settings";

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status?: number,
  ) {
    super(message);
  }
}

const TIMEOUT_MS = 20_000;

/** Chamada autenticada a API. Erros viram ApiError com mensagem em portugues. */
export async function apiFetch<T>(
  settings: ApiSettings,
  path: string,
  init: { method?: string; body?: unknown } = {},
): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  let response: Response;
  try {
    response = await fetch(`${settings.url}${path}`, {
      method: init.method ?? "GET",
      headers: {
        authorization: `Bearer ${settings.token}`,
        ...(init.body !== undefined ? { "content-type": "application/json" } : {}),
      },
      body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
      signal: controller.signal,
    });
  } catch {
    throw new ApiError(
      "Nao consegui falar com a API. Confira se o PC esta ligado, com a API rodando e o Tailscale conectado.",
    );
  } finally {
    clearTimeout(timer);
  }

  if (response.status === 401) throw new ApiError("Token recusado pela API. Configure o app de novo.", 401);
  if (!response.ok) {
    const body = (await response.json().catch(() => ({}))) as { error?: string };
    throw new ApiError(body.error ?? `A API respondeu ${response.status}.`, response.status);
  }
  if (response.status === 204) return undefined as T;
  return (await response.json()) as T;
}
