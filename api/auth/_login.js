import { clientIp, consumeRateLimit, resetRateLimit } from "../_lib/rateLimit.js";
import { CLINIC_STATUSES_WITH_ACCESS, permissionsForRole } from "../_lib/roles.js";
import {
  bcrypt,
  createSessionToken,
  isValidEmail,
  json,
  normalizeEmail,
  prisma,
  publicUser,
  readBody,
  setSessionCookie
} from "./_utils.js";

const invalidCredentials = "E-mail ou senha inválidos.";

// Hash fixo para comparar mesmo quando o e-mail não existe: o tempo de resposta não revela contas.
const dummyHash = "$2b$12$3/Ydu5Y5yXElutu3h4u84u9VMJ2iGV.HEYkPCWeBhsodV.20Ih06.";

export default async function handler(req, res) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return json(res, 405, { error: "Método não permitido." });
  }

  try {
    const body = await readBody(req);
    const email = normalizeEmail(body.email);
    const password = String(body.password ?? "");

    if (!email || !password) {
      return json(res, 400, { error: "Informe e-mail e senha." });
    }

    if (!isValidEmail(email) || password.length > 128) {
      return json(res, 400, { error: invalidCredentials });
    }

    // 10 tentativas por e-mail e 30 por IP a cada 15 minutos.
    const [emailAllowed, ipAllowed] = await Promise.all([
      consumeRateLimit(`login:email:${email}`, 10, 15 * 60),
      consumeRateLimit(`login:ip:${clientIp(req)}`, 30, 15 * 60)
    ]);
    if (!emailAllowed || !ipAllowed) {
      return json(res, 429, { error: "Muitas tentativas de acesso. Aguarde 15 minutos e tente novamente." });
    }

    const user = await prisma.user.findUnique({
      where: { email },
      include: { clinic: { select: { id: true, name: true, tradeName: true, status: true, logoUrl: true } } }
    });
    const isPasswordValid = await bcrypt.compare(password, user?.password || dummyHash);

    if (!user || !user.password || !isPasswordValid) {
      return json(res, 401, { error: invalidCredentials });
    }

    if (user.status !== "ACTIVE") {
      return json(res, 403, { error: "Seu usuário está desativado. Fale com o administrador da clínica." });
    }

    const clinicBlocked = user.clinic && !CLINIC_STATUSES_WITH_ACCESS.has(user.clinic.status);
    if (!user.isPlatformAdmin && (!user.clinic || clinicBlocked)) {
      return json(res, 403, { error: "O acesso desta clínica está suspenso. Fale com o suporte do SteticSoft." });
    }

    await prisma.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });
    await resetRateLimit(`login:email:${email}`);

    setSessionCookie(res, createSessionToken(user));
    const permissions = user.clinic && !clinicBlocked ? permissionsForRole(user.role) : [];
    return json(res, 200, { user: publicUser(clinicBlocked ? { ...user, clinic: null } : user, permissions) });
  } catch (error) {
    console.error("[auth:login]", error?.code ?? "", error?.message ?? error);
    return json(res, 500, { error: "Não foi possível entrar. Tente novamente." });
  }
}
