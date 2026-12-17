import { History } from "lucide-react";
import { AuditEntry } from "../../accountTypes";
import { formatDateTime } from "../../utils/format";
import { EmptyState, ErrorState, SkeletonRows } from "../ui/EmptyState";

type Props = {
  // null = carregando.
  logs: AuditEntry[] | null;
  error?: string;
  onRetry?: () => void;
};

export function AuditLogList({ logs, error, onRetry }: Props) {
  if (error) return <ErrorState message={error} onRetry={onRetry} />;
  if (logs === null) return <SkeletonRows rows={3} columns={3} />;
  if (logs.length === 0) {
    return <EmptyState icon={History} title="Nenhum registro ainda" description="Ações como criar usuários, mudar status e excluir registros aparecem aqui." />;
  }

  return (
    <ol className="ui-audit-list">
      {logs.map((log) => (
        <li key={log.id}>
          <time dateTime={log.createdAt}>{formatDateTime(log.createdAt)}</time>
          <span>{log.summary || log.action}</span>
          <small>{log.actorEmail ? `por ${log.actorEmail}` : "pelo sistema"}</small>
        </li>
      ))}
    </ol>
  );
}
