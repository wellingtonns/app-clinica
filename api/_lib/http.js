// Utilitários HTTP compartilhados pelas funções da API.

const maxJsonBodyBytes = 6 * 1024 * 1024;

export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

export function json(res, status, payload) {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store, max-age=0");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.end(JSON.stringify(payload));
}

function parseJson(raw) {
  try {
    return raw ? JSON.parse(raw) : {};
  } catch {
    throw new HttpError(400, "Dados enviados em formato inválido.");
  }
}

export function readBody(req) {
  return new Promise((resolve, reject) => {
    if (req.body !== undefined && req.body !== null) {
      try {
        const body = typeof req.body === "string" ? parseJson(req.body) : req.body;
        resolve(body && typeof body === "object" ? body : {});
      } catch (error) {
        reject(error);
      }
      return;
    }

    let raw = "";
    let size = 0;
    req.on("data", (chunk) => {
      size += chunk.length;
      if (size > maxJsonBodyBytes) {
        reject(new HttpError(413, "Conteúdo enviado é grande demais."));
        req.destroy();
        return;
      }
      raw += chunk;
    });
    req.on("end", () => {
      try {
        const body = parseJson(raw);
        resolve(body && typeof body === "object" ? body : {});
      } catch (error) {
        reject(error);
      }
    });
    req.on("error", reject);
  });
}

export function getQuery(req, key) {
  if (typeof req.query?.[key] === "string") return req.query[key];
  const params = new URL(req.url, "http://localhost").searchParams;
  return params.get(key) ?? "";
}

export function getLastPathSegment(req, offsetFromEnd = 0) {
  const parts = new URL(req.url, "http://localhost").pathname.split("/").filter(Boolean);
  return parts[parts.length - 1 - offsetFromEnd] ?? "";
}

export function methodNotAllowed(res, allowed) {
  res.setHeader("Allow", allowed.join(", "));
  return json(res, 405, { error: "Método não permitido." });
}

// Resposta padrão para erros inesperados: detalhe técnico só no log do servidor.
export function handleError(res, error, context, fallbackMessage) {
  if (error instanceof HttpError) {
    return json(res, error.status, { error: error.message, ...(error.fields ? { fields: error.fields } : {}) });
  }

  // Violação de unicidade que escapou da checagem prévia (duas requisições ao mesmo tempo).
  if (error?.code === "P2002") {
    return json(res, 409, { error: "Já existe um registro com estes dados." });
  }

  console.error(`[${context}]`, error?.code ?? "", error?.message ?? error);
  return json(res, 500, { error: fallbackMessage });
}
