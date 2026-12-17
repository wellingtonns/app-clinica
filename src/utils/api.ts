// Cliente HTTP único para as rotas /api: trata erro, mensagens por campo e sessão expirada.

export class ApiError extends Error {
  status: number;
  fields: Record<string, string>;

  constructor(status: number, message: string, fields: Record<string, string> = {}) {
    super(message);
    this.status = status;
    this.fields = fields;
  }
}

type RequestOptions = {
  method?: "GET" | "POST" | "PUT" | "DELETE";
  body?: unknown;
};

export async function apiRequest<T>(url: string, { method = "GET", body }: RequestOptions = {}): Promise<T> {
  let response: Response;
  try {
    response = await fetch(url, {
      method,
      cache: "no-store",
      headers: body === undefined ? undefined : { "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body)
    });
  } catch {
    throw new ApiError(0, "Sem conexão com o servidor. Verifique sua internet e tente novamente.");
  }

  const payload = (await response.json().catch(() => null)) as (T & { error?: string; fields?: Record<string, string> }) | null;

  if (!response.ok) {
    const fallback =
      response.status === 401
        ? "Sua sessão expirou. Entre novamente."
        : response.status === 403
          ? "Você não tem permissão para esta ação."
          : "Não foi possível concluir a operação. Tente novamente.";
    throw new ApiError(response.status, payload?.error || fallback, payload?.fields ?? {});
  }

  return payload as T;
}

export function errorMessage(error: unknown, fallback = "Não foi possível concluir a operação. Tente novamente.") {
  return error instanceof Error && error.message ? error.message : fallback;
}
