import { FormEvent, useState } from "react";
import { ClinicUser } from "../../accountTypes";
import { ApiError, apiRequest, errorMessage } from "../../utils/api";
import { ClinicRole, roleDescriptions, roleLabels } from "../../utils/roles";
import { hasErrors, passwordError } from "../../utils/validators";
import { Field } from "../ui/Field";
import { Modal } from "../ui/Modal";
import { useToast } from "../ui/Toast";
import { emptyNewUser, NewUserErrors, NewUserForm, UserFormFields, validateNewUser } from "./UserFormFields";

// Leva os erros por campo devolvidos pela API para o formulário.
function serverFieldErrors<T extends string>(error: unknown): Partial<Record<T, string>> {
  return error instanceof ApiError ? (error.fields as Partial<Record<T, string>>) : {};
}

type CreateUserModalProps = {
  endpoint: string;
  clinicName?: string;
  onClose: () => void;
  onCreated: (user: ClinicUser) => void;
};

export function CreateUserModal({ endpoint, clinicName, onClose, onCreated }: CreateUserModalProps) {
  const toast = useToast();
  const [form, setForm] = useState<NewUserForm>(emptyNewUser);
  const [errors, setErrors] = useState<NewUserErrors>({});
  const [formError, setFormError] = useState("");
  const [isSaving, setIsSaving] = useState(false);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (isSaving) return;

    const nextErrors = validateNewUser(form);
    setErrors(nextErrors);
    setFormError("");
    if (hasErrors(nextErrors)) return;

    setIsSaving(true);
    try {
      const { user } = await apiRequest<{ user: ClinicUser }>(endpoint, {
        method: "POST",
        body: { name: form.name.trim(), email: form.email.trim().toLowerCase(), role: form.role, password: form.password }
      });
      toast.success("Usuário criado", `${user.name} já pode entrar com o e-mail ${user.email}.`);
      onCreated(user);
    } catch (error) {
      setErrors(serverFieldErrors<keyof NewUserForm>(error));
      setFormError(errorMessage(error));
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Modal
      title="Novo usuário"
      description={clinicName ? `Acesso à clínica ${clinicName}.` : "O usuário terá acesso apenas a esta clínica."}
      onClose={onClose}
      isBusy={isSaving}
      footer={
        <>
          <button className="ui-button ui-button-secondary" type="button" onClick={onClose} disabled={isSaving}>
            Cancelar
          </button>
          <button className="ui-button ui-button-primary" type="submit" form="create-user-form" disabled={isSaving}>
            {isSaving ? "Criando..." : "Criar usuário"}
          </button>
        </>
      }
    >
      <form id="create-user-form" onSubmit={handleSubmit} noValidate>
        {formError ? (
          <p className="ui-form-error" role="alert">
            {formError}
          </p>
        ) : null}
        <UserFormFields value={form} errors={errors} onChange={setForm} disabled={isSaving} />
        <p className="ui-field-hint">Entregue a senha inicial ao usuário por um canal seguro. Ela não é exibida novamente.</p>
      </form>
    </Modal>
  );
}

type ResetPasswordModalProps = {
  endpoint: string;
  user: ClinicUser;
  onClose: () => void;
};

export function ResetPasswordModal({ endpoint, user, onClose }: ResetPasswordModalProps) {
  const toast = useToast();
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [errors, setErrors] = useState<{ password?: string; confirmation?: string }>({});
  const [formError, setFormError] = useState("");
  const [isSaving, setIsSaving] = useState(false);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (isSaving) return;

    const problem = passwordError(password);
    const nextErrors = {
      password: problem || undefined,
      confirmation: !problem && password !== confirmation ? "As senhas não conferem." : undefined
    };
    setErrors(nextErrors);
    setFormError("");
    if (hasErrors(nextErrors)) return;

    setIsSaving(true);
    try {
      await apiRequest(endpoint, { method: "POST", body: { password } });
      toast.success("Senha redefinida", `As sessões abertas de ${user.name} foram encerradas.`);
      onClose();
    } catch (error) {
      setErrors(serverFieldErrors<"password">(error));
      setFormError(errorMessage(error));
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Modal
      title="Redefinir senha"
      description={`Defina uma nova senha para ${user.name}. O usuário será desconectado de todos os dispositivos.`}
      onClose={onClose}
      isBusy={isSaving}
      size="sm"
      footer={
        <>
          <button className="ui-button ui-button-secondary" type="button" onClick={onClose} disabled={isSaving}>
            Cancelar
          </button>
          <button className="ui-button ui-button-primary" type="submit" form="reset-password-form" disabled={isSaving}>
            {isSaving ? "Salvando..." : "Redefinir senha"}
          </button>
        </>
      }
    >
      <form id="reset-password-form" onSubmit={handleSubmit} noValidate className="ui-form-stack">
        {formError ? (
          <p className="ui-form-error" role="alert">
            {formError}
          </p>
        ) : null}
        <Field label="Nova senha" error={errors.password} hint="Mínimo 8 caracteres, com letras e números." required>
          {(props) => (
            <input
              {...props}
              data-autofocus
              type="password"
              value={password}
              maxLength={128}
              autoComplete="new-password"
              disabled={isSaving}
              onChange={(event) => setPassword(event.target.value)}
            />
          )}
        </Field>
        <Field label="Confirmar nova senha" error={errors.confirmation} required>
          {(props) => (
            <input
              {...props}
              type="password"
              value={confirmation}
              maxLength={128}
              autoComplete="new-password"
              disabled={isSaving}
              onChange={(event) => setConfirmation(event.target.value)}
            />
          )}
        </Field>
      </form>
    </Modal>
  );
}

type ChangeRoleModalProps = {
  endpoint: string;
  user: ClinicUser;
  onClose: () => void;
  onSaved: (user: ClinicUser) => void;
};

export function ChangeRoleModal({ endpoint, user, onClose, onSaved }: ChangeRoleModalProps) {
  const toast = useToast();
  const [role, setRole] = useState<ClinicRole>(user.role);
  const [formError, setFormError] = useState("");
  const [isSaving, setIsSaving] = useState(false);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (isSaving) return;
    if (role === user.role) {
      onClose();
      return;
    }

    setIsSaving(true);
    setFormError("");
    try {
      const { user: saved } = await apiRequest<{ user: ClinicUser }>(endpoint, { method: "PUT", body: { role } });
      toast.success("Função alterada", `${saved.name} agora é ${roleLabels[saved.role]}. As sessões abertas foram encerradas.`);
      onSaved(saved);
    } catch (error) {
      setFormError(errorMessage(error));
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Modal
      title="Alterar função"
      description={`Escolha o que ${user.name} pode acessar. A mudança encerra as sessões abertas desse usuário.`}
      onClose={onClose}
      isBusy={isSaving}
      size="sm"
      footer={
        <>
          <button className="ui-button ui-button-secondary" type="button" onClick={onClose} disabled={isSaving}>
            Cancelar
          </button>
          <button className="ui-button ui-button-primary" type="submit" form="change-role-form" disabled={isSaving}>
            {isSaving ? "Salvando..." : "Salvar função"}
          </button>
        </>
      }
    >
      <form id="change-role-form" onSubmit={handleSubmit} className="ui-form-stack">
        {formError ? (
          <p className="ui-form-error" role="alert">
            {formError}
          </p>
        ) : null}
        <fieldset className="ui-radio-cards">
          <legend className="ui-visually-hidden">Função</legend>
          {(Object.keys(roleLabels) as ClinicRole[]).map((option) => (
            <label key={option} className={option === role ? "ui-radio-card ui-radio-card-selected" : "ui-radio-card"}>
              <input type="radio" name="role" value={option} checked={option === role} disabled={isSaving} onChange={() => setRole(option)} />
              <span>
                <strong>{roleLabels[option]}</strong>
                <small>{roleDescriptions[option]}</small>
              </span>
            </label>
          ))}
        </fieldset>
      </form>
    </Modal>
  );
}
