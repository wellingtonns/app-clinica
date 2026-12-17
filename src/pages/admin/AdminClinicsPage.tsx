import { Building2, ChevronLeft, ChevronRight, Plus, Search } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { ClinicListResponse } from "../../accountTypes";
import { EmptyState, ErrorState, SkeletonRows } from "../../components/ui/EmptyState";
import { apiRequest, errorMessage } from "../../utils/api";
import { formatTimestampDate } from "../../utils/format";
import { ClinicStatus, clinicStatusLabels, clinicStatusTone } from "../../utils/roles";
import { formatDocument } from "../../utils/validators";
import { CreateClinicWizard } from "./CreateClinicWizard";

const PAGE_SIZE = 20;

function isClinicStatus(value: string | null): value is ClinicStatus {
  return Boolean(value && value in clinicStatusLabels);
}

export function AdminClinicsPage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const statusParam = searchParams.get("status");
  const status = isClinicStatus(statusParam) ? statusParam : "";
  const query = searchParams.get("q") ?? "";
  const page = Math.max(1, Number(searchParams.get("page")) || 1);

  const [searchInput, setSearchInput] = useState(query);
  const [data, setData] = useState<ClinicListResponse | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [reloadKey, setReloadKey] = useState(0);
  const [isCreating, setIsCreating] = useState(false);

  const updateParams = useCallback(
    (changes: Record<string, string>) => {
      setSearchParams(
        (current) => {
          const next = new URLSearchParams(current);
          for (const [key, value] of Object.entries(changes)) {
            if (value) next.set(key, value);
            else next.delete(key);
          }
          return next;
        },
        { replace: true }
      );
    },
    [setSearchParams]
  );

  // Espera o usuário parar de digitar antes de buscar.
  useEffect(() => {
    if (searchInput.trim() === query) return;
    const timer = window.setTimeout(() => updateParams({ q: searchInput.trim(), page: "" }), 350);
    return () => window.clearTimeout(timer);
  }, [searchInput, query, updateParams]);

  useEffect(() => {
    let isCurrent = true;
    const params = new URLSearchParams({ page: String(page), pageSize: String(PAGE_SIZE) });
    if (query) params.set("q", query);
    if (status) params.set("status", status);

    setIsLoading(true);
    setLoadError("");
    apiRequest<ClinicListResponse>(`/api/admin/clinics?${params.toString()}`)
      .then((response) => {
        if (isCurrent) setData(response);
      })
      .catch((error: unknown) => {
        if (isCurrent) setLoadError(errorMessage(error, "Não foi possível carregar as clínicas."));
      })
      .finally(() => {
        if (isCurrent) setIsLoading(false);
      });

    return () => {
      isCurrent = false;
    };
  }, [page, query, status, reloadKey]);

  const totalPages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;
  const hasFilters = Boolean(query || status);

  return (
    <section className="ui-page">
      <header className="ui-page-header">
        <div>
          <h1>Clínicas</h1>
          <p>Cadastro, situação e acesso de cada clínica.</p>
        </div>
        <button className="ui-button ui-button-primary" type="button" onClick={() => setIsCreating(true)}>
          <Plus size={18} aria-hidden="true" />
          Nova clínica
        </button>
      </header>

      <div className="ui-card">
        <div className="ui-filter-bar" role="search">
          <label className="ui-field">
            <span>Buscar</span>
            <span className="ui-input-icon">
              <Search size={16} aria-hidden="true" />
              <input
                type="search"
                placeholder="Nome, e-mail, cidade ou CNPJ"
                value={searchInput}
                onChange={(event) => setSearchInput(event.target.value)}
              />
            </span>
          </label>
          <label className="ui-field ui-field-narrow">
            <span>Status</span>
            <select value={status} onChange={(event) => updateParams({ status: event.target.value, page: "" })}>
              <option value="">Todos</option>
              {(Object.keys(clinicStatusLabels) as ClinicStatus[]).map((option) => (
                <option key={option} value={option}>
                  {clinicStatusLabels[option]}
                </option>
              ))}
            </select>
          </label>
          {hasFilters ? (
            <button
              className="ui-button ui-button-ghost"
              type="button"
              onClick={() => {
                setSearchInput("");
                setSearchParams(new URLSearchParams(), { replace: true });
              }}
            >
              Limpar filtros
            </button>
          ) : null}
        </div>

        {loadError ? (
          <ErrorState message={loadError} onRetry={() => setReloadKey((key) => key + 1)} />
        ) : isLoading && !data ? (
          <SkeletonRows rows={6} columns={5} />
        ) : data && data.clinics.length === 0 ? (
          <EmptyState
            icon={Building2}
            title={hasFilters ? "Nenhuma clínica encontrada" : "Nenhuma clínica cadastrada"}
            description={hasFilters ? "Ajuste a busca ou o filtro de status." : "Crie a primeira clínica com o administrador dela."}
          />
        ) : data ? (
          <>
            {isLoading ? <div className="ui-loading-bar" role="progressbar" aria-label="Atualizando lista" /> : null}
            <div className="ui-table-wrap">
              <table className="ui-table">
                <thead>
                  <tr>
                    <th scope="col">Clínica</th>
                    <th scope="col">Status</th>
                    <th scope="col">Cidade</th>
                    <th scope="col">Usuários</th>
                    <th scope="col">Pacientes</th>
                    <th scope="col">Criada em</th>
                  </tr>
                </thead>
                <tbody>
                  {data.clinics.map((clinic) => (
                    <tr key={clinic.id}>
                      <td>
                        <Link className="ui-row-link" to={`/admin/clinicas/${clinic.id}`}>
                          {clinic.tradeName || clinic.name}
                        </Link>
                        <span className="ui-cell-sub">{clinic.document ? formatDocument(clinic.document) : clinic.email || "-"}</span>
                      </td>
                      <td>
                        <span className={`ui-badge ${clinicStatusTone[clinic.status] ?? ""}`}>{clinicStatusLabels[clinic.status] ?? clinic.status}</span>
                        {clinic.status === "TRIAL" && clinic.trialEndsAt ? (
                          <span className="ui-cell-sub">até {formatTimestampDate(clinic.trialEndsAt)}</span>
                        ) : null}
                      </td>
                      <td>{[clinic.city, clinic.state].filter(Boolean).join(" / ") || "-"}</td>
                      <td>{clinic.usersCount}</td>
                      <td>{clinic.patientsCount}</td>
                      <td>{formatTimestampDate(clinic.createdAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <nav className="ui-pagination" aria-label="Paginação">
              <span aria-live="polite">
                {data.total} clínica(s) · página {data.page} de {totalPages}
              </span>
              <div>
                <button
                  className="ui-button ui-button-secondary ui-button-sm"
                  type="button"
                  disabled={page <= 1 || isLoading}
                  onClick={() => updateParams({ page: String(page - 1) })}
                >
                  <ChevronLeft size={16} aria-hidden="true" />
                  Anterior
                </button>
                <button
                  className="ui-button ui-button-secondary ui-button-sm"
                  type="button"
                  disabled={page >= totalPages || isLoading}
                  onClick={() => updateParams({ page: String(page + 1) })}
                >
                  Próxima
                  <ChevronRight size={16} aria-hidden="true" />
                </button>
              </div>
            </nav>
          </>
        ) : null}
      </div>

      {isCreating ? (
        <CreateClinicWizard
          onClose={() => setIsCreating(false)}
          onCreated={(clinicId) => {
            setIsCreating(false);
            navigate(`/admin/clinicas/${clinicId}`);
          }}
        />
      ) : null}
    </section>
  );
}
