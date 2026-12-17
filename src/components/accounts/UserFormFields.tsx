import { Eye, EyeOff } from "lucide-react";
import { useState } from "react";
import { ClinicRole, roleDescriptions, roleLabels } from "../../utils/roles";
import { FieldErrors, isValidEmail, passwordError } from "../../utils/validators";
import { Field } from "../ui/Field";

export type NewUserForm = {
  name: string;
  email: string;
  role: ClinicRole;
  password: string;
  passwordConfirm: string;
};

export type NewUserErrors = FieldErrors<keyof NewUserForm>;

export const emptyNewUser: NewUserForm = { name: "", email: "", role: "RECEPTIONIST", password: "", passwordConfirm: "" };

export function validateNewUser(form: NewUserForm): NewUserErrors {
  const errors: NewUserErrors = {};
  if (form.name.trim().length < 2) errors.name = "Informe o nome do usuário.";
  if (!isValidEmail(form.email)) errors.email = "Informe um e-mail válido.";
  const passwordProblem = passwordError(form.password);
  if (passwordProblem) errors.password = passwordProblem;
  if (!passwordProblem && form.password !== form.passwordConfirm) errors.passwordConfirm = "As senhas não conferem.";
  return errors;
}

type Props = {
  value: NewUserForm;
  errors: NewUserErrors;
  onChange: (next: NewUserForm) => void;
  disabled?: boolean;
  // Quando falso, a função fica fixa (ex.: o primeiro usuário de uma clínica nova é sempre administrador).
  showRole?: boolean;
};

export function UserFormFields({ value, errors, onChange, disabled, showRole = true }: Props) {
  const [showPassword, setShowPassword] = useState(false);
  const set = <K extends keyof NewUserForm>(field: K, fieldValue: NewUserForm[K]) => onChange({ ...value, [field]: fieldValue });

  return (
    <div className="ui-form-grid">
      <Field label="Nome completo" error={errors.name} required>
        {(props) => (
          <input {...props} data-autofocus value={value.name} maxLength={120} autoComplete="off" disabled={disabled} onChange={(event) => set("name", event.target.value)} />
        )}
      </Field>
      <Field label="E-mail de acesso" error={errors.email} required>
        {(props) => (
          <input
            {...props}
            type="email"
            value={value.email}
            maxLength={160}
            autoComplete="off"
            disabled={disabled}
            onChange={(event) => set("email", event.target.value)}
          />
        )}
      </Field>
      {showRole ? (
        <Field label="Função" error={errors.role} hint={roleDescriptions[value.role]} wide required>
          {(props) => (
            <select {...props} value={value.role} disabled={disabled} onChange={(event) => set("role", event.target.value as ClinicRole)}>
              {(Object.keys(roleLabels) as ClinicRole[]).map((role) => (
                <option key={role} value={role}>
                  {roleLabels[role]}
                </option>
              ))}
            </select>
          )}
        </Field>
      ) : null}
      <Field label="Senha inicial" error={errors.password} hint="Mínimo 8 caracteres, com letras e números." required>
        {(props) => (
          <div className="ui-password-input">
            <input
              {...props}
              type={showPassword ? "text" : "password"}
              value={value.password}
              maxLength={128}
              autoComplete="new-password"
              disabled={disabled}
              onChange={(event) => set("password", event.target.value)}
            />
            <button
              type="button"
              className="ui-icon-button"
              onClick={() => setShowPassword((visible) => !visible)}
              aria-label={showPassword ? "Ocultar senha" : "Mostrar senha"}
              aria-pressed={showPassword}
            >
              {showPassword ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}
            </button>
          </div>
        )}
      </Field>
      <Field label="Confirmar senha" error={errors.passwordConfirm} required>
        {(props) => (
          <input
            {...props}
            type={showPassword ? "text" : "password"}
            value={value.passwordConfirm}
            maxLength={128}
            autoComplete="new-password"
            disabled={disabled}
            onChange={(event) => set("passwordConfirm", event.target.value)}
          />
        )}
      </Field>
    </div>
  );
}
