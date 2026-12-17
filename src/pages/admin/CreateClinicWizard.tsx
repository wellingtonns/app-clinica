import { FormEvent, useState } from "react";
import { ClinicFormData, ClinicProfile, emptyClinicForm } from "../../accountTypes";
import { ClinicFormErrors, ClinicFormFields, clinicFormPayload, validateClinicForm } from "../../components/accounts/ClinicFormFields";
import { emptyNewUser, NewUserErrors, NewUserForm, UserFormFields, validateNewUser } from "../../components/accounts/UserFormFields";
import { Field } from "../../components/ui/Field";
import { Modal } from "../../components/ui/Modal";
import { useToast } from "../../components/ui/Toast";
import { ApiError, apiRequest, errorMessage } from "../../utils/api";
import { formatDocument, formatPhone, hasErrors } from "../../utils/validators";

const steps = ["Clínica", "Administrador", "Plano", "Confirmação"] as const;

type Settings = {
  status: "TRIAL" | "ACTIVE";
  trialDays: string;
};

type Props = {
  onClose: () => void;
  onCreated: (clinicId: string) => void;
};

function trialDaysError(value: string) {
  const days = Number(value);
  return Number.isInteger(days) && days >= 1 && days <= 365 ? "" : "Informe entre 1 e 365 dias.";
}

export function CreateClinicWizard({ onClose, onCreated }: Props) {
  const toast = useToast();
  const [step, setStep] = useState(0);
  const [clinic, setClinic] = useState<ClinicFormData>(emptyClinicForm);
  const [clinicErrors, setClinicErrors] = useState<ClinicFormErrors>({});
  const [admin, setAdmin] = useState<NewUserForm>({ ...emptyNewUser, role: "CLINIC_ADMIN" });
  const [adminErrors, setAdminErrors] = useState<NewUserErrors>({});
  const [settings, setSettings] = useState<Settings>({ status: "TRIAL", trialDays: "14" });
  const [settingsError, setSettingsError] = useState("");
  const [submitError, setSubmitError] = useState("");
  const [isSaving, setIsSaving] = useState(false);

  const validateStep = (index: number) => {
    if (index === 0) {
      const errors = validateClinicForm(clinic);
      setClinicErrors(errors);
      return !hasErrors(errors);
    }
    if (index === 1) {
      const errors = validateNewUser(admin);
      setAdminErrors(errors);
      return !hasErrors(errors);
    }
    if (index === 2) {
      const error = settings.status === "TRIAL" ? trialDaysError(settings.trialDays) : "";
      setSettingsError(error);
      return !error;
    }
    return true;
  };

  const goNext = () => {
    if (validateStep(step)) setStep((current) => Math.min(current + 1, steps.length - 1));
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (step < steps.length - 1) {
      goNext();
      return;
    }
    if (isSaving) return;

    setIsSaving(true);
    setSubmitError("");
    try {
      const response = await apiRequest<{ clinic: ClinicProfile }>("/api/admin/clinics", {
        method: "POST",
        body: {
          clinic: clinicFormPayload(clinic),
          admin: { name: admin.name.trim(), email: admin.email.trim().toLowerCase(), password: admin.password },
          settings: { status: settings.status, trialDays: Number(settings.trialDays) }
        }
      });
      toast.success("Clínica criada", `${response.clinic.tradeName || response.clinic.name} já pode acessar com ${admin.email.trim().toLowerCase()}.`);
      onCreated(response.clinic.id);
    } catch (error) {
      const message = errorMessage(error);
      // E-mail já cadastrado: volta para a etapa do administrador com o erro no campo.
      if (error instanceof ApiError && error.status === 409) {
        setAdminErrors({ email: message });
        setStep(1);
      } else if (error instanceof ApiError && error.fields.password) {
        setAdminErrors({ password: error.fields.password });
        setStep(1);
      } else {
        setSubmitError(message);
      }
    } finally {
      setIsSaving(false);
    }
  };

  const isLast = step === steps.length - 1;

  return (
    <Modal
      title="Nova clínica"
      description="Cria a clínica e o primeiro administrador dela. Nada é salvo antes da confirmação."
      onClose={onClose}
      isBusy={isSaving}
      size="lg"
      footer={
        <>
          <button
            className="ui-button ui-button-secondary"
            type="button"
            onClick={() => (step === 0 ? onClose() : setStep((current) => current - 1))}
            disabled={isSaving}
          >
            {step === 0 ? "Cancelar" : "Voltar"}
          </button>
          <button className="ui-button ui-button-primary" type="submit" form="create-clinic-form" disabled={isSaving}>
            {isLast ? (isSaving ? "Criando clínica..." : "Criar clínica") : "Continuar"}
          </button>
        </>
      }
    >
      <ol className="ui-steps" aria-label="Etapas">
        {steps.map((label, index) => (
          <li key={label} data-state={index === step ? "current" : index < step ? "done" : "todo"} aria-current={index === step ? "step" : undefined}>
            {label}
          </li>
        ))}
      </ol>

      <form id="create-clinic-form" onSubmit={handleSubmit} noValidate>
        {step === 0 ? <ClinicFormFields value={clinic} errors={clinicErrors} onChange={setClinic} /> : null}

        {step === 1 ? (
          <>
            <p className="ui-muted">Este usuário será o administrador da clínica e poderá cadastrar o restante da equipe.</p>
            <UserFormFields value={admin} errors={adminErrors} onChange={setAdmin} showRole={false} />
          </>
        ) : null}

        {step === 2 ? (
          <div className="ui-form-stack">
            <fieldset className="ui-radio-cards">
              <legend>Situação inicial</legend>
              <label className={settings.status === "TRIAL" ? "ui-radio-card ui-radio-card-selected" : "ui-radio-card"}>
                <input
                  type="radio"
                  name="status"
                  data-autofocus
                  checked={settings.status === "TRIAL"}
                  onChange={() => setSettings((current) => ({ ...current, status: "TRIAL" }))}
                />
                <span>
                  <strong>Período de teste</strong>
                  <small>A clínica começa em teste, com data de término registrada.</small>
                </span>
              </label>
              <label className={settings.status === "ACTIVE" ? "ui-radio-card ui-radio-card-selected" : "ui-radio-card"}>
                <input type="radio" name="status" checked={settings.status === "ACTIVE"} onChange={() => setSettings((current) => ({ ...current, status: "ACTIVE" }))} />
                <span>
                  <strong>Ativa</strong>
                  <small>Clínica contratada, sem período de teste.</small>
                </span>
              </label>
            </fieldset>
            {settings.status === "TRIAL" ? (
              <Field label="Dias de teste" error={settingsError} hint="Hoje o fim do teste é só informativo: o acesso não é bloqueado automaticamente.">
                {(props) => (
                  <input
                    {...props}
                    type="number"
                    min={1}
                    max={365}
                    inputMode="numeric"
                    value={settings.trialDays}
                    onChange={(event) => setSettings((current) => ({ ...current, trialDays: event.target.value }))}
                  />
                )}
              </Field>
            ) : null}
          </div>
        ) : null}

        {step === 3 ? (
          <div className="ui-form-stack">
            {submitError ? (
              <p className="ui-form-error" role="alert">
                {submitError}
              </p>
            ) : null}
            <h3 className="ui-subtitle">Clínica</h3>
            <dl className="ui-detail-list">
              <div>
                <dt>Nome</dt>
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
                <dt>Contato</dt>
                <dd>{[clinic.email, clinic.phone ? formatPhone(clinic.phone) : ""].filter(Boolean).join(" · ") || "-"}</dd>
              </div>
              <div>
                <dt>Cidade</dt>
                <dd>{[clinic.city, clinic.state].filter(Boolean).join(" / ") || "-"}</dd>
              </div>
            </dl>
            <h3 className="ui-subtitle">Administrador</h3>
            <dl className="ui-detail-list">
              <div>
                <dt>Nome</dt>
                <dd>{admin.name}</dd>
              </div>
              <div>
                <dt>E-mail de acesso</dt>
                <dd>{admin.email}</dd>
              </div>
            </dl>
            <h3 className="ui-subtitle">Plano</h3>
            <p>{settings.status === "TRIAL" ? `Período de teste de ${settings.trialDays} dia(s).` : "Ativa, sem período de teste."}</p>
          </div>
        ) : null}
      </form>
    </Modal>
  );
}
