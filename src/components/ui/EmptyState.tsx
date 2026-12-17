import { ReactNode } from "react";
import { LucideIcon } from "lucide-react";

type Props = {
  icon: LucideIcon;
  title: string;
  description?: string;
  action?: ReactNode;
};

export function EmptyState({ icon: Icon, title, description, action }: Props) {
  return (
    <div className="ui-empty-state">
      <span className="ui-empty-state-icon" aria-hidden="true">
        <Icon size={26} />
      </span>
      <strong>{title}</strong>
      {description ? <p>{description}</p> : null}
      {action}
    </div>
  );
}

export function SkeletonRows({ rows = 5, columns = 4 }: { rows?: number; columns?: number }) {
  return (
    <div className="ui-skeleton-table" aria-busy="true" aria-label="Carregando">
      {Array.from({ length: rows }, (_, row) => (
        <div className="ui-skeleton-row" key={row}>
          {Array.from({ length: columns }, (__, column) => (
            <span className="ui-skeleton" key={column} />
          ))}
        </div>
      ))}
    </div>
  );
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="ui-error-state" role="alert">
      <p>{message}</p>
      {onRetry ? (
        <button className="ui-button ui-button-secondary" type="button" onClick={onRetry}>
          Tentar novamente
        </button>
      ) : null}
    </div>
  );
}
