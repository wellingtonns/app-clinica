// Campos lidos/gravados por coleção do /api/clinic e normalização dos payloads.
// clinicId nunca vem do payload: é definido pela sessão em api/clinic.js.
import { roundMoney } from "./validation.js";

export const patientSelect = {
  id: true,
  fullName: true,
  birthDate: true,
  cpf: true,
  phone: true,
  email: true,
  address: true,
  generalObservations: true,
  allergySummary: true,
  restrictionSummary: true,
  status: true,
  createdAt: true,
  updatedAt: true
};

export const productSelect = {
  id: true,
  name: true,
  category: true,
  sku: true,
  batch: true,
  expiry: true,
  price: true,
  stock: true,
  minimumStock: true,
  unit: true,
  unitCost: true,
  purchaseDate: true,
  supplier: true,
  description: true
};

export const professionalSelect = {
  id: true,
  name: true,
  specialty: true,
  role: true,
  commissionRate: true,
  nextShift: true,
  phone: true,
  email: true,
  council: true,
  status: true
};

export const appointmentSelect = {
  id: true,
  patientId: true,
  professionalId: true,
  procedure: true,
  date: true,
  time: true,
  originalDate: true,
  originalTime: true,
  rescheduleReason: true,
  isRescheduled: true,
  durationMinutes: true,
  status: true,
  paymentStatus: true,
  paymentMethod: true,
  paymentDate: true,
  paidAmount: true,
  installments: true,
  notes: true,
  price: true,
  history: true,
  attendanceStartedAt: true,
  attendanceFinishedAt: true,
  attendanceDurationMinutes: true,
  attendanceProcedureDescription: true,
  attendanceProductsUsed: true,
  attendanceClinicalNotes: true,
  attendancePostProcedureRecommendations: true,
  attendanceNextReturn: true,
  attendanceEvolution: true
};

export const financialEntrySelect = {
  id: true,
  type: true,
  appointmentId: true,
  productId: true,
  patientId: true,
  procedure: true,
  productName: true,
  description: true,
  date: true,
  amount: true,
  paidAmount: true,
  balanceAmount: true,
  status: true,
  paymentMethod: true,
  paymentDate: true,
  installments: true,
  source: true
};

export const anamnesisSelect = {
  id: true,
  patientId: true,
  version: true,
  createdAt: true,
  updatedAt: true,
  updatedBy: true,
  healthHistory: true,
  priorDiseases: true,
  surgeries: true,
  treatments: true,
  allergies: true,
  medications: true,
  habits: true,
  mainComplaint: true,
  professionalObservations: true,
  checkboxes: true,
  attachments: true
};

export const contractSelect = {
  id: true,
  patientId: true,
  version: true,
  contractType: true,
  signedAt: true,
  observations: true,
  file: true,
  uploadedAt: true
};

export const procedureSelect = {
  id: true,
  patientId: true,
  name: true,
  procedureType: true,
  date: true,
  professionalId: true,
  observations: true,
  photos: true
};

export const patientFileSelect = {
  id: true,
  patientId: true,
  category: true,
  description: true,
  file: true
};

export const medicalRecordSelect = {
  id: true,
  patientId: true,
  appointmentId: true,
  professionalId: true,
  date: true,
  scheduledTime: true,
  status: true,
  procedure: true,
  startedAt: true,
  finishedAt: true,
  durationMinutes: true,
  clinicalNotes: true,
  recommendations: true,
  productsUsed: true,
  nextReturn: true,
  evolution: true,
  createdAt: true,
  updatedAt: true
};

function toNumber(value, fallback = 0) {
  const number = Number(value);
  return Number.isFinite(number) ? number : fallback;
}

function toNullableInt(value) {
  if (value === null || value === undefined || value === "") return null;
  const number = Number(value);
  return Number.isInteger(number) ? number : null;
}

export function sanitizePatient(patient) {
  return {
    id: String(patient.id),
    fullName: String(patient.fullName ?? ""),
    birthDate: String(patient.birthDate ?? ""),
    cpf: String(patient.cpf ?? ""),
    phone: String(patient.phone ?? ""),
    email: String(patient.email ?? ""),
    address: String(patient.address ?? ""),
    generalObservations: String(patient.generalObservations ?? ""),
    allergySummary: String(patient.allergySummary ?? ""),
    restrictionSummary: String(patient.restrictionSummary ?? ""),
    status: String(patient.status ?? "Ativo"),
    createdAt: String(patient.createdAt ?? new Date().toISOString()),
    updatedAt: String(patient.updatedAt ?? new Date().toISOString())
  };
}

export function sanitizeProfessional(professional) {
  return {
    id: String(professional.id),
    name: String(professional.name ?? ""),
    specialty: String(professional.specialty ?? ""),
    role: String(professional.role ?? "Profissional"),
    commissionRate: String(professional.commissionRate ?? ""),
    nextShift: String(professional.nextShift ?? ""),
    phone: String(professional.phone ?? ""),
    email: String(professional.email ?? ""),
    council: String(professional.council ?? ""),
    status: String(professional.status ?? "Ativo")
  };
}

export function sanitizeProduct(product) {
  return {
    id: String(product.id),
    name: String(product.name ?? ""),
    category: String(product.category ?? ""),
    sku: String(product.sku ?? ""),
    batch: String(product.batch ?? ""),
    expiry: String(product.expiry ?? ""),
    price: roundMoney(product.price),
    stock: toNumber(product.stock),
    minimumStock: toNumber(product.minimumStock),
    unit: String(product.unit ?? ""),
    unitCost: roundMoney(product.unitCost),
    purchaseDate: String(product.purchaseDate ?? ""),
    supplier: String(product.supplier ?? ""),
    description: String(product.description ?? "")
  };
}

export function sanitizeAppointment(appointment) {
  return {
    id: String(appointment.id),
    patientId: String(appointment.patientId),
    professionalId: String(appointment.professionalId),
    procedure: String(appointment.procedure ?? ""),
    date: String(appointment.date ?? ""),
    time: String(appointment.time ?? ""),
    originalDate: appointment.originalDate ?? null,
    originalTime: appointment.originalTime ?? null,
    rescheduleReason: appointment.rescheduleReason ?? null,
    isRescheduled: Boolean(appointment.isRescheduled),
    durationMinutes: toNumber(appointment.durationMinutes, 60),
    status: String(appointment.status ?? "Agendado"),
    paymentStatus: String(appointment.paymentStatus ?? "Pendente"),
    paymentMethod: String(appointment.paymentMethod ?? ""),
    paymentDate: String(appointment.paymentDate ?? ""),
    paidAmount: roundMoney(appointment.paidAmount),
    installments: toNullableInt(appointment.installments),
    notes: String(appointment.notes ?? ""),
    price: roundMoney(appointment.price),
    history: Array.isArray(appointment.history) ? appointment.history : [],
    attendanceStartedAt: String(appointment.attendanceStartedAt ?? ""),
    attendanceFinishedAt: String(appointment.attendanceFinishedAt ?? ""),
    attendanceDurationMinutes: toNullableInt(appointment.attendanceDurationMinutes),
    attendanceProcedureDescription: String(appointment.attendanceProcedureDescription ?? ""),
    attendanceProductsUsed: String(appointment.attendanceProductsUsed ?? ""),
    attendanceClinicalNotes: String(appointment.attendanceClinicalNotes ?? ""),
    attendancePostProcedureRecommendations: String(appointment.attendancePostProcedureRecommendations ?? ""),
    attendanceNextReturn: String(appointment.attendanceNextReturn ?? ""),
    attendanceEvolution: String(appointment.attendanceEvolution ?? "")
  };
}

export function sanitizeFinancialEntry(entry) {
  return {
    id: String(entry.id),
    type: String(entry.type ?? "Receita"),
    appointmentId: entry.appointmentId ?? null,
    productId: entry.productId ?? null,
    patientId: entry.patientId ?? null,
    procedure: entry.procedure ?? null,
    productName: entry.productName ?? null,
    description: String(entry.description ?? ""),
    date: String(entry.date ?? ""),
    amount: roundMoney(entry.amount),
    paidAmount: roundMoney(entry.paidAmount),
    balanceAmount: roundMoney(entry.balanceAmount),
    status: String(entry.status ?? "Pendente"),
    paymentMethod: String(entry.paymentMethod ?? ""),
    paymentDate: String(entry.paymentDate ?? ""),
    installments: toNullableInt(entry.installments),
    source: String(entry.source ?? "Lançamento manual")
  };
}

export function sanitizeAnamnesis(record) {
  return {
    id: String(record.id),
    patientId: String(record.patientId),
    version: toNumber(record.version, 1),
    createdAt: String(record.createdAt ?? new Date().toISOString()),
    updatedAt: String(record.updatedAt ?? new Date().toISOString()),
    updatedBy: String(record.updatedBy ?? ""),
    healthHistory: String(record.healthHistory ?? ""),
    priorDiseases: String(record.priorDiseases ?? ""),
    surgeries: String(record.surgeries ?? ""),
    treatments: String(record.treatments ?? ""),
    allergies: String(record.allergies ?? ""),
    medications: String(record.medications ?? ""),
    habits: String(record.habits ?? ""),
    mainComplaint: String(record.mainComplaint ?? ""),
    professionalObservations: String(record.professionalObservations ?? ""),
    checkboxes: record.checkboxes ?? {},
    attachments: Array.isArray(record.attachments) ? record.attachments : []
  };
}

export function sanitizeContract(record) {
  return {
    id: String(record.id),
    patientId: String(record.patientId),
    version: toNumber(record.version, 1),
    contractType: String(record.contractType ?? ""),
    signedAt: String(record.signedAt ?? ""),
    observations: String(record.observations ?? ""),
    file: record.file ?? {},
    uploadedAt: String(record.uploadedAt ?? new Date().toISOString())
  };
}

export function sanitizeProcedure(record) {
  return {
    id: String(record.id),
    patientId: String(record.patientId),
    name: String(record.name ?? ""),
    procedureType: String(record.procedureType ?? ""),
    date: String(record.date ?? ""),
    professionalId: record.professionalId || null,
    observations: String(record.observations ?? ""),
    photos: Array.isArray(record.photos) ? record.photos : []
  };
}

export function sanitizePatientFile(record) {
  return {
    id: String(record.id),
    patientId: String(record.patientId),
    category: String(record.category ?? "Geral"),
    description: String(record.description ?? ""),
    file: record.file ?? {}
  };
}

export function sanitizeMedicalRecord(record) {
  return {
    id: String(record.id),
    patientId: String(record.patientId),
    appointmentId: record.appointmentId ?? null,
    professionalId: record.professionalId ?? null,
    date: String(record.date ?? ""),
    scheduledTime: String(record.scheduledTime ?? ""),
    status: String(record.status ?? "Finalizado"),
    procedure: String(record.procedure ?? ""),
    startedAt: String(record.startedAt ?? ""),
    finishedAt: String(record.finishedAt ?? ""),
    durationMinutes: toNullableInt(record.durationMinutes),
    clinicalNotes: String(record.clinicalNotes ?? ""),
    recommendations: String(record.recommendations ?? ""),
    productsUsed: String(record.productsUsed ?? ""),
    nextReturn: String(record.nextReturn ?? ""),
    evolution: String(record.evolution ?? ""),
    createdAt: String(record.createdAt ?? new Date().toISOString()),
    updatedAt: String(record.updatedAt ?? new Date().toISOString())
  };
}

