import { Building2, Plus } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { PlatformStats } from "../../accountTypes";
import { ErrorState, SkeletonRows } from "../../components/ui/EmptyState";
import { apiRequest, errorMessage } from "../../utils/api";
import { ClinicStatus, clinicStatusLabels, clinicStatusTone } from "../../utils/roles";
import { CreateClinicWizard } from "./CreateClinicWizard";

const monthFormatter = new Intl.DateTimeFormat("pt-BR", { month: "short", year: "2-digit" });

function monthLabel(month: string) {
  const [year, monthNumber] = month.split("-").map(Number);
  return monthFormatter.format(new Date(year, monthNumber - 1, 1));
}

const numberFormatter = new Intl.NumberFormat("pt-BR");

export function AdminDashboardPage() {
  const navigate = useNavigate();
  const [stats, setStats] = useState<PlatformStats | null>(null);
  const [loadError, setLoadError] = useState("");
  const [isCreating, setIsCreating] = useState(false);

  const load = useCallback(async () => {
    setLoadError("");
    try {
      setStats(await apiRequest<PlatformStats>("/api/admin/stats"));
    } catch (error) {
      setLoadError(errorMessage(error, "Não foi possível carregar os indicadores."));
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const maxGrowth = stats ? Math.max(1, ...stats.growth.map((item) => item.newClinics)) : 1;
  const withAccess = stats ? stats.clinicsByStatus.ACTIVE + stats.clinicsByStatus.TRIAL : 0;

  return (
    <section className="ui-page">
      <header className="ui-page-header">
        <div>
          <h1>Painel da plataforma</h1>
          <p>Visão geral das clínicas que usam o SteticSoft.</p>
        </div>
        <button className="ui-button ui-button-primary" type="button" onClick={() => setIsCreating(true)}>
          <Plus size={18} aria-hidden="true" />
          Nova clínica
        </button>
      </header>

      {loadError ? (
        <ErrorState message={loadError} onRetry={() => void load()} />
      ) : !stats ? (
        <div className="ui-card">
          <SkeletonRows rows={3} columns={4} />
        </div>
      ) : (
        <>
          <div className="ui-stat-grid">
            <div className="ui-card ui-stat">
              <span>Clínicas cadastradas</span>
              <strong>{numberFormatter.format(stats.totalClinics)}</strong>
              <small>{numberFormatter.format(withAccess)} com acesso liberado</small>
            </div>
            <div className="ui-card ui-stat">
              <span>Novas clínicas (30 dias)</span>
              <strong>{numberFormatter.format(stats.newClinics30d)}</strong>
              <small>{numberFormatter.format(stats.clinicsByStatus.TRIAL)} em teste agora</small>
            </div>
            <div className="ui-card ui-stat">
              <span>Usuários de clínicas</span>
              <strong>{numberFormatter.format(stats.totalUsers)}</strong>
              <small>{numberFormatter.format(stats.activeUsers30d)} entraram nos últimos 30 dias</small>
            </div>
            <div className="ui-card ui-stat">
              <span>Pacientes / agendamentos</span>
              <strong>{numberFormatter.format(stats.totalPatients)}</strong>
              <small>{numberFormatter.format(stats.totalAppointments)} agendamentos no total</small>
            </div>
          </div>

          <div className="ui-two-columns">
            <div className="ui-card">
              <h2 className="ui-card-title">Clínicas por status</h2>
              <ul className="ui-status-list">
                {(Object.keys(clinicStatusLabels) as ClinicStatus[]).map((status) => (
                  <li key={status}>
                    <Link to={`/admin/clinicas?status=${status}`}>
                      <span className={`ui-badge ${clinicStatusTone[status]}`}>{clinicStatusLabels[status]}</span>
                      <strong>{numberFormatter.format(stats.clinicsByStatus[status] ?? 0)}</strong>
                    </Link>
                  </li>
                ))}
              </ul>
            </div>

            <div className="ui-card">
              <h2 className="ui-card-title">Novas clínicas por mês</h2>
              <table className="ui-bar-table">
                <caption className="ui-visually-hidden">Quantidade de clínicas criadas em cada um dos últimos 6 meses</caption>
                <tbody>
                  {stats.growth.map((item) => (
                    <tr key={item.month}>
                      <th scope="row">{monthLabel(item.month)}</th>
                      <td>
                        <span className="ui-bar" style={{ width: `${(item.newClinics / maxGrowth) * 100}%` }} aria-hidden="true" />
                      </td>
                      <td className="ui-bar-value">{item.newClinics}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {stats.totalClinics === 0 ? (
            <div className="ui-card ui-section-gap ui-callout">
              <Building2 size={22} aria-hidden="true" />
              <p>Nenhuma clínica cadastrada ainda. Use “Nova clínica” para criar a primeira com o administrador dela.</p>
            </div>
          ) : null}
        </>
      )}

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
