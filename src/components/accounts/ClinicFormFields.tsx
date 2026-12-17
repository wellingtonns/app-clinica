import { ClinicFormData } from "../../accountTypes";
import {
  BRAZILIAN_STATES,
  FieldErrors,
  formatDocument,
  formatPhone,
  formatZipCode,
  isValidDocument,
  isValidEmail,
  isValidPhone,
  onlyDigits
} from "../../utils/validators";
import { Field } from "../ui/Field";

export type ClinicFormErrors = FieldErrors<keyof ClinicFormData>;

// Mesmas regras de parseClinicData (api/_lib/accounts.js).
export function validateClinicForm(form: ClinicFormData): ClinicFormErrors {
  const errors: ClinicFormErrors = {};
  if (form.name.trim().length < 2) errors.name = "Informe o nome da clínica (mínimo 2 caracteres).";
  if (form.document && !isValidDocument(form.document)) errors.document = "CNPJ ou CPF inválido.";
  if (form.phone && !isValidPhone(form.phone)) errors.phone = "Telefone inválido. Use DDD + número.";
  if (form.email && !isValidEmail(form.email)) errors.email = "E-mail da clínica inválido.";
  if (form.zipCode && onlyDigits(form.zipCode).length !== 8) errors.zipCode = "CEP deve ter 8 dígitos.";
  return errors;
}

// Converte para o formato que a API espera (só dígitos nos campos numéricos).
export function clinicFormPayload(form: ClinicFormData): ClinicFormData {
  return {
    ...form,
    name: form.name.trim(),
    tradeName: form.tradeName.trim(),
    document: onlyDigits(form.document),
    phone: onlyDigits(form.phone),
    email: form.email.trim().toLowerCase(),
    zipCode: onlyDigits(form.zipCode)
  };
}

type Props = {
  value: ClinicFormData;
  errors: ClinicFormErrors;
  onChange: (next: ClinicFormData) => void;
  disabled?: boolean;
};

export function ClinicFormFields({ value, errors, onChange, disabled }: Props) {
  const set = (field: keyof ClinicFormData, fieldValue: string) => onChange({ ...value, [field]: fieldValue });

  return (
    <div className="ui-form-grid">
      <Field label="Razão social ou nome" error={errors.name} required>
        {(props) => (
          <input {...props} data-autofocus value={value.name} maxLength={160} disabled={disabled} onChange={(event) => set("name", event.target.value)} />
        )}
      </Field>
      <Field label="Nome fantasia" hint="Nome exibido no sistema, se diferente.">
        {(props) => (
          <input {...props} value={value.tradeName} maxLength={160} disabled={disabled} onChange={(event) => set("tradeName", event.target.value)} />
        )}
      </Field>
      <Field label="CNPJ ou CPF" error={errors.document}>
        {(props) => (
          <input
            {...props}
            inputMode="numeric"
            value={formatDocument(value.document)}
            disabled={disabled}
            onChange={(event) => set("document", onlyDigits(event.target.value).slice(0, 14))}
          />
        )}
      </Field>
      <Field label="Telefone" error={errors.phone}>
        {(props) => (
          <input
            {...props}
            type="tel"
            inputMode="tel"
            value={formatPhone(value.phone)}
            disabled={disabled}
            onChange={(event) => set("phone", onlyDigits(event.target.value).slice(0, 11))}
          />
        )}
      </Field>
      <Field label="E-mail da clínica" error={errors.email} wide>
        {(props) => (
          <input {...props} type="email" value={value.email} maxLength={160} disabled={disabled} onChange={(event) => set("email", event.target.value)} />
        )}
      </Field>
      <Field label="Endereço" wide>
        {(props) => (
          <input {...props} value={value.address} maxLength={240} disabled={disabled} onChange={(event) => set("address", event.target.value)} />
        )}
      </Field>
      <Field label="Cidade">
        {(props) => <input {...props} value={value.city} maxLength={120} disabled={disabled} onChange={(event) => set("city", event.target.value)} />}
      </Field>
      <Field label="UF" error={errors.state}>
        {(props) => (
          <select {...props} value={value.state} disabled={disabled} onChange={(event) => set("state", event.target.value)}>
            <option value="">Selecione</option>
            {BRAZILIAN_STATES.map((state) => (
              <option key={state} value={state}>
                {state}
              </option>
            ))}
          </select>
        )}
      </Field>
      <Field label="CEP" error={errors.zipCode}>
        {(props) => (
          <input
            {...props}
            inputMode="numeric"
            value={formatZipCode(value.zipCode)}
            disabled={disabled}
            onChange={(event) => set("zipCode", onlyDigits(event.target.value).slice(0, 8))}
          />
        )}
      </Field>
    </div>
  );
}
