import { ArrowLeft, Plus, RefreshCw, Stethoscope, Users } from "lucide-react";
import { FormEvent, KeyboardEvent, useCallback, useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ClinicDetailResponse, ClinicFormData, ClinicProfile, ClinicUser, clinicToForm } from "../../accountTypes";
import { AuditLogList } from "../../components/accounts/AuditLogList";
import { ClinicFormErrors, ClinicFormFields, clinicFormPayload, validateClinicForm } from "../../components/accounts/ClinicFormFields";
import { CreateUserModal } from "../../components/accounts/UserModals";
import { UsersTable } from "../../components/accounts/UsersTable";
import { EmptyState, ErrorState, SkeletonRows } from "../../components/ui/EmptyState";
import { useToast } from "../../components/ui/Toast";
import { useAuth } from "../../hooks/useAuth";
import { ApiError, apiRequest, errorMessage } from "../../utils/api";
import { formatDateTime, formatTimestampDate } from "../../utils/format";
import { clinicStatusLabels, clinicStatusTone } from "../../utils/roles";
import { formatDocument, formatPhone, formatZipCode, hasErrors } from "../../utils/validators";
import { ChangeClinicStatusModal } from "./ChangeClinicStatusModal";

const tabs = [
  { id: "overview", label: "Visão geral" },
  { id: "users", label: "Usuários" },
  { id: "professionals", label: "Profissionais" },
  { id: "activity", label: "Pacientes e agenda" },
  { id: "plan", label: "Plano e status" },
  { id: "settings", label: "Dados cadastrais" },
  { id: "logs", label: "Histórico" }
] as const;

type TabId = (typeof tabs)[number]["id"];

const numberFormatter = new Intl.NumberFormat("pt-BR");

export function AdminClinicDetailPage() {
  const { clinicId = "" } = useParams();
  const { user: currentUser } = useAuth();
  const [detail, setDetail] = useState<ClinicDetailResponse | null>(null);
  const [loadError, setLoadError] = useState("");
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [activeTab, setActiveTab] = useState<TabId>("overview");
  const [isChangingStatus, setIsChangingStatus] = useState(false);
  const [isCreatingUser, setIsCreatingUser] = useState(false);
  const tabRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  const load = useCallback(async () => {
    setIsRefreshing(true);
    setLoadError("");
    try {
      setDetail(await apiRequest<ClinicDetailResponse>(`/api/admin/clinic?id=${encodeURIComponent(clinicId)}`));
    } catch (error) {
      setLoadError(errorMessage(error, "Não foi possível carregar a clínica."));
    } finally {
      setIsRefreshing(false);
    }
  }, [clinicId]);

  useEffect(() => {
    setDetail(null);
    void load();
  }, [load]);

  // Setas esquerda/direita navegam entre as abas (padrão WAI-ARIA de tabs).
  const handleTabKey = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") return;
    event.preventDefault();
    const next = (index + (event.key === "ArrowRight" ? 1 : -1) + tabs.length) % tabs.length;
    setActiveTab(tabs[next].id);
    tabRefs.current[tabs[next].id]?.focus();
  };

  const replaceClinic = (clinic: ClinicProfile) => setDetail((current) => (current ? { ...current, clinic } : current));
  const replaceUser = (saved: ClinicUser) =>
    setDetail((current) => (current ? { ...current, users: current.users.map((user) => (user.id === saved.id ? saved : user)) } : current));

  if (loadError && !detail) {
    return (
      <section className="ui-page">
        <Link className="ui-back-link" to="/admin/clinicas">
          <ArrowLeft size={16} aria-hidden="true" />
          Clínicas
        </Link>
        <ErrorState message={loadError} onRetry={() => void load()} />
      </section>
    );
  }

  if (!detail) {
    return (
      <section className="ui-page">
        <div className="ui-card">
          <SkeletonRows rows={5} columns={3} />
        </div>
      </section>
    );
  }

  const { clinic, stats } = detail;
  const clinicName = clinic.tradeName || clinic.name;
  const activeUsers = detail.users.filter((user) => user.status === "ACTIVE").length;

  return (
    <section className="ui-page">
      <Link className="ui-back-link" to="/admin/clinicas">
        <ArrowLeft size={16} aria-hidden="true" />
        Clínicas
      </Link>

      <header className="ui-page-header">
        <div>
          <h1>{clinicName}</h1>
          <p>
            <span className={`ui-badge ${clinicStatusTone[clinic.status] ?? ""}`}>{clinicStatusLabels[clinic.status] ?? clinic.status}</span>{" "}
            Cliente desde {formatTimestampDate(clinic.createdAt)}
          </p>
        </div>
        <div className="ui-header-actions">
          <button className="ui-button ui-button-secondary" type="button" onClick={() => void load()} disabled={isRefreshing}>
            <RefreshCw size={16} aria-hidden="true" />
            {isRefreshing ? "Atualizando..." : "Atualizar"}
          </button>
          <button className="ui-button ui-button-primary" type="button" onClick={() => setIsChangingStatus(true)}>
            Alterar status
          </button>
        </div>
      </header>

      <div className="ui-tabs" role="tablist" aria-label="Seções da clínica">
        {tabs.map((tab, index) => (
          <button
            key={tab.id}
            ref={(element) => {
              tabRefs.current[tab.id] = element;
            }}
            className="ui-tab"
            type="button"
            role="tab"
            id={`tab-${tab.id}`}
            aria-selected={activeTab === tab.id}
            aria-controls={`panel-${tab.id}`}
            tabIndex={activeTab === tab.id ? 0 : -1}
            onClick={() => setActiveTab(tab.id)}
            onKeyDown={(event) => handleTabKey(event, index)}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <div className="ui-card" role="tabpanel" id={`panel-${activeTab}`} aria-labelledby={`tab-${activeTab}`}>
        {activeTab === "overview" ? (
          <>
            <div className="ui-stat-grid">
              <div className="ui-stat">
                <span>Usuários</span>
                <strong>{detail.users.length}</strong>
                <small>{activeUsers} ativo(s)</small>
              </div>
              <div className="ui-stat">
                <span>Profissionais</span>
                <strong>{stats.professionals}</strong>
              </div>
              <div className="ui-stat">
                <span>Pacientes</span>
                <strong>{numberFormatter.format(stats.patients)}</strong>
                <small>{numberFormatter.format(stats.activePatients)} ativo(s)</small>
              </div>
              <div className="ui-stat">
                <span>Agendamentos (30 dias)</span>
                <strong>{numberFormatter.format(stats.appointmentsLast30Days)}</strong>
                <small>{numberFormatter.format(stats.appointments)} no total</small>
              </div>
            </div>
            <ClinicSummary clinic={clinic} />
          </>
        ) : null}

        {activeTab === "users" ? (
          <>
            <div className="ui-panel-toolbar">
              <p className="ui-muted">
                {detail.users.length} usuário(s). A senha de um usuário só pode ser redefinida pelo administrador da própria clínica ou pela
                recuperação de senha.
              </p>
              <button className="ui-button ui-button-primary ui-button-sm" type="button" onClick={() => setIsCreatingUser(true)}>
                <Plus size={16} aria-hidden="true" />
                Novo usuário
              </button>
            </div>
            {detail.users.length === 0 ? (
              <EmptyState icon={Users} title="Nenhum usuário" description="Crie um administrador para a clínica conseguir entrar." />
            ) : (
              <UsersTable
                users={detail.users}
                currentUserId={currentUser?.id ?? ""}
                updateEndpoint={(id) => `/api/admin/user?id=${encodeURIComponent(id)}`}
                onUserChanged={replaceUser}
              />
            )}
          </>
        ) : null}

        {activeTab === "professionals" ? (
          detail.professionals.length === 0 ? (
            <EmptyState icon={Stethoscope} title="Nenhum profissional cadastrado" description="A própria clínica cadastra os profissionais." />
          ) : (
            <div className="ui-table-wrap">
              <table className="ui-table">
                <thead>
                  <tr>
                    <th scope="col">Nome</th>
                    <th scope="col">Especialidade</th>
                    <th scope="col">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {detail.professionals.map((professional) => (
                    <tr key={professional.id}>
                      <td>{professional.name}</td>
                      <td>{professional.specialty || "-"}</td>
                      <td>{professional.status}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        ) : null}

        {activeTab === "activity" ? (
          <>
            <p className="ui-muted">
              Por proteção de dados (LGPD), o administrador da plataforma vê apenas totais. Nomes e prontuários de pacientes ficam visíveis só para a
              clínica.
            </p>
            <div className="ui-stat-grid">
              <div className="ui-stat">
                <span>Pacientes cadastrados</span>
                <strong>{numberFormatter.format(stats.patients)}</strong>
              </div>
              <div className="ui-stat">
                <span>Pacientes ativos</span>
                <strong>{numberFormatter.format(stats.activePatients)}</strong>
              </div>
              <div className="ui-stat">
                <span>Produtos em estoque</span>
                <strong>{numberFormatter.format(stats.products)}</strong>
              </div>
            </div>
            <h2 className="ui-card-title">Agendamentos por status</h2>
            {Object.keys(stats.appointmentsByStatus).length === 0 ? (
              <p className="ui-muted">Nenhum agendamento registrado.</p>
            ) : (
              <dl className="ui-detail-list">
                {Object.entries(stats.appointmentsByStatus).map(([status, count]) => (
                  <div key={status}>
                    <dt>{status}</dt>
                    <dd>{numberFormatter.format(count)}</dd>
                  </div>
                ))}
              </dl>
            )}
          </>
        ) : null}

        {activeTab === "plan" ? (
          <>
            <dl className="ui-detail-list">
              <div>
                <dt>Status</dt>
                <dd>
                  <span className={`ui-badge ${clinicStatusTone[clinic.status] ?? ""}`}>{clinicStatusLabels[clinic.status] ?? clinic.status}</span>
                </dd>
              </div>
              <div>
                <dt>Fim do teste</dt>
                <dd>{clinic.status === "TRIAL" && clinic.trialEndsAt ? formatTimestampDate(clinic.trialEndsAt) : "-"}</dd>
              </div>
              <div>
                <dt>Criada em</dt>
                <dd>{formatDateTime(clinic.createdAt)}</dd>
              </div>
              <div>
                <dt>Última alteração</dt>
                <dd>{formatDateTime(clinic.updatedAt)}</dd>
              </div>
            </dl>
            <div className="ui-callout ui-section-gap">
              <p>
                Planos e cobrança ainda não existem no sistema. Hoje o controle é só pelo status: “Em teste” e “Ativa” têm acesso; “Suspensa”,
                “Inativa” e “Cancelada” ficam sem acesso, com os dados mantidos.
              </p>
            </div>
            <div className="ui-form-actions">
              <button className="ui-button ui-button-primary" type="button" onClick={() => setIsChangingStatus(true)}>
                Alterar status
              </button>
            </div>
          </>
        ) : null}

        {activeTab === "settings" ? <ClinicSettingsForm clinic={clinic} onSaved={replaceClinic} /> : null}

        {activeTab === "logs" ? <AuditLogList logs={detail.logs} /> : null}
      </div>

      {isChangingStatus ? (
        <ChangeClinicStatusModal
          clinic={clinic}
          onClose={() => setIsChangingStatus(false)}
          onSaved={(saved) => {
            setIsChangingStatus(false);
            replaceClinic(saved);
            void load();
          }}
        />
      ) : null}

      {isCreatingUser ? (
        <CreateUserModal
          endpoint={`/api/admin/clinic-users?id=${encodeURIComponent(clinic.id)}`}
          clinicName={clinicName}
          onClose={() => setIsCreatingUser(false)}
          onCreated={() => {
            setIsCreatingUser(false);
            void load();
          }}
        />
      ) : null}
    </section>
  );
}

function ClinicSummary({ clinic }: { clinic: ClinicProfile }) {
  return (
    <dl className="ui-detail-list">
      <div>
        <dt>Razão social</dt>
        <dd>{clinic.name}</dd>
      </div>
      <div>
        <dt>Nome fantasia</dt>
        <dd>{clinic.tradeName || "-"}</dd>
      </div>
      <div>
        <dt>CNPJ/CPF</dt>
        <dd>{clinic.document ? formatDocument(clinic.document) : "-"}</dd>
      </div>
      <div>
        <dt>Telefone</dt>
        <dd>{clinic.phone ? formatPhone(clinic.phone) : "-"}</dd>
      </div>
      <div>
        <dt>E-mail</dt>
        <dd>{clinic.email || "-"}</dd>
      </div>
      <div>
        <dt>Endereço</dt>
        <dd>
          {[clinic.address, [clinic.city, clinic.state].filter(Boolean).join(" / "), clinic.zipCode ? formatZipCode(clinic.zipCode) : ""]
            .filter(Boolean)
            .join(" · ") || "-"}
        </dd>
      </div>
    </dl>
  );
}

function ClinicSettingsForm({ clinic, onSaved }: { clinic: ClinicProfile; onSaved: (clinic: ClinicProfile) => void }) {
  const toast = useToast();
  const [form, setForm] = useState<ClinicFormData>(() => clinicToForm(clinic));
  const [errors, setErrors] = useState<ClinicFormErrors>({});
  const [isSaving, setIsSaving] = useState(false);
  const isDirty = JSON.stringify(clinicToForm(clinic)) !== JSON.stringify(form);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (isSaving) return;

    const nextErrors = validateClinicForm(form);
    setErrors(nextErrors);
    if (hasErrors(nextErrors)) return;

    setIsSaving(true);
    try {
      const response = await apiRequest<{ clinic: ClinicProfile }>(`/api/admin/clinic?id=${encodeURIComponent(clinic.id)}`, {
        method: "PUT",
        body: clinicFormPayload(form)
      });
      setForm(clinicToForm(response.clinic));
      onSaved(response.clinic);
      toast.success("Dados da clínica salvos");
    } catch (error) {
      if (error instanceof ApiError) setErrors(error.fields as ClinicFormErrors);
      toast.error("Não foi possível salvar", errorMessage(error));
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} noValidate>
      <ClinicFormFields value={form} errors={errors} onChange={setForm} disabled={isSaving} />
      <div className="ui-form-actions">
        <button
          className="ui-button ui-button-secondary"
          type="button"
          disabled={!isDirty || isSaving}
          onClick={() => {
            setForm(clinicToForm(clinic));
            setErrors({});
          }}
        >
          Descartar alterações
        </button>
        <button className="ui-button ui-button-primary" type="submit" disabled={!isDirty || isSaving}>
          {isSaving ? "Salvando..." : "Salvar alterações"}
        </button>
      </div>
    </form>
  );
}
