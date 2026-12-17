import { prisma } from "../_prisma.js";
import {
  assertEmailAvailable,
  assertKeepsActiveAdmin,
  clinicPublicSelect,
  hashPassword,
  parseClinicData,
  parseNewUser,
  parseUserUpdate,
  serializeClinic,
  serializeUser,
  userPublicSelect,
  validatePassword
} from "../_lib/accounts.js";
import { writeAudit } from "../_lib/audit.js";
import { HttpError, getLastPathSegment, getQuery, handleError, json, methodNotAllowed, readBody } from "../_lib/http.js";
import { ROLE_LABELS } from "../_lib/roles.js";
import { requireClinicContext, requirePermission } from "../_lib/session.js";

// Gestão da própria clínica: usuários e configurações.
// Tudo é limitado ao clinicId da sessão; um administrador de clínica nunca alcança outra clínica.

function getAction(req) {
  if (typeof req.query?.action === "string") return req.query.action;
  return getLastPathSegment(req);
}

async function findClinicUser(ctx, userId) {
  const user = await prisma.user.findFirst({ where: { id: userId, clinicId: ctx.clinicId }, select: userPublicSelect });
  if (!user) throw new HttpError(404, "Usuário não encontrado nesta clínica.");
  return user;
}

async function listUsers(ctx, res) {
  const users = await prisma.user.findMany({
    where: { clinicId: ctx.clinicId },
    select: userPublicSelect,
    orderBy: [{ status: "asc" }, { name: "asc" }]
  });
  return json(res, 200, { users: users.map(serializeUser) });
}

async function createUser(ctx, req, res) {
  const input = parseNewUser(await readBody(req));
  await assertEmailAvailable(input.email);

  const user = await prisma.user.create({
    data: {
      name: input.name,
      email: input.email,
      role: input.role,
      password: await hashPassword(input.password),
      clinicId: ctx.clinicId
    },
    select: userPublicSelect
  });

  await writeAudit(ctx, {
    clinicId: ctx.clinicId,
    action: "user.create",
    entityType: "user",
    entityId: user.id,
    summary: `Usuário ${user.email} criado como ${ROLE_LABELS[user.role]}`
  });
  return json(res, 201, { user: serializeUser(user) });
}

async function updateUser(ctx, req, res) {
  const userId = getQuery(req, "id");
  const current = await findClinicUser(ctx, userId);
  const changes = parseUserUpdate(await readBody(req));

  if (userId === ctx.userId && (changes.status === "INACTIVE" || (changes.role && changes.role !== current.role))) {
    throw new HttpError(409, "Você não pode desativar nem alterar a função do seu próprio usuário.");
  }

  await assertKeepsActiveAdmin(ctx.clinicId, userId, changes.role ?? current.role, changes.status ?? current.status);

  const data = { ...changes };
  // Desativar ou trocar a função encerra as sessões abertas do usuário.
  if ((changes.status && changes.status !== current.status) || (changes.role && changes.role !== current.role)) {
    data.sessionVersion = { increment: 1 };
  }

  const result = await prisma.user.updateMany({ where: { id: userId, clinicId: ctx.clinicId }, data });
  if (result.count === 0) throw new HttpError(404, "Usuário não encontrado nesta clínica.");
  const user = await findClinicUser(ctx, userId);

  const described = [];
  if (changes.role && changes.role !== current.role) described.push(`função: ${ROLE_LABELS[current.role] ?? current.role} → ${ROLE_LABELS[changes.role]}`);
  if (changes.status && changes.status !== current.status) described.push(changes.status === "ACTIVE" ? "reativado" : "desativado");
  if (changes.name && changes.name !== current.name) described.push("nome alterado");

  if (described.length) {
    await writeAudit(ctx, {
      clinicId: ctx.clinicId,
      action: "user.update",
      entityType: "user",
      entityId: userId,
      summary: `Usuário ${user.email}: ${described.join(", ")}`
    });
  }
  return json(res, 200, { user: serializeUser(user) });
}

async function resetUserPassword(ctx, req, res) {
  const userId = getQuery(req, "id");
  const user = await findClinicUser(ctx, userId);
  const body = await readBody(req);
  const password = validatePassword(body.password);

  await prisma.user.updateMany({
    where: { id: userId, clinicId: ctx.clinicId },
    data: { password: await hashPassword(password), sessionVersion: { increment: 1 } }
  });

  await writeAudit(ctx, {
    clinicId: ctx.clinicId,
    action: "user.password_reset",
    entityType: "user",
    entityId: userId,
    summary: `Senha de ${user.email} redefinida pelo administrador`
  });
  return json(res, 200, { ok: true });
}

async function getSettings(ctx, res) {
  const clinic = await prisma.clinic.findUnique({ where: { id: ctx.clinicId }, select: clinicPublicSelect });
  return json(res, 200, { clinic: serializeClinic(clinic) });
}

async function updateSettings(ctx, req, res) {
  const data = parseClinicData(await readBody(req));
  const clinic = await prisma.clinic.update({ where: { id: ctx.clinicId }, data, select: clinicPublicSelect });

  await writeAudit(ctx, {
    clinicId: ctx.clinicId,
    action: "clinic.update",
    entityType: "clinic",
    entityId: ctx.clinicId,
    summary: "Dados cadastrais da clínica atualizados"
  });
  return json(res, 200, { clinic: serializeClinic(clinic) });
}

async function listAudit(ctx, res) {
  const logs = await prisma.auditLog.findMany({
    where: { clinicId: ctx.clinicId },
    orderBy: { createdAt: "desc" },
    take: 100,
    select: { id: true, action: true, summary: true, actorEmail: true, createdAt: true }
  });
  return json(res, 200, { logs: logs.map((log) => ({ ...log, createdAt: log.createdAt.toISOString() })) });
}

export default async function handler(req, res) {
  try {
    const ctx = await requireClinicContext(req, res);
    if (!ctx) return;

    const action = getAction(req);

    if (action === "users") {
      if (!requirePermission(ctx, res, "users:manage")) return;
      if (req.method === "GET") return await listUsers(ctx, res);
      if (req.method === "POST") return await createUser(ctx, req, res);
      return methodNotAllowed(res, ["GET", "POST"]);
    }

    if (action === "user") {
      if (!requirePermission(ctx, res, "users:manage")) return;
      if (req.method === "PUT") return await updateUser(ctx, req, res);
      return methodNotAllowed(res, ["PUT"]);
    }

    if (action === "user-password") {
      if (!requirePermission(ctx, res, "users:manage")) return;
      if (req.method === "POST") return await resetUserPassword(ctx, req, res);
      return methodNotAllowed(res, ["POST"]);
    }

    if (action === "settings") {
      if (!requirePermission(ctx, res, "settings:manage")) return;
      if (req.method === "GET") return await getSettings(ctx, res);
      if (req.method === "PUT") return await updateSettings(ctx, req, res);
      return methodNotAllowed(res, ["GET", "PUT"]);
    }

    if (action === "audit") {
      if (!requirePermission(ctx, res, "settings:manage")) return;
      if (req.method === "GET") return await listAudit(ctx, res);
      return methodNotAllowed(res, ["GET"]);
    }

    return json(res, 404, { error: "Rota não encontrada." });
  } catch (error) {
    if (error instanceof HttpError) {
      return json(res, error.status, { error: error.message, ...(error.fields ? { fields: error.fields } : {}) });
    }
    return handleError(res, error, "team", "Não foi possível concluir a operação. Tente novamente.");
  }
}
