import { Plus, Search, Users } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { ClinicUser } from "../../accountTypes";
import { CreateUserModal } from "../../components/accounts/UserModals";
import { UsersTable } from "../../components/accounts/UsersTable";
import { EmptyState, ErrorState, SkeletonRows } from "../../components/ui/EmptyState";
import { useAuth } from "../../hooks/useAuth";
import { apiRequest, errorMessage } from "../../utils/api";
import { ClinicRole, roleLabels } from "../../utils/roles";

function sortUsers(users: ClinicUser[]) {
  return [...users].sort((a, b) => a.status.localeCompare(b.status) || a.name.localeCompare(b.name, "pt-BR"));
}

export function UsersPage() {
  const { user: currentUser } = useAuth();
  const [users, setUsers] = useState<ClinicUser[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState<ClinicRole | "">("");
  const [isCreating, setIsCreating] = useState(false);

  const load = useCallback(async () => {
    setIsLoading(true);
    setLoadError("");
    try {
      const response = await apiRequest<{ users: ClinicUser[] }>("/api/team/users");
      setUsers(sortUsers(response.users));
    } catch (error) {
      setLoadError(errorMessage(error, "Não foi possível carregar os usuários."));
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    return users.filter(
      (user) =>
        (!roleFilter || user.role === roleFilter) &&
        (!term || user.name.toLowerCase().includes(term) || user.email.toLowerCase().includes(term))
    );
  }, [users, search, roleFilter]);

  const activeCount = users.filter((user) => user.status === "ACTIVE").length;

  const replaceUser = (saved: ClinicUser) => setUsers((current) => sortUsers(current.map((user) => (user.id === saved.id ? saved : user))));

  return (
    <section className="ui-page">
      <header className="ui-page-header">
        <div>
          <h1>Usuários da clínica</h1>
          <p>Quem acessa o sistema e o que cada pessoa pode fazer.</p>
        </div>
        <button className="ui-button ui-button-primary" type="button" onClick={() => setIsCreating(true)}>
          <Plus size={18} aria-hidden="true" />
          Novo usuário
        </button>
      </header>

      <div className="ui-card">
        <div className="ui-filter-bar">
          <label className="ui-field">
            <span>Buscar</span>
            <span className="ui-input-icon">
              <Search size={16} aria-hidden="true" />
              <input type="search" placeholder="Nome ou e-mail" value={search} onChange={(event) => setSearch(event.target.value)} />
            </span>
          </label>
          <label className="ui-field ui-field-narrow">
            <span>Função</span>
            <select value={roleFilter} onChange={(event) => setRoleFilter(event.target.value as ClinicRole | "")}>
              <option value="">Todas</option>
              {(Object.keys(roleLabels) as ClinicRole[]).map((role) => (
                <option key={role} value={role}>
                  {roleLabels[role]}
                </option>
              ))}
            </select>
          </label>
        </div>

        {!isLoading && !loadError ? (
          <p className="ui-muted" aria-live="polite">
            {users.length} usuário(s), {activeCount} ativo(s).
          </p>
        ) : null}

        {isLoading ? (
          <SkeletonRows rows={4} columns={4} />
        ) : loadError ? (
          <ErrorState message={loadError} onRetry={() => void load()} />
        ) : filtered.length === 0 ? (
          <EmptyState
            icon={Users}
            title={users.length === 0 ? "Nenhum usuário cadastrado" : "Nenhum usuário encontrado"}
            description={users.length === 0 ? "Cadastre a equipe para que cada pessoa tenha o próprio acesso." : "Ajuste a busca ou o filtro de função."}
          />
        ) : (
          <UsersTable
            users={filtered}
            currentUserId={currentUser?.id ?? ""}
            updateEndpoint={(id) => `/api/team/user?id=${encodeURIComponent(id)}`}
            resetPasswordEndpoint={(id) => `/api/team/user-password?id=${encodeURIComponent(id)}`}
            onUserChanged={replaceUser}
          />
        )}
      </div>

      {isCreating ? (
        <CreateUserModal
          endpoint="/api/team/users"
          onClose={() => setIsCreating(false)}
          onCreated={(user) => {
            setIsCreating(false);
            setUsers((current) => sortUsers([...current, user]));
          }}
        />
      ) : null}
    </section>
  );
}
