import { AlertTriangle } from "lucide-react";
import { FormEvent, useState } from "react";
import { ClinicProfile } from "../../accountTypes";
import { Field } from "../../components/ui/Field";
import { Modal } from "../../components/ui/Modal";
import { useToast } from "../../components/ui/Toast";
import { apiRequest, errorMessage } from "../../utils/api";
import { ClinicStatus, clinicStatusImpact, clinicStatusLabels } from "../../utils/roles";

const blockingStatuses: ClinicStatus[] = ["SUSPENDED", "INACTIVE", "CANCELED"];

type Props = {
  clinic: ClinicProfile;
  onClose: () => void;
  onSaved: (clinic: ClinicProfile) => void;
};

export function ChangeClinicStatusModal({ clinic, onClose, onSaved }: Props) {
  const toast = useToast();
  const options = (Object.keys(clinicStatusLabels) as ClinicStatus[]).filter((status) => status !== clinic.status);
  const [status, setStatus] = useState<ClinicStatus>(options[0]);
  const [reason, setReason] = useState("");
  const [trialDays, setTrialDays] = useState("14");
  const [errors, setErrors] = useState<{ reason?: string; trialDays?: string }>({});
  const [formError, setFormError] = useState("");
  const [isSaving, setIsSaving] = useState(false);

  const isBlocking = blockingStatuses.includes(status);
  const clinicName = clinic.tradeName || clinic.name;

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (isSaving) return;

    const days = Number(trialDays);
    const nextErrors = {
      // Bloquear o acesso de uma clínica exige registrar o motivo no histórico.
      reason: isBlocking && reason.trim().length < 5 ? "Descreva o motivo (mínimo 5 caracteres)." : undefined,
      trialDays: status === "TRIAL" && (!Number.isInteger(days) || days < 1 || days > 365) ? "Informe entre 1 e 365 dias." : undefined
    };
    setErrors(nextErrors);
    setFormError("");
    if (nextErrors.reason || nextErrors.trialDays) return;

    setIsSaving(true);
    try {
      const response = await apiRequest<{ clinic: ClinicProfile }>(`/api/admin/clinic-status?id=${encodeURIComponent(clinic.id)}`, {
        method: "POST",
        body: { status, reason: reason.trim(), trialDays: status === "TRIAL" ? days : undefined }
      });
      toast.success("Status alterado", `${clinicName} agora está como ${clinicStatusLabels[status]}.`);
      onSaved(response.clinic);
    } catch (error) {
      setFormError(errorMessage(error));
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Modal
      title="Alterar status da clínica"
      description={`${clinicName} está como ${clinicStatusLabels[clinic.status]}.`}
      onClose={onClose}
      isBusy={isSaving}
      role={isBlocking ? "alertdialog" : "dialog"}
      footer={
        <>
          <button className="ui-button ui-button-secondary" type="button" onClick={onClose} disabled={isSaving}>
            Cancelar
          </button>
          <button
            className={`ui-button ${isBlocking ? "ui-button-danger" : "ui-button-primary"}`}
            type="submit"
            form="clinic-status-form"
            disabled={isSaving}
          >
            {isSaving ? "Salvando..." : `Mudar para ${clinicStatusLabels[status]}`}
          </button>
        </>
      }
    >
      <form id="clinic-status-form" onSubmit={handleSubmit} noValidate className="ui-form-stack">
        {formError ? (
          <p className="ui-form-error" role="alert">
            {formError}
          </p>
        ) : null}
        <Field label="Novo status" required>
          {(props) => (
            <select {...props} data-autofocus value={status} disabled={isSaving} onChange={(event) => setStatus(event.target.value as ClinicStatus)}>
              {options.map((option) => (
                <option key={option} value={option}>
                  {clinicStatusLabels[option]}
                </option>
              ))}
            </select>
          )}
        </Field>

        <div className={`ui-callout ${isBlocking ? "ui-callout-danger" : ""}`} role="note">
          {isBlocking ? <AlertTriangle size={20} aria-hidden="true" /> : null}
          <p>{clinicStatusImpact[status]}</p>
        </div>

        {status === "TRIAL" ? (
          <Field label="Dias de teste a partir de hoje" error={errors.trialDays} required>
            {(props) => (
              <input
                {...props}
                type="number"
                min={1}
                max={365}
                inputMode="numeric"
                value={trialDays}
                disabled={isSaving}
                onChange={(event) => setTrialDays(event.target.value)}
              />
            )}
          </Field>
        ) : null}

        <Field
          label="Motivo"
          error={errors.reason}
          hint={isBlocking ? "Obrigatório. Fica registrado no histórico da clínica." : "Opcional. Fica registrado no histórico da clínica."}
          required={isBlocking}
        >
          {(props) => (
            <textarea {...props} rows={3} maxLength={300} value={reason} disabled={isSaving} onChange={(event) => setReason(event.target.value)} />
          )}
        </Field>
      </form>
    </Modal>
  );
}
