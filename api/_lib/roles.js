// Papéis, status e matriz de permissões (RBAC).
// A matriz abaixo é o padrão inicial do SteticSoft: ajuste aqui se a regra de negócio mudar.
// O frontend usa a lista de permissões devolvida por /api/auth/me só para esconder menus;
// quem garante o acesso é o backend, que consulta esta matriz em toda requisição.

export const CLINIC_ROLES = ["CLINIC_ADMIN", "RECEPTIONIST", "PROFESSIONAL", "FINANCIAL"];

export const ROLE_LABELS = {
  CLINIC_ADMIN: "Administrador da clínica",
  RECEPTIONIST: "Recepção",
  PROFESSIONAL: "Profissional",
  FINANCIAL: "Financeiro"
};

export const CLINIC_STATUSES = ["TRIAL", "ACTIVE", "SUSPENDED", "INACTIVE", "CANCELED"];

// Status em que a clínica pode usar o sistema.
export const CLINIC_STATUSES_WITH_ACCESS = new Set(["TRIAL", "ACTIVE"]);

export const USER_STATUSES = ["ACTIVE", "INACTIVE"];

export const PERMISSIONS = [
  "patients:read",
  "patients:write",
  "clinical:read",
  "clinical:write",
  "schedule:read",
  "schedule:write",
  "professionals:read",
  "professionals:write",
  "inventory:read",
  "inventory:write",
  "finance:read",
  "finance:write",
  "users:manage",
  "settings:manage"
];

const rolePermissions = {
  CLINIC_ADMIN: PERMISSIONS,
  RECEPTIONIST: [
    "patients:read",
    "patients:write",
    "schedule:read",
    "schedule:write",
    "professionals:read",
    "inventory:read",
    "finance:read",
    "finance:write"
  ],
  PROFESSIONAL: [
    "patients:read",
    "clinical:read",
    "clinical:write",
    "schedule:read",
    "schedule:write",
    "professionals:read",
    "inventory:read"
  ],
  FINANCIAL: [
    "patients:read",
    "schedule:read",
    "professionals:read",
    "inventory:read",
    "inventory:write",
    "finance:read",
    "finance:write"
  ]
};

export function permissionsForRole(role) {
  return rolePermissions[role] ?? [];
}

export function hasPermission(role, permission) {
  return permissionsForRole(role).includes(permission);
}

// Permissões exigidas por coleção do /api/clinic.
export const resourcePermissions = {
  patients: { read: "patients:read", write: "patients:write" },
  professionals: { read: "professionals:read", write: "professionals:write" },
  appointments: { read: "schedule:read", write: "schedule:write" },
  products: { read: "inventory:read", write: "inventory:write" },
  financialEntries: { read: "finance:read", write: "finance:write" },
  anamneses: { read: "clinical:read", write: "clinical:write" },
  contracts: { read: "clinical:read", write: "clinical:write" },
  procedures: { read: "clinical:read", write: "clinical:write" },
  patientFiles: { read: "clinical:read", write: "clinical:write" },
  medicalRecords: { read: "clinical:read", write: "clinical:write" }
};

export function isClinicRole(value) {
  return CLINIC_ROLES.includes(value);
}

export function isClinicStatus(value) {
  return CLINIC_STATUSES.includes(value);
}
