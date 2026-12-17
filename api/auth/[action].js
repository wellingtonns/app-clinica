import { json } from "./_utils.js";
import forgotPassword from "./_forgot-password.js";
import login from "./_login.js";
import logout from "./_logout.js";
import me from "./_me.js";
import register from "./_register.js";
import resetPassword from "./_reset-password.js";

// Uma função só para todas as rotas de /api/auth: o plano Hobby da Vercel aceita no máximo 12 funções.
const handlers = {
  "forgot-password": forgotPassword,
  login,
  logout,
  me,
  register,
  "reset-password": resetPassword
};

function getAction(req) {
  if (typeof req.query?.action === "string") return req.query.action;
  const parts = new URL(req.url, "http://localhost").pathname.split("/").filter(Boolean);
  return parts[parts.length - 1] ?? "";
}

export default async function handler(req, res) {
  const action = getAction(req);
  const routeHandler = Object.hasOwn(handlers, action) ? handlers[action] : null;
  if (!routeHandler) return json(res, 404, { error: "Rota não encontrada." });
  return routeHandler(req, res);
}
