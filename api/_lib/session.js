import { prisma } from "../_prisma.js";
import { getSessionToken, verifySessionToken } from "../auth/_utils.js";
import { CLINIC_STATUSES_WITH_ACCESS, hasPermission, permissionsForRole } from "./roles.js";
import { json } from "./http.js";

const sessionUserSelect = {
  id: true,
  name: true,
  email: true,
  role: true,
  status: true,
  isPlatformAdmin: true,
  sessionVersion: true,
  clinicId: true,
  clinic: { select: { id: true, name: true, tradeName: true, status: true, logoUrl: true } }
};

// Lê o usuário da sessão direto do banco a cada requisição: desativação, troca de papel
// ou suspensão da clínica passam a valer imediatamente, sem esperar o token expirar.
export async function loadSessionUser(req) {
  const payload = verifySessionToken(getSessionToken(req));
  if (!payload?.sub) return null;

  const user = await prisma.user.findUnique({ where: { id: String(payload.sub) }, select: sessionUserSelect });
  if (!user || user.status !== "ACTIVE") return null;
  if ((payload.sv ?? 0) !== user.sessionVersion) return null;

  return user;
}

export function clinicHasAccess(clinic) {
  return Boolean(clinic && CLINIC_STATUSES_WITH_ACCESS.has(clinic.status));
}

export function buildContext(user) {
  return {
    user,
    userId: user.id,
    clinicId: user.clinicId,
    role: user.role,
    isPlatformAdmin: user.isPlatformAdmin,
    permissions: user.clinicId ? permissionsForRole(user.role) : [],
    can(permission) {
      return Boolean(user.clinicId) && hasPermission(user.role, permission);
    }
  };
}

// Exige sessão válida de um usuário vinculado a uma clínica com acesso liberado.
// O clinicId vem sempre do usuário autenticado, nunca da requisição.
export async function requireClinicContext(req, res) {
  const user = await loadSessionUser(req);
  if (!user) {
    json(res, 401, { error: "Sessão expirada. Entre novamente." });
    return null;
  }

  if (!user.clinicId || !user.clinic) {
    json(res, 403, { error: "Seu usuário não está vinculado a uma clínica." });
    return null;
  }

  if (!clinicHasAccess(user.clinic)) {
    json(res, 403, { error: "O acesso desta clínica está suspenso. Fale com o suporte do SteticSoft." });
    return null;
  }

  return buildContext(user);
}

export async function requirePlatformAdmin(req, res) {
  const user = await loadSessionUser(req);
  if (!user) {
    json(res, 401, { error: "Sessão expirada. Entre novamente." });
    return null;
  }

  if (!user.isPlatformAdmin) {
    json(res, 403, { error: "Acesso restrito ao administrador da plataforma." });
    return null;
  }

  return buildContext(user);
}

export function requirePermission(ctx, res, permission) {
  if (ctx.can(permission)) return true;
  json(res, 403, { error: "Você não tem permissão para esta ação." });
  return false;
}
