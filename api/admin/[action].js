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
  userPublicSelect
} from "../_lib/accounts.js";
import { writeAudit } from "../_lib/audit.js";
import { HttpError, getLastPathSegment, getQuery, handleError, json, methodNotAllowed, readBody } from "../_lib/http.js";
import { CLINIC_STATUSES, CLINIC_STATUSES_WITH_ACCESS, ROLE_LABELS, isClinicStatus } from "../_lib/roles.js";
import { requirePlatformAdmin } from "../_lib/session.js";
import { cleanText } from "../_lib/validation.js";

// Administração global do SteticSoft. Só usuários com isPlatformAdmin = true.
// Por minimização de dados (LGPD), o admin global vê contagens da clínica, nunca dados de pacientes.

const STATUS_LABELS = {
  TRIAL: "Em teste",
  ACTIVE: "Ativa",
  SUSPENDED: "Suspensa",
  INACTIVE: "Inativa",
  CANCELED: "Cancelada"
};

function getAction(req) {
  if (typeof req.query?.action === "string") return req.query.action;
  return getLastPathSegment(req);
}

function monthKey(date) {
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`;
}

async function getStats(res) {
  const now = new Date();
  const thirtyDaysAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
  const sixMonthsAgo = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 5, 1));

  const [byStatus, totalUsers, activeUsers30d, totalPatients, totalAppointments, newClinics30d, recentClinics] = await Promise.all([
    prisma.clinic.groupBy({ by: ["status"], _count: { _all: true } }),
    prisma.user.count({ where: { clinicId: { not: null } } }),
    prisma.user.count({ where: { clinicId: { not: null }, lastLoginAt: { gte: thirtyDaysAgo } } }),
    prisma.patient.count(),
    prisma.appointment.count(),
    prisma.clinic.count({ where: { createdAt: { gte: thirtyDaysAgo } } }),
    prisma.clinic.findMany({ where: { createdAt: { gte: sixMonthsAgo } }, select: { createdAt: true } })
  ]);

  const clinicsByStatus = Object.fromEntries(CLINIC_STATUSES.map((status) => [status, 0]));
  for (const row of byStatus) clinicsByStatus[row.status] = row._count._all;

  const growth = [];
  for (let offset = 5; offset >= 0; offset -= 1) {
    const date = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - offset, 1));
    growth.push({ month: monthKey(date), newClinics: 0 });
  }
  for (const clinic of recentClinics) {
    const entry = growth.find((item) => item.month === monthKey(clinic.createdAt));
    if (entry) entry.newClinics += 1;
  }

  return json(res, 200, {
    totalClinics: Object.values(clinicsByStatus).reduce((sum, value) => sum + value, 0),
    clinicsByStatus,
    totalUsers,
    activeUsers30d,
    totalPatients,
    totalAppointments,
    newClinics30d,
    growth
  });
}

async function listClinics(req, res) {
  const query = cleanText(getQuery(req, "q"), 100);
  const status = getQuery(req, "status");
  const page = Math.max(1, Number.parseInt(getQuery(req, "page") || "1", 10) || 1);
  const pageSize = Math.min(100, Math.max(5, Number.parseInt(getQuery(req, "pageSize") || "20", 10) || 20));

  const where = {};
  if (status && isClinicStatus(status)) where.status = status;
  if (query) {
    const digits = query.replace(/\D/g, "");
    where.OR = [
      { name: { contains: query, mode: "insensitive" } },
      { tradeName: { contains: query, mode: "insensitive" } },
      { email: { contains: query, mode: "insensitive" } },
      { city: { contains: query, mode: "insensitive" } },
      ...(digits.length >= 3 ? [{ document: { contains: digits } }] : [])
    ];
  }

  const [total, clinics] = await Promise.all([
    prisma.clinic.count({ where }),
    prisma.clinic.findMany({
      where,
      select: { ...clinicPublicSelect, _count: { select: { users: true, patients: true } } },
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * pageSize,
      take: pageSize
    })
  ]);

  return json(res, 200, {
    total,
    page,
    pageSize,
    clinics: clinics.map(({ _count, ...clinic }) => ({
      ...serializeClinic(clinic),
      usersCount: _count.users,
      patientsCount: _count.patients
    }))
  });
}

function parseTrialDays(value) {
  const days = Number.parseInt(String(value ?? "14"), 10);
  if (!Number.isInteger(days) || days < 1 || days > 365) {
    throw new HttpError(400, "O período de teste deve ficar entre 1 e 365 dias.");
  }
  return days;
}

// Cria clínica + administrador da clínica numa transação: ou cria os dois, ou nenhum.
async function createClinic(ctx, req, res) {
  const body = await readBody(req);
  const clinicData = parseClinicData(body.clinic);
  const admin = parseNewUser({ ...body.admin, role: "CLINIC_ADMIN" });
  const status = body.settings?.status === "ACTIVE" ? "ACTIVE" : "TRIAL";
  const trialEndsAt = status === "TRIAL" ? new Date(Date.now() + parseTrialDays(body.settings?.trialDays) * 86_400_000) : null;

  await assertEmailAvailable(admin.email);
  const passwordHash = await hashPassword(admin.password);

  const result = await prisma.$transaction(async (tx) => {
    const clinic = await tx.clinic.create({ data: { ...clinicData, status, trialEndsAt }, select: clinicPublicSelect });
    const user = await tx.user.create({
      data: { name: admin.name, email: admin.email, password: passwordHash, role: "CLINIC_ADMIN", clinicId: clinic.id },
      select: userPublicSelect
    });
    return { clinic, user };
  });

  await writeAudit(ctx, {
    clinicId: result.clinic.id,
    action: "clinic.create",
    entityType: "clinic",
    entityId: result.clinic.id,
    summary: `Clínica criada (${STATUS_LABELS[status]}) com administrador ${result.user.email}`
  });

  return json(res, 201, { clinic: serializeClinic(result.clinic), admin: serializeUser(result.user) });
}

async function getClinicDetail(req, res) {
  const clinicId = getQuery(req, "id");
  const clinic = await prisma.clinic.findUnique({ where: { id: clinicId }, select: clinicPublicSelect });
  if (!clinic) throw new HttpError(404, "Clínica não encontrada.");

  const thirtyDaysAgo = new Date(Date.now() - 30 * 86_400_000).toISOString().slice(0, 10);
  const [users, professionals, patientsCount, activePatientsCount, appointmentsCount, appointmentsByStatus, appointments30d, productsCount, logs] =
    await Promise.all([
      prisma.user.findMany({ where: { clinicId }, select: userPublicSelect, orderBy: { name: "asc" } }),
      prisma.professional.findMany({
        where: { clinicId },
        select: { id: true, name: true, specialty: true, status: true },
        orderBy: { name: "asc" }
      }),
      prisma.patient.count({ where: { clinicId } }),
      prisma.patient.count({ where: { clinicId, status: "Ativo" } }),
      prisma.appointment.count({ where: { clinicId } }),
      prisma.appointment.groupBy({ by: ["status"], where: { clinicId }, _count: { _all: true } }),
      prisma.appointment.count({ where: { clinicId, date: { gte: thirtyDaysAgo } } }),
      prisma.product.count({ where: { clinicId } }),
      prisma.auditLog.findMany({
        where: { clinicId },
        orderBy: { createdAt: "desc" },
        take: 100,
        select: { id: true, action: true, summary: true, actorEmail: true, createdAt: true }
      })
    ]);

  return json(res, 200, {
    clinic: serializeClinic(clinic),
    users: users.map(serializeUser),
    professionals,
    stats: {
      patients: patientsCount,
      activePatients: activePatientsCount,
      appointments: appointmentsCount,
      appointmentsLast30Days: appointments30d,
      appointmentsByStatus: Object.fromEntries(appointmentsByStatus.map((row) => [row.status, row._count._all])),
      products: productsCount,
      professionals: professionals.length
    },
    logs: logs.map((log) => ({ ...log, createdAt: log.createdAt.toISOString() }))
  });
}

async function updateClinic(ctx, req, res) {
  const clinicId = getQuery(req, "id");
  const data = parseClinicData(await readBody(req));
  const exists = await prisma.clinic.findUnique({ where: { id: clinicId }, select: { id: true } });
  if (!exists) throw new HttpError(404, "Clínica não encontrada.");

  const clinic = await prisma.clinic.update({ where: { id: clinicId }, data, select: clinicPublicSelect });
  await writeAudit(ctx, {
    clinicId,
    action: "clinic.update",
    entityType: "clinic",
    entityId: clinicId,
    summary: "Dados cadastrais alterados pelo administrador da plataforma"
  });
  return json(res, 200, { clinic: serializeClinic(clinic) });
}

async function changeClinicStatus(ctx, req, res) {
  const clinicId = getQuery(req, "id");
  const body = await readBody(req);
  const status = String(body.status ?? "");
  const reason = cleanText(body.reason, 300);
  if (!isClinicStatus(status)) throw new HttpError(400, "Status inválido.");
  // Tirar o acesso de uma clínica exige motivo, que fica no histórico.
  if (!CLINIC_STATUSES_WITH_ACCESS.has(status) && reason.length < 5) {
    const error = new HttpError(400, "Informe o motivo da mudança (mínimo 5 caracteres).");
    error.fields = { reason: error.message };
    throw error;
  }

  const current = await prisma.clinic.findUnique({ where: { id: clinicId }, select: { status: true } });
  if (!current) throw new HttpError(404, "Clínica não encontrada.");
  if (current.status === status) throw new HttpError(409, "A clínica já está com este status.");

  const data = { status };
  if (status === "TRIAL") data.trialEndsAt = new Date(Date.now() + parseTrialDays(body.trialDays) * 86_400_000);

  const clinic = await prisma.clinic.update({ where: { id: clinicId }, data, select: clinicPublicSelect });
  await writeAudit(ctx, {
    clinicId,
    action: "clinic.status",
    entityType: "clinic",
    entityId: clinicId,
    summary: `Status: ${STATUS_LABELS[current.status] ?? current.status} → ${STATUS_LABELS[status]}${reason ? `. Motivo: ${reason}` : ""}`,
    metadata: { from: current.status, to: status }
  });
  return json(res, 200, { clinic: serializeClinic(clinic) });
}

async function createClinicUser(ctx, req, res) {
  const clinicId = getQuery(req, "id");
  const exists = await prisma.clinic.findUnique({ where: { id: clinicId }, select: { id: true } });
  if (!exists) throw new HttpError(404, "Clínica não encontrada.");

  const input = parseNewUser(await readBody(req));
  await assertEmailAvailable(input.email);
  const user = await prisma.user.create({
    data: { name: input.name, email: input.email, role: input.role, password: await hashPassword(input.password), clinicId },
    select: userPublicSelect
  });

  await writeAudit(ctx, {
    clinicId,
    action: "user.create",
    entityType: "user",
    entityId: user.id,
    summary: `Usuário ${user.email} criado como ${ROLE_LABELS[user.role]} pelo administrador da plataforma`
  });
  return json(res, 201, { user: serializeUser(user) });
}

async function updateClinicUser(ctx, req, res) {
  const userId = getQuery(req, "id");
  const current = await prisma.user.findUnique({ where: { id: userId }, select: { ...userPublicSelect, clinicId: true } });
  if (!current?.clinicId) throw new HttpError(404, "Usuário não encontrado.");

  const changes = parseUserUpdate(await readBody(req));
  if (userId === ctx.userId && changes.status === "INACTIVE") {
    throw new HttpError(409, "Você não pode desativar o seu próprio usuário.");
  }
  await assertKeepsActiveAdmin(current.clinicId, userId, changes.role ?? current.role, changes.status ?? current.status);

  const data = { ...changes };
  if ((changes.status && changes.status !== current.status) || (changes.role && changes.role !== current.role)) {
    data.sessionVersion = { increment: 1 };
  }
  const user = await prisma.user.update({ where: { id: userId }, data, select: userPublicSelect });

  await writeAudit(ctx, {
    clinicId: current.clinicId,
    action: "user.update",
    entityType: "user",
    entityId: userId,
    summary: `Usuário ${user.email} alterado pelo administrador da plataforma`,
    metadata: { changes: Object.keys(changes) }
  });
  return json(res, 200, { user: serializeUser(user) });
}

export default async function handler(req, res) {
  try {
    const ctx = await requirePlatformAdmin(req, res);
    if (!ctx) return;

    const action = getAction(req);
    const method = req.method;

    if (action === "stats") return method === "GET" ? await getStats(res) : methodNotAllowed(res, ["GET"]);

    if (action === "clinics") {
      if (method === "GET") return await listClinics(req, res);
      if (method === "POST") return await createClinic(ctx, req, res);
      return methodNotAllowed(res, ["GET", "POST"]);
    }

    if (action === "clinic") {
      if (method === "GET") return await getClinicDetail(req, res);
      if (method === "PUT") return await updateClinic(ctx, req, res);
      return methodNotAllowed(res, ["GET", "PUT"]);
    }

    if (action === "clinic-status") return method === "POST" ? await changeClinicStatus(ctx, req, res) : methodNotAllowed(res, ["POST"]);
    if (action === "clinic-users") return method === "POST" ? await createClinicUser(ctx, req, res) : methodNotAllowed(res, ["POST"]);
    if (action === "user") return method === "PUT" ? await updateClinicUser(ctx, req, res) : methodNotAllowed(res, ["PUT"]);

    return json(res, 404, { error: "Rota não encontrada." });
  } catch (error) {
    return handleError(res, error, "admin", "Não foi possível concluir a operação. Tente novamente.");
  }
}
