import { get, put } from "@vercel/blob";
import { Readable } from "node:stream";
import { requireClinicContext } from "../_lib/session.js";

// Arquivos gravados antes do multi-clínica ficaram em patients/... e pertencem à clínica principal.
const legacyClinicId = "clinic_principal";

const allowedFolders = new Set(["anamneses", "contracts", "procedures", "patient-files"]);
const maxUploadSizeBytes = 3 * 1024 * 1024;

// Só tipos usados pela ficha do paciente. HTML/SVG/JS ficam de fora: servidos no domínio do app,
// executariam script com a sessão de quem abrisse o arquivo (XSS armazenado).
const allowedMimeTypes = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
  "image/heic",
  "image/heif",
  "application/pdf",
  "text/plain",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
]);
const inlineMimeTypes = new Set(["image/jpeg", "image/png", "image/webp", "image/gif", "application/pdf"]);

function json(res, status, payload) {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json");
  res.setHeader("Cache-Control", "no-store, max-age=0");
  res.end(JSON.stringify(payload));
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    if (req.body) {
      resolve(typeof req.body === "string" ? JSON.parse(req.body) : req.body);
      return;
    }

    let raw = "";
    req.on("data", (chunk) => {
      raw += chunk;
    });
    req.on("end", () => {
      try {
        resolve(raw ? JSON.parse(raw) : {});
      } catch (error) {
        reject(error);
      }
    });
    req.on("error", reject);
  });
}

function getQuery(req, key) {
  if (typeof req.query?.[key] === "string") return req.query[key];
  const params = new URL(req.url, "http://localhost").searchParams;
  return params.get(key) ?? "";
}

function getAction(req) {
  if (typeof req.query?.action === "string") return req.query.action;
  const parts = new URL(req.url, "http://localhost").pathname.split("/").filter(Boolean);
  return parts[parts.length - 1] ?? "";
}

function sanitizePathPart(value, fallback) {
  return (
    String(value || fallback)
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-zA-Z0-9._-]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 120) || fallback
  );
}

function parseDataUrl(dataUrl) {
  const match = String(dataUrl || "").match(/^data:([^;,]+)?(;base64)?,(.*)$/);
  if (!match) return null;

  const isBase64 = Boolean(match[2]);
  const rawData = match[3] ?? "";
  const buffer = isBase64 ? Buffer.from(rawData, "base64") : Buffer.from(decodeURIComponent(rawData));

  return {
    mimeType: match[1] || "application/octet-stream",
    buffer
  };
}

function pipeBody(body, res) {
  if (!body) {
    res.end();
    return;
  }

  if (typeof body.pipe === "function") {
    body.pipe(res);
    return;
  }

  if (typeof body.getReader === "function") {
    Readable.fromWeb(body).pipe(res);
    return;
  }

  res.end(body);
}

async function uploadFile(req, res, ctx) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return json(res, 405, { error: "Método não permitido." });
  }

  if (!process.env.BLOB_READ_WRITE_TOKEN) {
    return json(res, 500, { error: "Blob não configurado. Conecte o store e configure BLOB_READ_WRITE_TOKEN." });
  }

  if (!ctx.can("clinical:write")) return json(res, 403, { error: "Você não tem permissão para enviar arquivos." });

  const body = await readBody(req);
  // O isolamento vem do prefixo clinics/<clinicId>/; o paciente pode ainda não estar salvo (cadastro novo).
  const clinicId = ctx.clinicId;
  const parsed = parseDataUrl(body.dataUrl);
  const fileName = sanitizePathPart(body.fileName, "arquivo");
  const patientId = sanitizePathPart(body.patientId, "sem-paciente");
  const folder = allowedFolders.has(body.folder) ? body.folder : "patient-files";

  if (!parsed) return json(res, 400, { error: "Arquivo inválido." });
  if (parsed.buffer.byteLength > maxUploadSizeBytes) {
    return json(res, 413, { error: "Arquivo maior que 3 MB. Reduza o tamanho antes de enviar." });
  }

  const contentType = String(body.mimeType || parsed.mimeType || "").toLowerCase().split(";")[0].trim();
  if (!allowedMimeTypes.has(contentType)) {
    return json(res, 415, { error: "Tipo de arquivo não permitido. Envie imagem, PDF, TXT ou DOC/DOCX." });
  }

  const pathname = `clinics/${sanitizePathPart(clinicId, "sem-clinica")}/patients/${patientId}/${folder}/${Date.now()}-${fileName}`;
  const blob = await put(pathname, parsed.buffer, {
    access: "private",
    addRandomSuffix: true,
    contentType,
    cacheControlMaxAge: 60 * 60 * 24 * 30
  });

  const fileUrl = `/api/blob/file?pathname=${encodeURIComponent(blob.pathname)}`;

  return json(res, 201, {
    id: `blob-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    fileName: body.fileName || fileName,
    mimeType: contentType,
    dataUrl: fileUrl,
    uploadedAt: new Date().toISOString(),
    description: String(body.description ?? ""),
    blobPathname: blob.pathname,
    blobUrl: blob.url,
    blobDownloadUrl: `${fileUrl}&download=1`,
    storageProvider: "vercel-blob"
  });
}

function belongsToClinic(pathname, clinicId) {
  if (pathname.includes("..")) return false;
  if (pathname.startsWith(`clinics/${clinicId}/`)) return true;
  return clinicId === legacyClinicId && pathname.startsWith("patients/");
}

async function readFile(req, res, ctx) {
  if (req.method !== "GET" && req.method !== "HEAD") {
    res.setHeader("Allow", "GET, HEAD");
    return json(res, 405, { error: "Método não permitido." });
  }

  const pathname = getQuery(req, "pathname");
  if (!ctx.can("clinical:read")) return json(res, 403, { error: "Você não tem permissão para ver arquivos." });
  if (!pathname) return json(res, 400, { error: "Arquivo não informado." });
  // Mesmo status de "não encontrado" para arquivo de outra clínica: não revela que ele existe.
  if (!belongsToClinic(pathname, ctx.clinicId)) return json(res, 404, { error: "Arquivo não encontrado." });

  const blob = await get(pathname, { access: "private" });
  if (!blob) return json(res, 404, { error: "Arquivo não encontrado." });

  const storedType = String(blob.contentType || "").toLowerCase().split(";")[0].trim();
  // Tipos fora da lista são sempre baixados, nunca renderizados no navegador.
  const canRenderInline = inlineMimeTypes.has(storedType) && !getQuery(req, "download");
  const contentType = canRenderInline ? storedType : "application/octet-stream";
  const disposition = canRenderInline
    ? "inline"
    : `attachment; filename="${encodeURIComponent(pathname.split("/").pop() || "arquivo")}"`;

  res.statusCode = 200;
  res.setHeader("Content-Type", contentType);
  res.setHeader("Content-Disposition", disposition);
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Content-Security-Policy", "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; sandbox");
  res.setHeader("Cache-Control", "private, max-age=300");
  if (blob.etag) res.setHeader("ETag", blob.etag);
  if (blob.size) res.setHeader("Content-Length", String(blob.size));

  if (req.method === "HEAD") {
    res.end();
    return;
  }

  pipeBody(blob.body, res);
}

export default async function handler(req, res) {
  try {
    const ctx = await requireClinicContext(req, res);
    if (!ctx) return;

    const action = getAction(req);
    if (action === "upload") return await uploadFile(req, res, ctx);
    if (action === "file") return await readFile(req, res, ctx);

    return json(res, 404, { error: "Rota não encontrada." });
  } catch (error) {
    console.error(error);
    return json(res, 500, { error: "Não foi possível processar o arquivo." });
  }
}
