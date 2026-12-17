-- Multi-clínica (tenant).
-- Migration aditiva: não apaga tabelas, colunas nem linhas.
-- Todos os dados que já existem passam a pertencer à "Clínica principal" (id fixo clinic_principal),
-- criada aqui somente quando o banco já tem algum usuário ou dado de negócio.

-- 1. Tabela de clínicas
CREATE TABLE "Clinic" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "tradeName" TEXT NOT NULL DEFAULT '',
    "document" TEXT NOT NULL DEFAULT '',
    "phone" TEXT NOT NULL DEFAULT '',
    "email" TEXT NOT NULL DEFAULT '',
    "address" TEXT NOT NULL DEFAULT '',
    "city" TEXT NOT NULL DEFAULT '',
    "state" TEXT NOT NULL DEFAULT '',
    "zipCode" TEXT NOT NULL DEFAULT '',
    "logoUrl" TEXT NOT NULL DEFAULT '',
    "status" TEXT NOT NULL DEFAULT 'TRIAL',
    "trialEndsAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Clinic_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "Clinic_status_idx" ON "Clinic"("status");
CREATE INDEX "Clinic_createdAt_idx" ON "Clinic"("createdAt");

INSERT INTO "Clinic" ("id", "name", "status", "createdAt", "updatedAt")
SELECT 'clinic_principal', 'Clínica principal', 'ACTIVE', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
WHERE EXISTS (SELECT 1 FROM "User")
   OR EXISTS (SELECT 1 FROM "Patient")
   OR EXISTS (SELECT 1 FROM "Professional")
   OR EXISTS (SELECT 1 FROM "Product")
   OR EXISTS (SELECT 1 FROM "Appointment")
   OR EXISTS (SELECT 1 FROM "FinancialEntry");

-- 2. Usuários: vínculo com clínica, status, administrador global e versão de sessão
ALTER TABLE "User"
  ADD COLUMN "clinicId" TEXT,
  ADD COLUMN "isPlatformAdmin" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "status" TEXT NOT NULL DEFAULT 'ACTIVE',
  ADD COLUMN "sessionVersion" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "lastLoginAt" TIMESTAMP(3);

UPDATE "User" SET "clinicId" = 'clinic_principal' WHERE "clinicId" IS NULL;

-- Papéis antigos (texto livre) para os códigos novos. Valor desconhecido vira o papel de menor acesso.
UPDATE "User" SET "role" = CASE
  WHEN "role" = 'Administrador' THEN 'CLINIC_ADMIN'
  WHEN "role" IN ('Recepção', 'Recepcao') THEN 'RECEPTIONIST'
  WHEN "role" = 'Profissional' THEN 'PROFESSIONAL'
  WHEN "role" IN ('CLINIC_ADMIN', 'RECEPTIONIST', 'PROFESSIONAL', 'FINANCIAL') THEN "role"
  ELSE 'RECEPTIONIST'
END;

ALTER TABLE "User" ALTER COLUMN "role" SET DEFAULT 'RECEPTIONIST';
CREATE INDEX "User_clinicId_idx" ON "User"("clinicId");
ALTER TABLE "User" ADD CONSTRAINT "User_clinicId_fkey"
  FOREIGN KEY ("clinicId") REFERENCES "Clinic"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- 3. clinicId em todas as tabelas de negócio: adiciona, preenche, torna obrigatório e cria a FK.
ALTER TABLE "Patient" ADD COLUMN "clinicId" TEXT;
UPDATE "Patient" SET "clinicId" = 'clinic_principal' WHERE "clinicId" IS NULL;
ALTER TABLE "Patient" ALTER COLUMN "clinicId" SET NOT NULL;
ALTER TABLE "Patient" ADD CONSTRAINT "Patient_clinicId_fkey"
  FOREIGN KEY ("clinicId") REFERENCES "Clinic"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "Patient_clinicId_fullName_idx" ON "Patient"("clinicId", "fullName");
CREATE INDEX "Patient_clinicId_status_idx" ON "Patient"("clinicId", "status");

ALTER TABLE "Professional" ADD COLUMN "clinicId" TEXT;
UPDATE "Professional" SET "clinicId" = 'clinic_principal' WHERE "clinicId" IS NULL;
ALTER TABLE "Professional" ALTER COLUMN "clinicId" SET NOT NULL;
ALTER TABLE "Professional" ADD CONSTRAINT "Professional_clinicId_fkey"
  FOREIGN KEY ("clinicId") REFERENCES "Clinic"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "Professional_clinicId_name_idx" ON "Professional"("clinicId", "name");

ALTER TABLE "Appointment" ADD COLUMN "clinicId" TEXT;
UPDATE "Appointment" SET "clinicId" = 'clinic_principal' WHERE "clinicId" IS NULL;
ALTER TABLE "Appointment" ALTER COLUMN "clinicId" SET NOT NULL;
ALTER TABLE "Appointment" ADD CONSTRAINT "Appointment_clinicId_fkey"
  FOREIGN KEY ("clinicId") REFERENCES "Clinic"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "Appointment_clinicId_date_time_idx" ON "Appointment"("clinicId", "date", "time");
CREATE INDEX "Appointment_clinicId_patientId_idx" ON "Appointment"("clinicId", "patientId");

-- Excluir um profissional não pode mais apagar a agenda dele em cascata.
ALTER TABLE "Appointment" DROP CONSTRAINT "Appointment_professionalId_fkey";
ALTER TABLE "Appointment" ADD CONSTRAINT "Appointment_professionalId_fkey"
  FOREIGN KEY ("professionalId") REFERENCES "Professional"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "MedicalRecord" ADD COLUMN "clinicId" TEXT;
UPDATE "MedicalRecord" SET "clinicId" = 'clinic_principal' WHERE "clinicId" IS NULL;
ALTER TABLE "MedicalRecord" ALTER COLUMN "clinicId" SET NOT NULL;
ALTER TABLE "MedicalRecord" ADD CONSTRAINT "MedicalRecord_clinicId_fkey"
  FOREIGN KEY ("clinicId") REFERENCES "Clinic"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "MedicalRecord_clinicId_patientId_idx" ON "MedicalRecord"("clinicId", "patientId");

ALTER TABLE "Payment" ADD COLUMN "clinicId" TEXT;
UPDATE "Payment" SET "clinicId" = 'clinic_principal' WHERE "clinicId" IS NULL;
ALTER TABLE "Payment" ALTER COLUMN "clinicId" SET NOT NULL;
ALTER TABLE "Payment" ADD CONSTRAINT "Payment_clinicId_fkey"
  FOREIGN KEY ("clinicId") REFERENCES "Clinic"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "Payment_clinicId_idx" ON "Payment"("clinicId");

ALTER TABLE "FinancialEntry" ADD COLUMN "clinicId" TEXT;
UPDATE "FinancialEntry" SET "clinicId" = 'clinic_principal' WHERE "clinicId" IS NULL;
ALTER TABLE "FinancialEntry" ALTER COLUMN "clinicId" SET NOT NULL;
ALTER TABLE "FinancialEntry" ADD CONSTRAINT "FinancialEntry_clinicId_fkey"
  FOREIGN KEY ("clinicId") REFERENCES "Clinic"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "FinancialEntry_clinicId_date_idx" ON "FinancialEntry"("clinicId", "date");
CREATE INDEX "FinancialEntry_clinicId_type_date_idx" ON "FinancialEntry"("clinicId", "type", "date");

ALTER TABLE "Product" ADD COLUMN "clinicId" TEXT;
UPDATE "Product" SET "clinicId" = 'clinic_principal' WHERE "clinicId" IS NULL;
ALTER TABLE "Product" ALTER COLUMN "clinicId" SET NOT NULL;
ALTER TABLE "Product" ADD CONSTRAINT "Product_clinicId_fkey"
  FOREIGN KEY ("clinicId") REFERENCES "Clinic"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "Product_clinicId_name_idx" ON "Product"("clinicId", "name");

ALTER TABLE "StockMovement" ADD COLUMN "clinicId" TEXT;
UPDATE "StockMovement" SET "clinicId" = 'clinic_principal' WHERE "clinicId" IS NULL;
ALTER TABLE "StockMovement" ALTER COLUMN "clinicId" SET NOT NULL;
ALTER TABLE "StockMovement" ADD CONSTRAINT "StockMovement_clinicId_fkey"
  FOREIGN KEY ("clinicId") REFERENCES "Clinic"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "StockMovement_clinicId_date_idx" ON "StockMovement"("clinicId", "date");

ALTER TABLE "AnamnesisRecord" ADD COLUMN "clinicId" TEXT;
UPDATE "AnamnesisRecord" SET "clinicId" = 'clinic_principal' WHERE "clinicId" IS NULL;
ALTER TABLE "AnamnesisRecord" ALTER COLUMN "clinicId" SET NOT NULL;
ALTER TABLE "AnamnesisRecord" ADD CONSTRAINT "AnamnesisRecord_clinicId_fkey"
  FOREIGN KEY ("clinicId") REFERENCES "Clinic"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "AnamnesisRecord_clinicId_patientId_idx" ON "AnamnesisRecord"("clinicId", "patientId");

ALTER TABLE "ContractRecord" ADD COLUMN "clinicId" TEXT;
UPDATE "ContractRecord" SET "clinicId" = 'clinic_principal' WHERE "clinicId" IS NULL;
ALTER TABLE "ContractRecord" ALTER COLUMN "clinicId" SET NOT NULL;
ALTER TABLE "ContractRecord" ADD CONSTRAINT "ContractRecord_clinicId_fkey"
  FOREIGN KEY ("clinicId") REFERENCES "Clinic"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "ContractRecord_clinicId_patientId_idx" ON "ContractRecord"("clinicId", "patientId");

ALTER TABLE "ProcedureRecord" ADD COLUMN "clinicId" TEXT;
UPDATE "ProcedureRecord" SET "clinicId" = 'clinic_principal' WHERE "clinicId" IS NULL;
ALTER TABLE "ProcedureRecord" ALTER COLUMN "clinicId" SET NOT NULL;
ALTER TABLE "ProcedureRecord" ADD CONSTRAINT "ProcedureRecord_clinicId_fkey"
  FOREIGN KEY ("clinicId") REFERENCES "Clinic"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "ProcedureRecord_clinicId_date_idx" ON "ProcedureRecord"("clinicId", "date");

ALTER TABLE "PatientFileRecord" ADD COLUMN "clinicId" TEXT;
UPDATE "PatientFileRecord" SET "clinicId" = 'clinic_principal' WHERE "clinicId" IS NULL;
ALTER TABLE "PatientFileRecord" ALTER COLUMN "clinicId" SET NOT NULL;
ALTER TABLE "PatientFileRecord" ADD CONSTRAINT "PatientFileRecord_clinicId_fkey"
  FOREIGN KEY ("clinicId") REFERENCES "Clinic"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "PatientFileRecord_clinicId_patientId_idx" ON "PatientFileRecord"("clinicId", "patientId");

-- 4. Auditoria
CREATE TABLE "AuditLog" (
    "id" TEXT NOT NULL,
    "clinicId" TEXT,
    "actorUserId" TEXT,
    "actorEmail" TEXT NOT NULL DEFAULT '',
    "action" TEXT NOT NULL,
    "entityType" TEXT NOT NULL,
    "entityId" TEXT NOT NULL DEFAULT '',
    "summary" TEXT NOT NULL DEFAULT '',
    "metadata" JSONB NOT NULL DEFAULT '{}',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "AuditLog_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "AuditLog_clinicId_createdAt_idx" ON "AuditLog"("clinicId", "createdAt");
CREATE INDEX "AuditLog_createdAt_idx" ON "AuditLog"("createdAt");
ALTER TABLE "AuditLog" ADD CONSTRAINT "AuditLog_clinicId_fkey"
  FOREIGN KEY ("clinicId") REFERENCES "Clinic"("id") ON DELETE SET NULL ON UPDATE CASCADE;
