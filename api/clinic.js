import { prisma } from "./_prisma.js";
import { writeAudit } from "./_lib/audit.js";
import { getClinicCache, invalidateClinicCache, normalizeClinicScope, setClinicCache } from "./_lib/clinicCache.js";
import {
  anamnesisSelect,
  appointmentSelect,
  contractSelect,
  financialEntrySelect,
  medicalRecordSelect,
  patientFileSelect,
  patientSelect,
  procedureSelect,
  productSelect,
  professionalSelect,
  sanitizeAnamnesis,
  sanitizeAppointment,
  sanitizeContract,
  sanitizeFinancialEntry,
  sanitizeMedicalRecord,
  sanitizePatient,
  sanitizePatientFile,
  sanitizeProcedure,
  sanitizeProduct,
  sanitizeProfessional
} from "./_lib/clinicModels.js";
import { HttpError, getQuery, handleError, json, methodNotAllowed, readBody } from "./_lib/http.js";
import { resourcePermissions } from "./_lib/roles.js";
import { requireClinicContext } from "./_lib/session.js";
import { createValidator, isIsoDate, isTime, isValidCpf, isValidEmail, onlyDigits, timeToMinutes } from "./_lib/validation.js";

// Todas as leituras e gravações deste arquivo são filtradas pelo clinicId da sessão (ctx.clinicId).
// Nenhum clinicId enviado pelo navegador é aceito.

const collections = {
  patients: { model: "patient", select: patientSelect, sanitize: sanitizePatient, orderBy: { fullName: "asc" }, label: "paciente" },
  products: { model: "product", select: productSelect, sanitize: sanitizeProduct, orderBy: { name: "asc" }, label: "produto" },
  professionals: { model: "professional", select: professionalSelect, sanitize: sanitizeProfessional, orderBy: { name: "asc" }, label: "profissional" },
  anamneses: {
    model: "anamnesisRecord",
    select: anamnesisSelect,
    sanitize: sanitizeAnamnesis,
    orderBy: [{ patientId: "asc" }, { version: "asc" }],
    byPatient: true,
    label: "anamnese"
  },
  contracts: {
    model: "contractRecord",
    select: contractSelect,
    sanitize: sanitizeContract,
    orderBy: [{ patientId: "asc" }, { version: "asc" }],
    byPatient: true,
    label: "contrato"
  },
  procedures: {
    model: "procedureRecord",
    select: procedureSelect,
    sanitize: sanitizeProcedure,
    orderBy: [{ date: "desc" }, { name: "asc" }],
    byPatient: true,
    label: "procedimento"
  },
  patientFiles: { model: "patientFileRecord", select: patientFileSelect, sanitize: sanitizePatientFile, orderBy: { id: "asc" }, byPatient: true, label: "arquivo" },
  appointments: {
    model: "appointment",
    select: appointmentSelect,
    sanitize: sanitizeAppointment,
    orderBy: [{ date: "asc" }, { time: "asc" }],
    label: "agendamento"
  },
  medicalRecords: {
    model: "medicalRecord",
    select: medicalRecordSelect,
    sanitize: sanitizeMedicalRecord,
    orderBy: [{ date: "desc" }, { startedAt: "desc" }],
    byPatient: true,
    label: "prontuário"
  },
  financialEntries: {
    model: "financialEntry",
    select: financialEntrySelect,
    sanitize: sanitizeFinancialEntry,
    orderBy: [{ date: "desc" }, { description: "asc" }],
    label: "lançamento"
  }
};

const collectionNames = Object.keys(collections);

const scopeCollections = {
  full: collectionNames,
  dashboard: ["patients", "products", "professionals", "anamneses", "appointments", "financialEntries"],
  patients: ["patients", "professionals", "anamneses", "contracts", "procedures", "medicalRecords"],
  "patient-detail": ["patients", "professionals", "anamneses", "contracts", "procedures", "patientFiles", "medicalRecords"],
  appointments: ["patients", "professionals", "appointments", "medicalRecords"],
  finance: ["patients", "products", "professionals", "appointments", "financialEntries"],
  products: ["products"],
  professionals: ["professionals"]
};

// Campos que referenciam outros registros: precisam pertencer à mesma clínica.
const references = {
  patientId: { model: "patient", message: "Paciente não encontrado nesta clínica." },
  professionalId: { model: "professional", message: "Profissional não encontrado nesta clínica." },
  appointmentId: { model: "appointment", message: "Agendamento não encontrado nesta clínica." },
  productId: { model: "product", message: "Produto não encontrado nesta clínica." }
};

// Status que ocupam o horário do profissional (mesma regra da tela de agenda).
const blockingAppointmentStatuses = ["Agendado", "Confirmado", "Em atendimento", "Finalizado", "Concluído", "Realizado"];
const appointmentStatuses = [...blockingAppointmentStatuses, "Desmarcado", "Cancelado"];
const financialStatuses = ["Pago", "Pendente", "Parcial", "Cancelado"];
const paymentFields = ["paymentStatus", "paymentMethod", "paymentDate", "paidAmount", "installments"];

const idPattern = /^[A-Za-z0-9_-]{1,100}$/;

function createRecordId(resource) {
  return `${resource.slice(0, 3).toUpperCase()}-${Date.now()}-${Math.floor(Math.random() * 1_000_000)}`;
}

function readableCollections(ctx, scope) {
  const requested = scopeCollections[scope] ?? collectionNames;
  return requested.filter((name) => ctx.can(resourcePermissions[name].read));
}

async function loadClinicState(ctx, scope, patientId) {
  const enabled = new Set(readableCollections(ctx, scope));
  const isPatientDetail = scope === "patient-detail" && patientId;

  const entries = await Promise.all(
    collectionNames.map(async (name) => {
      if (!enabled.has(name)) return [name, []];
      const config = collections[name];
      const where = { clinicId: ctx.clinicId };
      if (isPatientDetail && name === "patients") where.id = patientId;
      if (isPatientDetail && config.byPatient) where.patientId = patientId;

      const rows = await prisma[config.model].findMany({ where, select: config.select, orderBy: config.orderBy });
      return [name, rows];
    })
  );

  const state = Object.fromEntries(entries);
  state.procedures = state.procedures.map((procedure) => ({ ...procedure, professionalId: procedure.professionalId ?? "" }));
  state.medicalRecords = state.medicalRecords.map((record) => ({
    ...record,
    appointmentId: record.appointmentId ?? undefined,
    professionalId: record.professionalId ?? undefined
  }));
  return state;
}

async function getClinicState(req, ctx) {
  const scope = normalizeClinicScope(getQuery(req, "scope") || "full");
  const patientId = getQuery(req, "id");
  if (!scopeCollections[scope]) throw new HttpError(400, "Escopo inválido.");
  if (patientId && !idPattern.test(patientId)) throw new HttpError(400, "Paciente inválido.");

  const cacheScope = scope === "patient-detail" && patientId ? `patient-detail:${patientId}` : scope;
  const cached = await getClinicCache(ctx.clinicId, ctx.role, cacheScope);
  if (cached) return cached;

  const state = await loadClinicState(ctx, scope, patientId);
  await setClinicCache(ctx.clinicId, ctx.role, cacheScope, state);
  return state;
}

async function assertReferencesInClinic(data, clinicId) {
  for (const [field, reference] of Object.entries(references)) {
    const value = data[field];
    if (value === undefined || value === null || value === "") continue;
    const found = await prisma[reference.model].findFirst({ where: { id: String(value), clinicId }, select: { id: true } });
    if (!found) throw new HttpError(400, reference.message);
  }
}

function validationError(errors) {
  const firstMessage = Object.values(errors)[0];
  const error = new HttpError(400, firstMessage);
  error.fields = errors;
  return error;
}

async function validateRecord(resource, data, ctx, recordId) {
  const v = createValidator();

  if (resource === "patients") {
    v.check(data.fullName.trim().length >= 2 && data.fullName.length <= 160, "fullName", "Informe o nome completo do paciente (2 a 160 caracteres).");
    v.check(!data.email || isValidEmail(data.email), "email", "E-mail do paciente inválido.");
    v.check(!data.cpf || isValidCpf(data.cpf), "cpf", "CPF inválido.");
    v.check(!data.birthDate || isIsoDate(data.birthDate), "birthDate", "Data de nascimento inválida.");
    v.check(["Ativo", "Inativo"].includes(data.status), "status", "Status do paciente inválido.");

    if (v.ok && data.cpf) {
      const cpf = onlyDigits(data.cpf);
      const candidates = await prisma.patient.findMany({
        where: { clinicId: ctx.clinicId, cpf: { not: "" }, NOT: { id: recordId } },
        select: { cpf: true }
      });
      v.check(!candidates.some((item) => onlyDigits(item.cpf) === cpf), "cpf", "Já existe um paciente com este CPF nesta clínica.");
    }
  }

  if (resource === "professionals") {
    v.check(data.name.trim().length >= 2 && data.name.length <= 160, "name", "Informe o nome do profissional.");
    v.check(!data.email || isValidEmail(data.email), "email", "E-mail do profissional inválido.");
  }

  if (resource === "products") {
    v.check(data.name.trim().length >= 1 && data.name.length <= 160, "name", "Informe o nome do produto.");
    v.check(data.stock >= 0, "stock", "O estoque não pode ser negativo.");
    v.check(data.minimumStock >= 0, "minimumStock", "O estoque mínimo não pode ser negativo.");
    v.check(data.price >= 0 && data.unitCost >= 0, "unitCost", "Valores do produto não podem ser negativos.");
    v.check(!data.expiry || isIsoDate(data.expiry), "expiry", "Data de validade inválida.");
  }

  if (resource === "appointments") {
    v.check(Boolean(data.patientId), "patientId", "Selecione o paciente.");
    v.check(Boolean(data.professionalId), "professionalId", "Selecione o profissional.");
    v.check(isIsoDate(data.date), "date", "Data do agendamento inválida.");
    v.check(isTime(data.time), "time", "Horário do agendamento inválido.");
    v.check(Number.isInteger(data.durationMinutes) && data.durationMinutes >= 5 && data.durationMinutes <= 720, "durationMinutes", "A duração deve ficar entre 5 e 720 minutos.");
    v.check(appointmentStatuses.includes(data.status), "status", "Status do agendamento inválido.");
    v.check(financialStatuses.includes(data.paymentStatus), "paymentStatus", "Status de pagamento inválido.");
    v.check(data.price >= 0, "price", "O valor não pode ser negativo.");
    v.check(data.paidAmount >= 0 && data.paidAmount <= data.price, "paidAmount", "O valor pago deve ficar entre zero e o valor do atendimento.");

    if (v.ok && blockingAppointmentStatuses.includes(data.status)) {
      const start = timeToMinutes(data.time);
      const end = start + data.durationMinutes;
      const sameDay = await prisma.appointment.findMany({
        where: {
          clinicId: ctx.clinicId,
          professionalId: data.professionalId,
          date: data.date,
          status: { in: blockingAppointmentStatuses },
          NOT: { id: recordId }
        },
        select: { time: true, durationMinutes: true }
      });
      const conflict = sameDay.some((item) => {
        const itemStart = timeToMinutes(item.time);
        return itemStart !== null && start < itemStart + item.durationMinutes && end > itemStart;
      });
      v.check(!conflict, "time", "Este profissional já possui um agendamento nesse horário.");
    }
  }

  if (resource === "financialEntries") {
    v.check(["Receita", "Despesa"].includes(data.type), "type", "Tipo de lançamento inválido.");
    v.check(financialStatuses.includes(data.status), "status", "Status financeiro inválido.");
    v.check(data.amount >= 0, "amount", "O valor não pode ser negativo.");
    v.check(data.paidAmount >= 0 && data.paidAmount <= data.amount, "paidAmount", "O valor pago deve ficar entre zero e o valor do lançamento.");
  }

  if (["anamneses", "contracts", "procedures", "patientFiles", "medicalRecords"].includes(resource)) {
    v.check(Boolean(data.patientId), "patientId", "Paciente não informado.");
  }

  if (!v.ok) throw validationError(v.errors);
}

function prismaFailure(error, resource) {
  if (error?.code === "P2025") return new HttpError(404, "Registro não encontrado.");
  if (error?.code === "P2002") return new HttpError(409, "Já existe um registro com este identificador.");
  if (error?.code === "P2003") {
    if (resource === "professionals") {
      return new HttpError(409, "Este profissional possui agendamentos. Altere o status para Inativo em vez de excluir.");
    }
    return new HttpError(409, "Este registro possui vínculos e não pode ser excluído.");
  }
  return error;
}

function withoutClinicId(record) {
  if (!record) return record;
  const { clinicId: _clinicId, ...rest } = record;
  return rest;
}

async function createRecord(ctx, resource, config, body) {
  const id = body.id === undefined || body.id === "" ? createRecordId(resource) : String(body.id);
  if (!idPattern.test(id)) throw new HttpError(400, "Identificador inválido.");

  const data = config.sanitize({ ...body, id });
  await validateRecord(resource, data, ctx, id);
  await assertReferencesInClinic(data, ctx.clinicId);

  const created = await prisma[config.model].create({ data: { ...data, clinicId: ctx.clinicId } });
  return withoutClinicId(created);
}

async function updateRecord(ctx, resource, config, recordId, body, paymentOnly) {
  const current = await prisma[config.model].findFirst({ where: { id: recordId, clinicId: ctx.clinicId } });
  if (!current) throw new HttpError(404, "Registro não encontrado.");

  // Perfil financeiro sem permissão de agenda: só altera os campos de pagamento do agendamento.
  const merged = paymentOnly
    ? { ...current, ...Object.fromEntries(paymentFields.filter((field) => field in body).map((field) => [field, body[field]])) }
    : { ...body, id: recordId };

  const data = config.sanitize({ ...merged, id: recordId });
  delete data.id;
  await validateRecord(resource, data, ctx, recordId);
  await assertReferencesInClinic(data, ctx.clinicId);

  const result = await prisma[config.model].updateMany({ where: { id: recordId, clinicId: ctx.clinicId }, data });
  if (result.count === 0) throw new HttpError(404, "Registro não encontrado.");

  const updated = await prisma[config.model].findFirst({ where: { id: recordId, clinicId: ctx.clinicId } });
  return withoutClinicId(updated);
}

async function deleteRecord(ctx, resource, config, recordId) {
  const current = await prisma[config.model].findFirst({ where: { id: recordId, clinicId: ctx.clinicId } });
  if (!current) throw new HttpError(404, "Registro não encontrado.");

  const result = await prisma[config.model].deleteMany({ where: { id: recordId, clinicId: ctx.clinicId } });
  if (result.count === 0) throw new HttpError(404, "Registro não encontrado.");

  if (["patients", "professionals", "products", "appointments"].includes(resource)) {
    await writeAudit(ctx, {
      clinicId: ctx.clinicId,
      action: `${resource}.delete`,
      entityType: resource,
      entityId: recordId,
      summary: `Exclusão de ${config.label}`
    });
  }

  return current;
}

async function mutateResource(req, res, ctx) {
  const resource = getQuery(req, "resource");
  const config = Object.hasOwn(collections, resource) ? collections[resource] : null;
  if (!config) return json(res, 400, { error: "Recurso inválido." });

  const writePermission = resourcePermissions[resource].write;
  const isPaymentUpdate = resource === "appointments" && req.method === "PUT" && ctx.can("finance:write");
  const paymentOnly = !ctx.can(writePermission) && isPaymentUpdate;
  if (!ctx.can(writePermission) && !paymentOnly) {
    return json(res, 403, { error: "Você não tem permissão para esta ação." });
  }

  const queryId = getQuery(req, "id");

  try {
    if (req.method === "POST") {
      const created = await createRecord(ctx, resource, config, await readBody(req));
      await invalidateClinicCache(ctx.clinicId, resource, created);
      return json(res, 201, created);
    }

    if (req.method === "PUT" || req.method === "PATCH") {
      const body = await readBody(req);
      const recordId = String(queryId || body.id || "");
      if (!idPattern.test(recordId)) return json(res, 400, { error: "Id não informado." });

      const updated = await updateRecord(ctx, resource, config, recordId, body, paymentOnly);
      await invalidateClinicCache(ctx.clinicId, resource, updated);
      return json(res, 200, updated);
    }

    if (req.method === "DELETE") {
      if (!idPattern.test(queryId)) return json(res, 400, { error: "Id não informado." });

      const deleted = await deleteRecord(ctx, resource, config, queryId);
      await invalidateClinicCache(ctx.clinicId, resource, deleted);
      return json(res, 200, { ok: true, id: queryId });
    }

    return methodNotAllowed(res, ["GET", "POST", "PUT", "PATCH", "DELETE"]);
  } catch (error) {
    const failure = prismaFailure(error, resource);
    if (failure instanceof HttpError) {
      return json(res, failure.status, { error: failure.message, ...(failure.fields ? { fields: failure.fields } : {}) });
    }
    return handleError(res, failure, `clinic:${resource}:${req.method}`, "Não foi possível salvar o registro. Tente novamente.");
  }
}

export default async function handler(req, res) {
  try {
    const ctx = await requireClinicContext(req, res);
    if (!ctx) return;

    if (getQuery(req, "resource")) return mutateResource(req, res, ctx);
    if (req.method === "GET") return json(res, 200, await getClinicState(req, ctx));

    return methodNotAllowed(res, ["GET"]);
  } catch (error) {
    return handleError(res, error, "clinic", "Não foi possível acessar os dados da clínica.");
  }
}
