import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

// Clínica criada pela migration 000007 para os dados anteriores ao multi-clínica.
const defaultClinicId = "clinic_principal";

// Cria ou atualiza o usuário informado em ADMIN_EMAIL / ADMIN_PASSWORD.
// - Sem ADMIN_CLINIC_ID, o usuário fica na clínica principal (criada se ainda não existir).
// - Com ADMIN_PLATFORM=true, o usuário também vira administrador global do SteticSoft (/admin).
async function main() {
  const adminEmail = String(process.env.ADMIN_EMAIL ?? "").trim().toLowerCase();
  const adminPassword = String(process.env.ADMIN_PASSWORD ?? "");
  const isPlatformAdmin = process.env.ADMIN_PLATFORM === "true";
  const clinicId = String(process.env.ADMIN_CLINIC_ID ?? "").trim() || defaultClinicId;

  if (!adminEmail || !adminPassword) {
    throw new Error("Defina ADMIN_EMAIL e ADMIN_PASSWORD antes de executar o seed.");
  }

  if (adminPassword.length < 8) {
    throw new Error("ADMIN_PASSWORD deve ter pelo menos 8 caracteres.");
  }

  if (clinicId === defaultClinicId) {
    await prisma.clinic.upsert({
      where: { id: defaultClinicId },
      update: {},
      create: { id: defaultClinicId, name: "Clínica principal", status: "ACTIVE" }
    });
  } else if (!(await prisma.clinic.findUnique({ where: { id: clinicId }, select: { id: true } }))) {
    throw new Error("ADMIN_CLINIC_ID não corresponde a nenhuma clínica.");
  }

  const password = await bcrypt.hash(adminPassword, 12);

  await prisma.user.upsert({
    where: { email: adminEmail },
    // Troca de senha encerra as sessões abertas; o vínculo com a clínica existente é mantido.
    update: { password, status: "ACTIVE", sessionVersion: { increment: 1 }, ...(isPlatformAdmin ? { isPlatformAdmin: true } : {}) },
    create: {
      name: "Administrador",
      email: adminEmail,
      password,
      role: "CLINIC_ADMIN",
      clinicId,
      isPlatformAdmin
    }
  });

  if (process.env.SEED_SAMPLE_DATA !== "true") return;

  await prisma.professional.upsert({
    where: { id: "PRO-SEED-ANDRESSA" },
    update: {},
    create: {
      id: "PRO-SEED-ANDRESSA",
      clinicId,
      name: "Dra Andressa",
      specialty: "Estetica facial",
      role: "Profissional",
      commissionRate: "30%",
      nextShift: "Segunda a sexta",
      phone: "",
      email: "",
      council: "",
      status: "Ativo"
    }
  });
}

main()
  .then(async () => {
    await prisma.$disconnect();
  })
  .catch(async (error) => {
    console.error(error);
    await prisma.$disconnect();
    process.exit(1);
  });
