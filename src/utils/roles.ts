// Rótulos e opções de papéis/status. A regra de acesso real fica no backend (api/_lib/roles.js).

export type ClinicRole = "CLINIC_ADMIN" | "RECEPTIONIST" | "PROFESSIONAL" | "FINANCIAL";
export type ClinicStatus = "TRIAL" | "ACTIVE" | "SUSPENDED" | "INACTIVE" | "CANCELED";
export type UserStatus = "ACTIVE" | "INACTIVE";

export type Permission =
  | "patients:read"
  | "patients:write"
  | "clinical:read"
  | "clinical:write"
  | "schedule:read"
  | "schedule:write"
  | "professionals:read"
  | "professionals:write"
  | "inventory:read"
  | "inventory:write"
  | "finance:read"
  | "finance:write"
  | "users:manage"
  | "settings:manage";

export const roleLabels: Record<ClinicRole, string> = {
  CLINIC_ADMIN: "Administrador da clínica",
  RECEPTIONIST: "Recepção",
  PROFESSIONAL: "Profissional",
  FINANCIAL: "Financeiro"
};

export const roleDescriptions: Record<ClinicRole, string> = {
  CLINIC_ADMIN: "Acesso completo, incluindo usuários e configurações.",
  RECEPTIONIST: "Pacientes, agenda e recebimentos. Não vê prontuários.",
  PROFESSIONAL: "Agenda, pacientes e prontuários. Não vê o financeiro.",
  FINANCIAL: "Financeiro, estoque e consulta de agenda e pacientes."
};

export const clinicStatusLabels: Record<ClinicStatus, string> = {
  TRIAL: "Em teste",
  ACTIVE: "Ativa",
  SUSPENDED: "Suspensa",
  INACTIVE: "Inativa",
  CANCELED: "Cancelada"
};

export const clinicStatusTone: Record<ClinicStatus, string> = {
  TRIAL: "ui-badge-info",
  ACTIVE: "ui-badge-success",
  SUSPENDED: "ui-badge-warning",
  INACTIVE: "",
  CANCELED: "ui-badge-danger"
};

export const clinicStatusImpact: Record<ClinicStatus, string> = {
  TRIAL: "A clínica volta ao período de teste e mantém o acesso.",
  ACTIVE: "Todos os usuários da clínica voltam a acessar o sistema.",
  SUSPENDED: "Os usuários da clínica perdem o acesso na hora. Os dados são mantidos e o acesso pode ser reativado.",
  INACTIVE: "A clínica deixa de acessar o sistema. Os dados são mantidos.",
  CANCELED: "A clínica deixa de acessar o sistema. Os dados são mantidos até uma decisão sobre retenção."
};

export function isClinicRole(value: string): value is ClinicRole {
  return value in roleLabels;
}
