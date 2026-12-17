import { prisma } from "./_prisma.js";

function json(res, status, payload) {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json");
  res.setHeader("Cache-Control", "no-store, max-age=0");
  res.end(JSON.stringify(payload));
}

// Rota pública: responde só se o banco está acessível, sem contagens nem detalhes de erro.
export default async function handler(_req, res) {
  try {
    await prisma.$queryRaw`SELECT 1`;
    return json(res, 200, { ok: true });
  } catch (error) {
    console.error(error);
    return json(res, 503, { ok: false });
  }
}
