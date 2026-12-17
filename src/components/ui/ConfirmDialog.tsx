import { createContext, ReactNode, useCallback, useContext, useRef, useState } from "react";
import { AlertTriangle } from "lucide-react";
import { Modal } from "./Modal";

type ConfirmOptions = {
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: "danger" | "default";
};

type ConfirmFn = (options: ConfirmOptions) => Promise<boolean>;

const ConfirmContext = createContext<ConfirmFn | null>(null);

// Substitui window.confirm por um diálogo acessível que explica o impacto da ação.
export function ConfirmProvider({ children }: { children: ReactNode }) {
  const [options, setOptions] = useState<ConfirmOptions | null>(null);
  const resolverRef = useRef<((value: boolean) => void) | null>(null);

  const confirm = useCallback<ConfirmFn>((nextOptions) => {
    resolverRef.current?.(false);
    setOptions(nextOptions);
    return new Promise<boolean>((resolve) => {
      resolverRef.current = resolve;
    });
  }, []);

  const close = (value: boolean) => {
    resolverRef.current?.(value);
    resolverRef.current = null;
    setOptions(null);
  };

  const isDanger = options?.tone !== "default";

  return (
    <ConfirmContext.Provider value={confirm}>
      {children}
      {options ? (
        <Modal
          title={options.title}
          onClose={() => close(false)}
          size="sm"
          role="alertdialog"
          footer={
            <>
              <button className="ui-button ui-button-secondary" type="button" onClick={() => close(false)} data-autofocus>
                {options.cancelLabel ?? "Cancelar"}
              </button>
              <button className={`ui-button ${isDanger ? "ui-button-danger" : "ui-button-primary"}`} type="button" onClick={() => close(true)}>
                {options.confirmLabel ?? "Confirmar"}
              </button>
            </>
          }
        >
          <div className="ui-confirm-body">
            {isDanger ? (
              <span className="ui-confirm-icon" aria-hidden="true">
                <AlertTriangle size={22} />
              </span>
            ) : null}
            <p>{options.description}</p>
          </div>
        </Modal>
      ) : null}
    </ConfirmContext.Provider>
  );
}

export function useConfirm() {
  const context = useContext(ConfirmContext);
  if (!context) throw new Error("useConfirm deve ser usado dentro de ConfirmProvider.");
  return context;
}
