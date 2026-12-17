import bcrypt from "bcryptjs";
import { prisma } from "../_prisma.js";
import { HttpError } from "./http.js";
import { isClinicRole, USER_STATUSES } from "./roles.js";
import { BRAZILIAN_STATES, cleanText, createValidator, isValidDocument, isValidEmail, isValidPhone, onlyDigits } from "./validation.js";

// Regras compartilhadas entre o admin global (/api/admin) e a gestão da própria clínica (/api/team).

export const clinicPublicSelect = {
  id: true,
  name: true,
  tradeName: true,
  document: true,
  phone: true,
  email: true,
  address: true,
  city: true,
  state: true,
  zipCode: true,
  logoUrl: true,
  status: true,
  trialEndsAt: true,
  createdAt: true,
  updatedAt: true
};

export const userPublicSelect = {
  id: true,
  name: true,
  email: true,
  role: true,
  status: true,
  isPlatformAdmin: true,
  lastLoginAt: true,
  createdAt: true
};

function fail(errors) {
  const error = new HttpError(400, Object.values(errors)[0]);
  error.fields = errors;
  throw error;
}

// Normaliza e valida os dados cadastrais da clínica. Campos opcionais podem ficar vazios.
export function parseClinicData(input) {
  const data = {
    name: cleanText(input?.name, 160),
    tradeName: cleanText(input?.tradeName, 160),
    document: onlyDigits(input?.document).slice(0, 14),
    phone: onlyDigits(input?.phone).slice(0, 13),
    email: cleanText(input?.email, 160).toLowerCase(),
    address: cleanText(input?.address, 240),
    city: cleanText(input?.city, 120),
    state: cleanText(input?.state, 2).toUpperCase(),
    zipCode: onlyDigits(input?.zipCode).slice(0, 8)
  };

  const v = createValidator();
  v.check(data.name.length >= 2, "name", "Informe o nome da clínica (mínimo 2 caracteres).");
  v.check(!data.document || isValidDocument(data.document), "document", "CNPJ ou CPF inválido.");
  v.check(!data.phone || isValidPhone(data.phone), "phone", "Telefone inválido. Use DDD + número.");
  v.check(!data.email || isValidEmail(data.email), "email", "E-mail da clínica inválido.");
  v.check(!data.state || BRAZILIAN_STATES.includes(data.state), "state", "UF inválida.");
  v.check(!data.zipCode || data.zipCode.length === 8, "zipCode", "CEP deve ter 8 dígitos.");
  if (!v.ok) fail(v.errors);

  return data;
}

export function validatePassword(password) {
  const value = String(password ?? "");
  if (value.length < 8 || value.length > 128) {
    fail({ password: "A senha deve ter entre 8 e 128 caracteres." });
  }
  if (!/[A-Za-z]/.test(value) || !/\d/.test(value)) {
    fail({ password: "A senha deve conter letras e números." });
  }
  return value;
}

export function parseNewUser(input, { requireRole = true } = {}) {
  const data = {
    name: cleanText(input?.name, 120),
    email: cleanText(input?.email, 160).toLowerCase(),
    role: String(input?.role ?? (requireRole ? "" : "CLINIC_ADMIN"))
  };

  const v = createValidator();
  v.check(data.name.length >= 2, "name", "Informe o nome do usuário.");
  v.check(isValidEmail(data.email), "email", "E-mail do usuário inválido.");
  v.check(isClinicRole(data.role), "role", "Selecione uma função válida.");
  if (!v.ok) fail(v.errors);

  return { ...data, password: validatePassword(input?.password) };
}

export function parseUserUpdate(input) {
  const data = {};
  const v = createValidator();

  if (input?.name !== undefined) {
    data.name = cleanText(input.name, 120);
    v.check(data.name.length >= 2, "name", "Informe o nome do usuário.");
  }
  if (input?.role !== undefined) {
    data.role = String(input.role);
    v.check(isClinicRole(data.role), "role", "Selecione uma função válida.");
  }
  if (input?.status !== undefined) {
    data.status = String(input.status);
    v.check(USER_STATUSES.includes(data.status), "status", "Status inválido.");
  }
  if (!v.ok) fail(v.errors);

  return data;
}

export async function assertEmailAvailable(email, tx = prisma) {
  const existing = await tx.user.findUnique({ where: { email }, select: { id: true } });
  if (existing) throw new HttpError(409, "Este e-mail já está cadastrado no SteticSoft.");
}

export async function hashPassword(password) {
  return bcrypt.hash(password, 12);
}

// Impede que a clínica fique sem nenhum administrador ativo.
export async function assertKeepsActiveAdmin(clinicId, userId, nextRole, nextStatus) {
  const losesAdmin = nextRole !== "CLINIC_ADMIN" || nextStatus !== "ACTIVE";
  if (!losesAdmin) return;

  const otherAdmins = await prisma.user.count({
    where: { clinicId, role: "CLINIC_ADMIN", status: "ACTIVE", NOT: { id: userId } }
  });
  if (otherAdmins === 0) {
    throw new HttpError(409, "A clínica precisa de pelo menos um administrador ativo.");
  }
}

export function serializeUser(user) {
  return {
    ...user,
    lastLoginAt: user.lastLoginAt ? user.lastLoginAt.toISOString() : null,
    createdAt: user.createdAt.toISOString()
  };
}

export function serializeClinic(clinic) {
  return {
    ...clinic,
    trialEndsAt: clinic.trialEndsAt ? clinic.trialEndsAt.toISOString() : null,
    createdAt: clinic.createdAt.toISOString(),
    updatedAt: clinic.updatedAt.toISOString()
  };
}
