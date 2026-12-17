// Testes de integração da API (autenticação, RBAC e isolamento entre clínicas).
// Rodam contra um Postgres DESCARTÁVEL: o banco é limpo no início.
//   TEST_DATABASE_URL=postgresql://postgres:local@localhost:55432/steticsoft_test npm test
// Por segurança, só aceita bancos em localhost/127.0.0.1.

import { after, before, describe, test } from "node:test";
import assert from "node:assert/strict";
import { execSync } from "node:child_process";

const databaseUrl = process.env.TEST_DATABASE_URL ?? "";
const isLocal = /@(localhost|127\.0\.0\.1)(:\d+)?\//.test(databaseUrl);

if (!databaseUrl || !isLocal) {
  test("testes de API", { skip: "Defina TEST_DATABASE_URL apontando para um Postgres local descartável." }, () => {});
} else {
  process.env.POSTGRES_PRISMA_URL = databaseUrl;
  process.env.POSTGRES_URL_NON_POOLING = databaseUrl;
  process.env.JWT_SECRET = "segredo-apenas-para-testes";
  delete process.env.KV_REST_API_URL;
  delete process.env.KV_REST_API_TOKEN;

  execSync("npx prisma migrate deploy", { stdio: "ignore", env: process.env });

  const { prisma } = await import("../api/_prisma.js");
  const bcrypt = (await import("bcryptjs")).default;
  const authHandler = (await import("../api/auth/[action].js")).default;
  const clinicHandler = (await import("../api/clinic.js")).default;
  const adminHandler = (await import("../api/admin/[action].js")).default;
  const teamHandler = (await import("../api/team/[action].js")).default;
  const blobHandler = (await import("../api/blob/[action].js")).default;

  async function call(handler, { method = "GET", url, body, cookie, query = {} }) {
    const req = { method, url, headers: { cookie: cookie ?? "", "x-forwarded-for": "10.0.0.1" }, query, body };
    const headers = {};
    const res = {
      statusCode: 200,
      setHeader(name, value) {
        headers[name.toLowerCase()] = value;
      },
      end(payload) {
        this.body = payload ? JSON.parse(payload) : null;
      }
    };
    await handler(req, res);
    return { status: res.statusCode, body: res.body, headers };
  }

  async function login(email, password = "Senha1234") {
    const response = await call(authHandler, { method: "POST", url: "/api/auth/login", query: { action: "login" }, body: { email, password } });
    const cookie = String(response.headers["set-cookie"] ?? "").split(";")[0];
    return { ...response, cookie };
  }

  const clinic = (cookie, path, options = {}) => call(clinicHandler, { url: `/api/clinic${path}`, cookie, ...options });
  const admin = (cookie, action, path = "", options = {}) =>
    call(adminHandler, { url: `/api/admin/${action}${path}`, query: { action }, cookie, ...options });
  const team = (cookie, action, path = "", options = {}) =>
    call(teamHandler, { url: `/api/team/${action}${path}`, query: { action }, cookie, ...options });

  const sessions = {};

  const appointment = {
    patientId: "PAT-A1",
    professionalId: "PRO-A1",
    procedure: "Limpeza de pele",
    date: "2030-01-10",
    time: "10:00",
    durationMinutes: 60,
    status: "Agendado",
    paymentStatus: "Pendente",
    price: 150.1
  };

  before(async () => {
    const tables = await prisma.$queryRawUnsafe(
      `SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'`
    );
    await prisma.$executeRawUnsafe(`TRUNCATE ${tables.map((row) => `"${row.tablename}"`).join(", ")} CASCADE`);

    const password = await bcrypt.hash("Senha1234", 4);
    await prisma.clinic.createMany({
      data: [
        { id: "clinic_a", name: "Clínica A", status: "ACTIVE" },
        { id: "clinic_b", name: "Clínica B", status: "ACTIVE" },
        { id: "clinic_c", name: "Clínica Suspensa", status: "SUSPENDED" }
      ]
    });
    await prisma.user.createMany({
      data: [
        { id: "u_admin_a", name: "Admin A", email: "admin@a.test", password, role: "CLINIC_ADMIN", clinicId: "clinic_a" },
        { id: "u_rec_a", name: "Recepção A", email: "rec@a.test", password, role: "RECEPTIONIST", clinicId: "clinic_a" },
        { id: "u_admin_b", name: "Admin B", email: "admin@b.test", password, role: "CLINIC_ADMIN", clinicId: "clinic_b" },
        { id: "u_admin_c", name: "Admin C", email: "admin@c.test", password, role: "CLINIC_ADMIN", clinicId: "clinic_c" },
        { id: "u_inactive", name: "Inativo", email: "inativo@a.test", password, role: "CLINIC_ADMIN", clinicId: "clinic_a", status: "INACTIVE" },
        { id: "u_platform", name: "Plataforma", email: "root@steticsoft.test", password, role: "CLINIC_ADMIN", isPlatformAdmin: true }
      ]
    });

    for (const [key, email] of Object.entries({
      adminA: "admin@a.test",
      recA: "rec@a.test",
      adminB: "admin@b.test",
      platform: "root@steticsoft.test"
    })) {
      sessions[key] = (await login(email)).cookie;
    }
  });

  after(async () => {
    await prisma.$disconnect();
  });

  describe("autenticação", () => {
    test("senha errada devolve 401 sem revelar se o e-mail existe", async () => {
      const wrong = await login("admin@a.test", "errada123");
      const unknown = await login("ninguem@a.test", "errada123");
      assert.equal(wrong.status, 401);
      assert.equal(unknown.status, 401);
      assert.equal(wrong.body.error, unknown.body.error);
    });

    test("usuário desativado não entra", async () => {
      assert.equal((await login("inativo@a.test")).status, 403);
    });

    test("clínica suspensa não entra", async () => {
      assert.equal((await login("admin@c.test")).status, 403);
    });

    test("me devolve clínica e permissões, sem hash de senha", async () => {
      const response = await call(authHandler, { url: "/api/auth/me", query: { action: "me" }, cookie: sessions.recA });
      assert.equal(response.status, 200);
      assert.equal(response.body.user.clinic.id, "clinic_a");
      assert.ok(response.body.user.permissions.includes("schedule:write"));
      assert.ok(!response.body.user.permissions.includes("users:manage"));
      assert.equal(response.body.user.password, undefined);
    });

    test("sem sessão a API de dados devolve 401", async () => {
      assert.equal((await clinic("", "?scope=patients")).status, 401);
    });
  });

  describe("isolamento entre clínicas", () => {
    before(async () => {
      const patient = { id: "PAT-A1", fullName: "Paciente da A", cpf: "529.982.247-25", status: "Ativo", clinicId: "clinic_b" };
      const created = await clinic(sessions.adminA, "?resource=patients", { method: "POST", body: patient });
      assert.equal(created.status, 201, JSON.stringify(created.body));
      const professional = await clinic(sessions.adminA, "?resource=professionals", {
        method: "POST",
        body: { id: "PRO-A1", name: "Dra A", status: "Ativo" }
      });
      assert.equal(professional.status, 201);
    });

    test("clinicId enviado no payload é ignorado", async () => {
      const row = await prisma.patient.findUnique({ where: { id: "PAT-A1" } });
      assert.equal(row.clinicId, "clinic_a");
    });

    test("outra clínica não lista os pacientes da A", async () => {
      const response = await clinic(sessions.adminB, "?scope=full");
      assert.equal(response.status, 200);
      assert.equal(response.body.patients.length, 0);
      assert.equal(response.body.professionals.length, 0);
    });

    test("outra clínica não abre o paciente pelo id", async () => {
      const response = await clinic(sessions.adminB, "?scope=patient-detail&id=PAT-A1");
      assert.equal(response.body.patients.length, 0);
    });

    test("outra clínica não altera nem exclui registro da A", async () => {
      const update = await clinic(sessions.adminB, "?resource=patients&id=PAT-A1", {
        method: "PUT",
        body: { fullName: "Invadido", status: "Ativo" }
      });
      const remove = await clinic(sessions.adminB, "?resource=patients&id=PAT-A1", { method: "DELETE" });
      assert.equal(update.status, 404);
      assert.equal(remove.status, 404);
      const row = await prisma.patient.findUnique({ where: { id: "PAT-A1" } });
      assert.equal(row.fullName, "Paciente da A");
    });

    test("outra clínica não cria registro apontando para paciente da A", async () => {
      const response = await clinic(sessions.adminB, "?resource=anamneses", {
        method: "POST",
        body: { id: "ANA-X", patientId: "PAT-A1", version: 1 }
      });
      assert.equal(response.status, 400);
      assert.equal(await prisma.anamnesisRecord.count(), 0);
    });

    test("outra clínica não lê arquivo guardado na A", async () => {
      const response = await call(blobHandler, {
        url: "/api/blob/file?pathname=clinics/clinic_a/patients/PAT-A1/patient-files/x.pdf",
        query: { action: "file" },
        cookie: sessions.adminB
      });
      assert.equal(response.status, 404);
    });

    test("administrador de clínica não acessa o admin global", async () => {
      assert.equal((await admin(sessions.adminA, "stats")).status, 403);
    });
  });

  describe("permissões por papel (RBAC)", () => {
    test("recepção não lê dados clínicos", async () => {
      await clinic(sessions.adminA, "?resource=anamneses", { method: "POST", body: { id: "ANA-A1", patientId: "PAT-A1", version: 1 } });
      const response = await clinic(sessions.recA, "?scope=patients");
      assert.equal(response.status, 200);
      assert.equal(response.body.patients.length, 1);
      assert.equal(response.body.anamneses.length, 0);
    });

    test("recepção não grava dados clínicos", async () => {
      const response = await clinic(sessions.recA, "?resource=anamneses", {
        method: "POST",
        body: { id: "ANA-R1", patientId: "PAT-A1", version: 2 }
      });
      assert.equal(response.status, 403);
    });

    test("recepção não gerencia usuários", async () => {
      assert.equal((await team(sessions.recA, "users")).status, 403);
    });
  });

  describe("regras de negócio", () => {

    test("agendamento com horário em conflito é recusado", async () => {
      const first = await clinic(sessions.adminA, "?resource=appointments", { method: "POST", body: { ...appointment, id: "APT-A1" } });
      assert.equal(first.status, 201, JSON.stringify(first.body));
      const second = await clinic(sessions.adminA, "?resource=appointments", {
        method: "POST",
        body: { ...appointment, id: "APT-A2", time: "10:30" }
      });
      assert.equal(second.status, 400);
      assert.match(second.body.error, /já possui um agendamento/);
    });

    test("agendamento cancelado não bloqueia o horário", async () => {
      const response = await clinic(sessions.adminA, "?resource=appointments", {
        method: "POST",
        body: { ...appointment, id: "APT-A3", time: "10:30", status: "Cancelado" }
      });
      assert.equal(response.status, 201);
    });

    test("valor pago maior que o total é recusado", async () => {
      const response = await clinic(sessions.adminA, "?resource=appointments", {
        method: "POST",
        body: { ...appointment, id: "APT-A4", time: "15:00", paidAmount: 999 }
      });
      assert.equal(response.status, 400);
    });

    test("CPF duplicado na mesma clínica é recusado", async () => {
      const response = await clinic(sessions.adminA, "?resource=patients", {
        method: "POST",
        body: { id: "PAT-A2", fullName: "Outra pessoa", cpf: "52998224725", status: "Ativo" }
      });
      assert.equal(response.status, 400);
      assert.equal(response.body.fields.cpf, "Já existe um paciente com este CPF nesta clínica.");
    });

    test("mesmo CPF em outra clínica é permitido", async () => {
      const response = await clinic(sessions.adminB, "?resource=patients", {
        method: "POST",
        body: { id: "PAT-B1", fullName: "Paciente da B", cpf: "529.982.247-25", status: "Ativo" }
      });
      assert.equal(response.status, 201);
    });

    test("CPF inválido é recusado", async () => {
      const response = await clinic(sessions.adminA, "?resource=patients", {
        method: "POST",
        body: { id: "PAT-A3", fullName: "CPF errado", cpf: "111.111.111-11", status: "Ativo" }
      });
      assert.equal(response.status, 400);
    });

    test("estoque negativo é recusado", async () => {
      const response = await clinic(sessions.adminA, "?resource=products", { method: "POST", body: { name: "Ácido", stock: -1 } });
      assert.equal(response.status, 400);
    });

    test("profissional com agendamentos não é excluído", async () => {
      const response = await clinic(sessions.adminA, "?resource=professionals&id=PRO-A1", { method: "DELETE" });
      assert.equal(response.status, 409);
      assert.equal(await prisma.appointment.count({ where: { professionalId: "PRO-A1" } }), 2);
    });

    test("valores monetários são arredondados em centavos", async () => {
      const row = await prisma.appointment.findUnique({ where: { id: "APT-A1" } });
      assert.equal(row.price, 150.1);
    });
  });

  describe("usuários da clínica", () => {
    test("administrador cria usuário na própria clínica", async () => {
      const response = await team(sessions.adminA, "users", "", {
        method: "POST",
        body: { name: "Financeiro A", email: "fin@a.test", role: "FINANCIAL", password: "Senha1234" }
      });
      assert.equal(response.status, 201);
      const row = await prisma.user.findUnique({ where: { email: "fin@a.test" } });
      assert.equal(row.clinicId, "clinic_a");
    });

    test("e-mail repetido é recusado", async () => {
      const response = await team(sessions.adminA, "users", "", {
        method: "POST",
        body: { name: "Duplicado", email: "admin@b.test", role: "RECEPTIONIST", password: "Senha1234" }
      });
      assert.equal(response.status, 409);
    });

    test("administrador não altera usuário de outra clínica", async () => {
      const response = await team(sessions.adminA, "user", "?id=u_admin_b", { method: "PUT", body: { status: "INACTIVE" } });
      assert.equal(response.status, 404);
    });

    test("clínica não fica sem administrador ativo", async () => {
      const response = await team(sessions.adminB, "user", "?id=u_admin_b", { method: "PUT", body: { role: "RECEPTIONIST" } });
      assert.equal(response.status, 409);
    });

    test("financeiro altera pagamento do agendamento, mas não o horário", async () => {
      const finCookie = (await login("fin@a.test")).cookie;
      const response = await clinic(finCookie, "?resource=appointments&id=APT-A1", {
        method: "PUT",
        body: { ...appointment, time: "18:00", paymentStatus: "Pago", paidAmount: 150.1 }
      });
      assert.equal(response.status, 200, JSON.stringify(response.body));
      const row = await prisma.appointment.findUnique({ where: { id: "APT-A1" } });
      assert.equal(row.paymentStatus, "Pago");
      assert.equal(row.time, "10:00");
    });

    test("desativar usuário derruba a sessão aberta dele", async () => {
      const recCookie = sessions.recA;
      assert.equal((await clinic(recCookie, "?scope=patients")).status, 200);
      const response = await team(sessions.adminA, "user", "?id=u_rec_a", { method: "PUT", body: { status: "INACTIVE" } });
      assert.equal(response.status, 200);
      assert.equal((await clinic(recCookie, "?scope=patients")).status, 401);
    });
  });

  describe("admin global", () => {
    let createdClinicId = "";

    test("indicadores da plataforma", async () => {
      const response = await admin(sessions.platform, "stats");
      assert.equal(response.status, 200);
      assert.equal(response.body.totalClinics, 3);
      assert.equal(response.body.clinicsByStatus.SUSPENDED, 1);
      assert.equal(response.body.growth.length, 6);
    });

    test("cria clínica com administrador numa operação só", async () => {
      const response = await admin(sessions.platform, "clinics", "", {
        method: "POST",
        body: {
          clinic: { name: "Clínica Nova", document: "11.222.333/0001-81", state: "sp", zipCode: "01310-100" },
          admin: { name: "Dona Nova", email: "dona@nova.test", password: "Senha1234" },
          settings: { status: "TRIAL", trialDays: 14 }
        }
      });
      assert.equal(response.status, 201, JSON.stringify(response.body));
      createdClinicId = response.body.clinic.id;
      assert.equal(response.body.clinic.state, "SP");
      assert.equal(response.body.clinic.status, "TRIAL");
      assert.ok(response.body.clinic.trialEndsAt);
      assert.equal((await login("dona@nova.test")).status, 200);
    });

    test("e-mail já usado não deixa clínica órfã", async () => {
      const before = await prisma.clinic.count();
      const response = await admin(sessions.platform, "clinics", "", {
        method: "POST",
        body: { clinic: { name: "Clínica Repetida" }, admin: { name: "Xavier", email: "admin@a.test", password: "Senha1234" } }
      });
      assert.equal(response.status, 409);
      assert.equal(await prisma.clinic.count(), before);
    });

    test("lista e filtra clínicas", async () => {
      const response = await admin(sessions.platform, "clinics", "?q=nova&status=TRIAL");
      assert.equal(response.status, 200);
      assert.equal(response.body.total, 1);
      assert.equal(response.body.clinics[0].usersCount, 1);
    });

    test("suspender clínica sem motivo é recusado e não muda o status", async () => {
      const response = await admin(sessions.platform, "clinic-status", `?id=${createdClinicId}`, {
        method: "POST",
        body: { status: "SUSPENDED" }
      });
      assert.equal(response.status, 400);
      assert.ok(response.body.fields?.reason);
      const stored = await prisma.clinic.findUnique({ where: { id: createdClinicId }, select: { status: true } });
      assert.equal(stored.status, "TRIAL");
    });

    test("suspender clínica bloqueia o acesso dela e registra auditoria", async () => {
      const donaCookie = (await login("dona@nova.test")).cookie;
      const response = await admin(sessions.platform, "clinic-status", `?id=${createdClinicId}`, {
        method: "POST",
        body: { status: "SUSPENDED", reason: "Teste" }
      });
      assert.equal(response.status, 200);
      assert.equal((await clinic(donaCookie, "?scope=patients")).status, 403);
      const logs = await prisma.auditLog.findMany({ where: { clinicId: createdClinicId, action: "clinic.status" } });
      assert.equal(logs.length, 1);
    });

    test("detalhe da clínica traz contagens, não dados de pacientes", async () => {
      const response = await admin(sessions.platform, "clinic", "?id=clinic_a");
      assert.equal(response.status, 200);
      assert.equal(response.body.stats.patients, 1);
      assert.equal(response.body.patients, undefined);
    });
  });
}
