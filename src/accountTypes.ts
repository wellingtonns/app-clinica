import { ClinicRole, ClinicStatus, UserStatus } from "./utils/roles";

// Formatos devolvidos por /api/team e /api/admin.

export type ClinicUser = {
  id: string;
  name: string;
  email: string;
  role: ClinicRole;
  status: UserStatus;
  isPlatformAdmin: boolean;
  lastLoginAt: string | null;
  createdAt: string;
};

export type ClinicProfile = {
  id: string;
  name: string;
  tradeName: string;
  document: string;
  phone: string;
  email: string;
  address: string;
  city: string;
  state: string;
  zipCode: string;
  logoUrl: string;
  status: ClinicStatus;
  trialEndsAt: string | null;
  createdAt: string;
  updatedAt: string;
};

export type ClinicFormData = Pick<
  ClinicProfile,
  "name" | "tradeName" | "document" | "phone" | "email" | "address" | "city" | "state" | "zipCode"
>;

export type AuditEntry = {
  id: string;
  action: string;
  summary: string;
  actorEmail: string | null;
  createdAt: string;
};

export type ClinicListItem = ClinicProfile & {
  usersCount: number;
  patientsCount: number;
};

export type ClinicListResponse = {
  total: number;
  page: number;
  pageSize: number;
  clinics: ClinicListItem[];
};

export type ClinicDetailResponse = {
  clinic: ClinicProfile;
  users: ClinicUser[];
  professionals: { id: string; name: string; specialty: string; status: string }[];
  stats: {
    patients: number;
    activePatients: number;
    appointments: number;
    appointmentsLast30Days: number;
    appointmentsByStatus: Record<string, number>;
    products: number;
    professionals: number;
  };
  logs: AuditEntry[];
};

export type PlatformStats = {
  totalClinics: number;
  clinicsByStatus: Record<ClinicStatus, number>;
  totalUsers: number;
  activeUsers30d: number;
  totalPatients: number;
  totalAppointments: number;
  newClinics30d: number;
  growth: { month: string; newClinics: number }[];
};

export const emptyClinicForm: ClinicFormData = {
  name: "",
  tradeName: "",
  document: "",
  phone: "",
  email: "",
  address: "",
  city: "",
  state: "",
  zipCode: ""
};

export function clinicToForm(clinic: ClinicProfile): ClinicFormData {
  return {
    name: clinic.name ?? "",
    tradeName: clinic.tradeName ?? "",
    document: clinic.document ?? "",
    phone: clinic.phone ?? "",
    email: clinic.email ?? "",
    address: clinic.address ?? "",
    city: clinic.city ?? "",
    state: clinic.state ?? "",
    zipCode: clinic.zipCode ?? ""
  };
}
