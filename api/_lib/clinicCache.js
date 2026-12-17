import { safeRedisDel, safeRedisGet, safeRedisSet } from "./redis.js";
import { CLINIC_ROLES } from "./roles.js";

// Cache das leituras do /api/clinic no Redis (opcional).
// Chave: clínica + papel (cada papel enxerga coleções diferentes) + escopo da tela.
const cachePrefix = "steticsoft:v2:clinic";

const scopeTtlSeconds = {
  dashboard: 60,
  patients: 60,
  appointments: 60,
  products: 60,
  professionals: 60,
  finance: 60,
  full: 30
};

const resourceScopes = {
  patients: ["patients", "dashboard", "appointments", "finance", "full"],
  appointments: ["appointments", "dashboard", "patients", "finance", "full"],
  products: ["products", "dashboard", "finance", "full"],
  professionals: ["professionals", "appointments", "dashboard", "patients", "finance", "full"],
  procedures: ["patients", "dashboard", "full"],
  patientFiles: ["patients", "full"],
  anamneses: ["patients", "dashboard", "full"],
  contracts: ["patients", "full"],
  medicalRecords: ["patients", "appointments", "full"],
  financialEntries: ["finance", "dashboard", "full"]
};

const allScopes = ["dashboard", "patients", "appointments", "products", "professionals", "finance", "full"];

function part(value) {
  return encodeURIComponent(String(value ?? ""));
}

export function normalizeClinicScope(scope) {
  return scope === "all" ? "full" : scope || "full";
}

export function getClinicCacheKey(clinicId, role, scope) {
  return `${cachePrefix}:${part(clinicId)}:${part(role)}:${normalizeClinicScope(scope)}`;
}

export function getClinicCacheTtl(scope) {
  if (String(scope).startsWith("patient-detail:")) return 30;
  return scopeTtlSeconds[normalizeClinicScope(scope)] ?? 30;
}

export async function getClinicCache(clinicId, role, scope) {
  return safeRedisGet(getClinicCacheKey(clinicId, role, scope));
}

export async function setClinicCache(clinicId, role, scope, data) {
  await safeRedisSet(getClinicCacheKey(clinicId, role, scope), data, getClinicCacheTtl(scope));
}

// Invalida os escopos afetados para todos os papéis da clínica.
export async function invalidateClinicCache(clinicId, resource, record = {}) {
  const scopes = new Set(resourceScopes[resource] ?? allScopes);
  if (record?.patientId) scopes.add(`patient-detail:${record.patientId}`);
  if (resource === "patients" && record?.id) scopes.add(`patient-detail:${record.id}`);

  const keys = [];
  for (const role of CLINIC_ROLES) {
    for (const scope of scopes) keys.push(getClinicCacheKey(clinicId, role, scope));
  }
  await safeRedisDel(keys);
}
