import { ReactNode, useId } from "react";

type Props = {
  label: string;
  error?: string;
  hint?: string;
  required?: boolean;
  wide?: boolean;
  className?: string;
  // Recebe o id e os atributos de acessibilidade para ligar o rótulo e o erro ao campo.
  children: (props: { id: string; "aria-invalid": boolean; "aria-describedby"?: string; required?: boolean }) => ReactNode;
};

// Rótulo + campo + mensagem de erro/ajuda, com aria ligando tudo para leitores de tela.
export function Field({ label, error, hint, required, wide, className, children }: Props) {
  const id = useId();
  const messageId = `${id}-message`;
  const message = error || hint;

  return (
    <div className={["ui-field", error ? "ui-field-invalid" : "", wide ? "ui-field-wide" : "", className ?? ""].filter(Boolean).join(" ")}>
      <span>
        <label htmlFor={id}>{label}</label>
        {required ? <span aria-hidden="true"> *</span> : null}
      </span>
      {children({ id, "aria-invalid": Boolean(error), "aria-describedby": message ? messageId : undefined, required })}
      {error ? (
        <small className="ui-field-error" id={messageId} role="alert">
          {error}
        </small>
      ) : hint ? (
        <small className="ui-field-hint" id={messageId}>
          {hint}
        </small>
      ) : null}
    </div>
  );
}
