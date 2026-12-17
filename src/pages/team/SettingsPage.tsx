import { History } from "lucide-react";
import { FormEvent, useCallback, useEffect, useState } from "react";
import { AuditEntry, ClinicFormData, ClinicProfile, clinicToForm, emptyClinicForm } from "../../accountTypes";
import { ClinicFormErrors, ClinicFormFields, clinicFormPayload, validateClinicForm } from "../../components/accounts/ClinicFormFields";
import { AuditLogList } from "../../components/accounts/AuditLogList";
import { ErrorState, SkeletonRows } from "../../components/ui/EmptyState";
import { useToast } from "../../components/ui/Toast";
import { useAuth } from "../../hooks/useAuth";
import { ApiError, apiRequest, errorMessage } from "../../utils/api";
import { formatTimestampDate } from "../../utils/format";
import { clinicStatusLabels, clinicStatusTone } from "../../utils/roles";
import { hasErrors } from "../../utils/validators";

export function SettingsPage() {
  const toast = useToast();
  const { refresh } = useAuth();
  const [clinic, setClinic] = useState<ClinicProfile | null>(null);
  const [form, setForm] = useState<ClinicFormData>(emptyClinicForm);
  const [errors, setErrors] = useState<ClinicFormErrors>({});
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [logs, setLogs] = useState<AuditEntry[] | null>(null);
  const [logsError, setLogsError] = useState("");

  const load = useCallback(async () => {
    setIsLoading(true);
    setLoadError("");
    try {
      const response = await apiRequest<{ clinic: ClinicProfile }>("/api/team/settings");
      setClinic(response.clinic);
      setForm(clinicToForm(response.clinic));
    } catch (error) {
      setLoadError(errorMessage(error, "Não foi possível carregar os dados da clínica."));
    } finally {
      setIsLoading(false);
    }
  }, []);

  const loadLogs = useCallback(async () => {
    setLogsError("");
    try {
      const response = await apiRequest<{ logs: AuditEntry[] }>("/api/team/audit");
      setLogs(response.logs);
    } catch (error) {
      setLogsError(errorMessage(error, "Não foi possível carregar o histórico."));
    }
  }, []);

  useEffect(() => {
    void load();
    void loadLogs();
  }, [load, loadLogs]);

  const isDirty = clinic ? JSON.stringify(clinicToForm(clinic)) !== JSON.stringify(form) : false;

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (isSaving) return;

    const nextErrors = validateClinicForm(form);
    setErrors(nextErrors);
    if (hasErrors(nextErrors)) return;

    setIsSaving(true);
    try {
      const response = await apiRequest<{ clinic: ClinicProfile }>("/api/team/settings", { method: "PUT", body: clinicFormPayload(form) });
      setClinic(response.clinic);
      setForm(clinicToForm(response.clinic));
      toast.success("Dados da clínica salvos");
      // Atualiza o nome exibido no menu lateral.
      void refresh();
      void loadLogs();
    } catch (error) {
      if (error instanceof ApiError) setErrors(error.fields as ClinicFormErrors);
      toast.error("Não foi possível salvar", errorMessage(error));
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <section className="ui-page">
      <header className="ui-page-header">
        <div>
          <h1>Configurações da clínica</h1>
          <p>Dados cadastrais usados no sistema e nos documentos emitidos.</p>
        </div>
        {clinic ? (
          <div className="ui-page-header-meta">
            <span className={`ui-badge ${clinicStatusTone[clinic.status] ?? ""}`}>{clinicStatusLabels[clinic.status] ?? clinic.status}</span>
            {clinic.status === "TRIAL" && clinic.trialEndsAt ? <small>Teste até {formatTimestampDate(clinic.trialEndsAt)}</small> : null}
          </div>
        ) : null}
      </header>

      <div className="ui-card">
        {isLoading ? (
          <SkeletonRows rows={4} columns={2} />
        ) : loadError ? (
          <ErrorState message={loadError} onRetry={() => void load()} />
        ) : (
          <form onSubmit={handleSubmit} noValidate>
            <ClinicFormFields value={form} errors={errors} onChange={setForm} disabled={isSaving} />
            <div className="ui-form-actions">
              <button
                className="ui-button ui-button-secondary"
                type="button"
                disabled={!isDirty || isSaving}
                onClick={() => {
                  if (clinic) setForm(clinicToForm(clinic));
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
        )}
      </div>

      <div className="ui-card ui-section-gap">
        <h2 className="ui-card-title">
          <History size={18} aria-hidden="true" />
          Histórico de alterações
        </h2>
        <p className="ui-muted">Últimas 100 ações administrativas e exclusões registradas na clínica.</p>
        <AuditLogList logs={logs} error={logsError} onRetry={() => void loadLogs()} />
      </div>
    </section>
  );
}
