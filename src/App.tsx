import {
  BarChart3,
  Building2,
  CalendarDays,
  LayoutDashboard,
  Package,
  Settings,
  ShieldCheck,
  Stethoscope,
  UserCog,
  Users,
  Wallet
} from "lucide-react";
import { ReactNode } from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { Layout, NavItem } from "./components/Layout";
import { ConfirmProvider } from "./components/ui/ConfirmDialog";
import { ErrorState } from "./components/ui/EmptyState";
import { ToastProvider } from "./components/ui/Toast";
import { AuthProvider, AuthUser, useAuth } from "./hooks/useAuth";
import { useClinicData } from "./hooks/useClinicData";
import { AdminClinicDetailPage } from "./pages/admin/AdminClinicDetailPage";
import { AdminClinicsPage } from "./pages/admin/AdminClinicsPage";
import { AdminDashboardPage } from "./pages/admin/AdminDashboardPage";
import { AuthPage } from "./pages/AuthPage";
import { DashboardPage } from "./pages/DashboardPage";
import { FinancePage } from "./pages/FinancePage";
import { PatientDetailsPage } from "./pages/PatientDetailsPage";
import { PatientsPage } from "./pages/PatientsPage";
import { PasswordResetPage } from "./pages/PasswordResetPage";
import { ProductsPage } from "./pages/ProductsPage";
import { ProfessionalsPage } from "./pages/ProfessionalsPage";
import { SchedulePage } from "./pages/SchedulePage";
import { SettingsPage } from "./pages/team/SettingsPage";
import { UsersPage } from "./pages/team/UsersPage";
import { Permission, isClinicRole, roleLabels } from "./utils/roles";

function LoadingScreen() {
  return (
    <main className="auth-page">
      <div className="auth-loading" role="status">
        Carregando...
      </div>
    </main>
  );
}

function PublicRoute({ children }: { children: JSX.Element }) {
  const { user, isCheckingSession } = useAuth();

  if (isCheckingSession) return <LoadingScreen />;
  if (user) return <Navigate to={user.clinic ? "/" : "/admin"} replace />;
  return children;
}

function ProtectedApp() {
  const { user, isCheckingSession, logout } = useAuth();

  if (isCheckingSession) return <LoadingScreen />;
  if (!user) return <Navigate to="/login" replace />;

  const handleLogout = () => {
    void logout().then(() => {
      window.location.href = "/login";
    });
  };

  return (
    <Routes>
      <Route path="/admin/*" element={user.isPlatformAdmin ? <AdminArea user={user} onLogout={handleLogout} /> : <Navigate to="/" replace />} />
      <Route path="/*" element={user.clinic ? <ClinicArea user={user} onLogout={handleLogout} /> : <NoClinic user={user} onLogout={handleLogout} />} />
    </Routes>
  );
}

// Usuário sem clínica: o admin da plataforma vai para /admin; qualquer outro caso é conta incompleta.
function NoClinic({ user, onLogout }: { user: AuthUser; onLogout: () => void }) {
  if (user.isPlatformAdmin) return <Navigate to="/admin" replace />;

  return (
    <main className="auth-page">
      <div className="auth-loading" role="alert">
        <p>Seu usuário não está vinculado a nenhuma clínica. Fale com o administrador.</p>
        <button className="ui-button ui-button-secondary" type="button" onClick={onLogout}>
          Sair
        </button>
      </div>
    </main>
  );
}

type NavDefinition = NavItem & { permission?: Permission };

const clinicNav: NavDefinition[] = [
  { to: "/", label: "Painel", icon: BarChart3, end: true },
  { to: "/agenda", label: "Agendamentos", icon: CalendarDays, permission: "schedule:read" },
  { to: "/pacientes", label: "Pacientes", icon: Users, permission: "patients:read" },
  { to: "/financeiro", label: "Financeiro", icon: Wallet, permission: "finance:read" },
  { to: "/produtos", label: "Produtos", icon: Package, permission: "inventory:read" },
  { to: "/profissionais", label: "Profissionais", icon: Stethoscope, permission: "professionals:read" },
  { to: "/usuarios", label: "Usuários", icon: UserCog, permission: "users:manage" },
  { to: "/configuracoes", label: "Configurações", icon: Settings, permission: "settings:manage" }
];

const adminNav: NavItem[] = [
  { to: "/admin", label: "Painel", icon: LayoutDashboard, end: true },
  { to: "/admin/clinicas", label: "Clínicas", icon: Building2 }
];

// O backend recusa a operação de qualquer forma; aqui só evita mostrar uma tela que daria erro.
function RequirePermission({ permission, children }: { permission: Permission; children: ReactNode }) {
  const { can } = useAuth();
  if (!can(permission)) return <Navigate to="/" replace />;
  return <>{children}</>;
}

function AdminArea({ user, onLogout }: { user: AuthUser; onLogout: () => void }) {
  return (
    <Layout
      onLogout={onLogout}
      navItems={adminNav}
      sectionLabel="Administração"
      accountTitle="Admin da plataforma"
      accountSubtitle={user.name}
      footerLink={user.clinic ? { to: "/", label: `Ir para ${user.clinic.name}`, icon: Building2 } : undefined}
    >
      <Routes>
        <Route index element={<AdminDashboardPage />} />
        <Route path="clinicas" element={<AdminClinicsPage />} />
        <Route path="clinicas/:clinicId" element={<AdminClinicDetailPage />} />
        <Route path="*" element={<Navigate to="/admin" replace />} />
      </Routes>
    </Layout>
  );
}

function ClinicArea({ user, onLogout }: { user: AuthUser; onLogout: () => void }) {
  const { can } = useAuth();
  const clinicData = useClinicData();
  const navItems = clinicNav.filter((item) => !item.permission || can(item.permission));
  const roleLabel = isClinicRole(user.role) ? roleLabels[user.role] : user.role;

  return (
    <Layout
      onLogout={onLogout}
      navItems={navItems}
      sectionLabel="Menu"
      accountTitle={user.clinic?.name ?? "Clínica"}
      accountSubtitle={`${user.name} · ${roleLabel}`}
      footerLink={user.isPlatformAdmin ? { to: "/admin", label: "Admin da plataforma", icon: ShieldCheck } : undefined}
    >
      {clinicData.isLoading ? <div className="ui-loading-bar" role="progressbar" aria-label="Carregando dados" /> : null}
      {clinicData.loadError && !clinicData.isLoading ? <ErrorState message={clinicData.loadError} onRetry={clinicData.reload} /> : null}
      <Routes>
        <Route
          path="/"
          element={
            <DashboardPage
              isLoadingData={clinicData.isLoading}
              loadError={clinicData.loadError}
              patients={clinicData.patients}
              professionals={clinicData.professionals}
              appointments={clinicData.appointments}
              anamneses={clinicData.anamneses}
              financialEntries={clinicData.financialEntries}
              updateAppointment={clinicData.updateAppointment}
            />
          }
        />
        <Route
          path="/pacientes"
          element={
            <RequirePermission permission="patients:read">
              <PatientsPage
                patients={clinicData.patients}
                anamneses={clinicData.anamneses}
                contracts={clinicData.contracts}
                procedures={clinicData.procedures}
                medicalRecords={clinicData.medicalRecords}
                professionals={clinicData.professionals}
                createPatient={clinicData.createPatient}
                updatePatient={clinicData.updatePatient}
                deletePatient={clinicData.deletePatient}
                createAnamnesis={clinicData.createAnamnesis}
                updateAnamnesis={clinicData.updateAnamnesis}
                deleteAnamnesis={clinicData.deleteAnamnesis}
                createContract={clinicData.createContract}
                updateContract={clinicData.updateContract}
                deleteContract={clinicData.deleteContract}
                createProcedure={clinicData.createProcedure}
                updateProcedure={clinicData.updateProcedure}
                deleteProcedure={clinicData.deleteProcedure}
              />
            </RequirePermission>
          }
        />
        <Route
          path="/pacientes/:patientId"
          element={
            <RequirePermission permission="patients:read">
              <PatientDetailsPage
                patients={clinicData.patients}
                anamneses={clinicData.anamneses}
                contracts={clinicData.contracts}
                procedures={clinicData.procedures}
                patientFiles={clinicData.patientFiles}
                professionals={clinicData.professionals}
                medicalRecords={clinicData.medicalRecords}
                isLoadingHistory={clinicData.isLoading}
                historyError={clinicData.loadError}
                createAnamnesis={clinicData.createAnamnesis}
                updateAnamnesis={clinicData.updateAnamnesis}
                deleteAnamnesis={clinicData.deleteAnamnesis}
                createContract={clinicData.createContract}
                updateContract={clinicData.updateContract}
                deleteContract={clinicData.deleteContract}
                createProcedure={clinicData.createProcedure}
                updateProcedure={clinicData.updateProcedure}
                deleteProcedure={clinicData.deleteProcedure}
                createPatientFile={clinicData.createPatientFile}
                updatePatientFile={clinicData.updatePatientFile}
                deletePatientFile={clinicData.deletePatientFile}
              />
            </RequirePermission>
          }
        />
        <Route
          path="/agenda"
          element={
            <RequirePermission permission="schedule:read">
              <SchedulePage
                patients={clinicData.patients}
                professionals={clinicData.professionals}
                appointments={clinicData.appointments}
                medicalRecords={clinicData.medicalRecords}
                createAppointment={clinicData.createAppointment}
                updateAppointment={clinicData.updateAppointment}
                deleteAppointment={clinicData.deleteAppointment}
                createMedicalRecord={clinicData.createMedicalRecord}
              />
            </RequirePermission>
          }
        />
        <Route
          path="/financeiro"
          element={
            <RequirePermission permission="finance:read">
              <FinancePage
                patients={clinicData.patients}
                appointments={clinicData.appointments}
                professionals={clinicData.professionals}
                products={clinicData.products}
                financialEntries={clinicData.financialEntries}
                updateFinancialStatus={clinicData.updateFinancialStatus}
                updateFinancialEntry={clinicData.updateFinancialEntry}
              />
            </RequirePermission>
          }
        />
        <Route
          path="/produtos"
          element={
            <RequirePermission permission="inventory:read">
              <ProductsPage
                products={clinicData.products}
                createProduct={clinicData.createProduct}
                updateProduct={clinicData.updateProduct}
                deleteProduct={clinicData.deleteProduct}
              />
            </RequirePermission>
          }
        />
        <Route
          path="/profissionais"
          element={
            <RequirePermission permission="professionals:read">
              <ProfessionalsPage
                professionals={clinicData.professionals}
                createProfessional={clinicData.createProfessional}
                updateProfessional={clinicData.updateProfessional}
                deleteProfessional={clinicData.deleteProfessional}
              />
            </RequirePermission>
          }
        />
        <Route
          path="/usuarios"
          element={
            <RequirePermission permission="users:manage">
              <UsersPage />
            </RequirePermission>
          }
        />
        <Route
          path="/configuracoes"
          element={
            <RequirePermission permission="settings:manage">
              <SettingsPage />
            </RequirePermission>
          }
        />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Layout>
  );
}

function App() {
  return (
    <BrowserRouter>
      <ToastProvider>
        <ConfirmProvider>
          <AuthProvider>
            <Routes>
              <Route
                path="/login"
                element={
                  <PublicRoute>
                    <AuthPage mode="login" />
                  </PublicRoute>
                }
              />
              <Route path="/cadastro" element={<Navigate to="/login" replace />} />
              <Route
                path="/esqueci-senha"
                element={
                  <PublicRoute>
                    <PasswordResetPage mode="request" />
                  </PublicRoute>
                }
              />
              <Route
                path="/redefinir-senha"
                element={
                  <PublicRoute>
                    <PasswordResetPage mode="reset" />
                  </PublicRoute>
                }
              />
              <Route path="/*" element={<ProtectedApp />} />
            </Routes>
          </AuthProvider>
        </ConfirmProvider>
      </ToastProvider>
    </BrowserRouter>
  );
}

export default App;
