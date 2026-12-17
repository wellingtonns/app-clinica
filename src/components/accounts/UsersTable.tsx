import { KeyRound, ShieldCheck, UserCheck, UserX } from "lucide-react";
import { useState } from "react";
import { ClinicUser } from "../../accountTypes";
import { apiRequest, errorMessage } from "../../utils/api";
import { formatDateTime } from "../../utils/format";
import { roleLabels } from "../../utils/roles";
import { ActionMenu } from "../ui/ActionMenu";
import { useConfirm } from "../ui/ConfirmDialog";
import { useToast } from "../ui/Toast";
import { ChangeRoleModal, ResetPasswordModal } from "./UserModals";

type Props = {
  users: ClinicUser[];
  currentUserId: string;
  updateEndpoint: (userId: string) => string;
  // Sem endpoint, a opção de redefinir senha não aparece.
  resetPasswordEndpoint?: (userId: string) => string;
  onUserChanged: (user: ClinicUser) => void;
};

export function UsersTable({ users, currentUserId, updateEndpoint, resetPasswordEndpoint, onUserChanged }: Props) {
  const toast = useToast();
  const confirm = useConfirm();
  const [busyUserId, setBusyUserId] = useState<string | null>(null);
  const [roleTarget, setRoleTarget] = useState<ClinicUser | null>(null);
  const [passwordTarget, setPasswordTarget] = useState<ClinicUser | null>(null);

  const toggleStatus = async (user: ClinicUser) => {
    const deactivating = user.status === "ACTIVE";
    const accepted = await confirm({
      title: deactivating ? `Desativar ${user.name}?` : `Reativar ${user.name}?`,
      description: deactivating
        ? "O usuário perde o acesso na hora e é desconectado de todos os dispositivos. Os registros feitos por ele são mantidos. Você pode reativar depois."
        : "O usuário volta a entrar com o mesmo e-mail e senha.",
      confirmLabel: deactivating ? "Desativar usuário" : "Reativar usuário",
      tone: deactivating ? "danger" : "default"
    });
    if (!accepted) return;

    setBusyUserId(user.id);
    try {
      const { user: saved } = await apiRequest<{ user: ClinicUser }>(updateEndpoint(user.id), {
        method: "PUT",
        body: { status: deactivating ? "INACTIVE" : "ACTIVE" }
      });
      toast.success(deactivating ? "Usuário desativado" : "Usuário reativado", saved.name);
      onUserChanged(saved);
    } catch (error) {
      toast.error("Não foi possível alterar o usuário", errorMessage(error));
    } finally {
      setBusyUserId(null);
    }
  };

  return (
    <>
      <div className="ui-table-wrap">
        <table className="ui-table">
          <thead>
            <tr>
              <th scope="col">Usuário</th>
              <th scope="col">Função</th>
              <th scope="col">Status</th>
              <th scope="col">Último acesso</th>
              <th scope="col">
                <span className="ui-visually-hidden">Ações</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {users.map((user) => {
              const isSelf = user.id === currentUserId;
              return (
                <tr key={user.id}>
                  <td>
                    <strong>{user.name}</strong>
                    {isSelf ? <span className="ui-badge ui-badge-info ui-badge-inline">Você</span> : null}
                    <span className="ui-cell-sub">{user.email}</span>
                  </td>
                  <td>{roleLabels[user.role] ?? user.role}</td>
                  <td>
                    <span className={`ui-badge ${user.status === "ACTIVE" ? "ui-badge-success" : ""}`}>
                      {user.status === "ACTIVE" ? "Ativo" : "Inativo"}
                    </span>
                  </td>
                  <td>{user.lastLoginAt ? formatDateTime(user.lastLoginAt) : "Nunca entrou"}</td>
                  <td className="ui-cell-actions">
                    <ActionMenu
                      label={`Ações para ${user.name}`}
                      disabled={busyUserId === user.id}
                      items={[
                        { label: "Alterar função", icon: ShieldCheck, onSelect: () => setRoleTarget(user), hidden: isSelf },
                        {
                          label: "Redefinir senha",
                          icon: KeyRound,
                          onSelect: () => setPasswordTarget(user),
                          hidden: !resetPasswordEndpoint
                        },
                        {
                          label: user.status === "ACTIVE" ? "Desativar" : "Reativar",
                          icon: user.status === "ACTIVE" ? UserX : UserCheck,
                          danger: user.status === "ACTIVE",
                          onSelect: () => void toggleStatus(user),
                          hidden: isSelf
                        }
                      ]}
                    />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {roleTarget ? (
        <ChangeRoleModal
          endpoint={updateEndpoint(roleTarget.id)}
          user={roleTarget}
          onClose={() => setRoleTarget(null)}
          onSaved={(saved) => {
            setRoleTarget(null);
            onUserChanged(saved);
          }}
        />
      ) : null}

      {passwordTarget && resetPasswordEndpoint ? (
        <ResetPasswordModal endpoint={resetPasswordEndpoint(passwordTarget.id)} user={passwordTarget} onClose={() => setPasswordTarget(null)} />
      ) : null}
    </>
  );
}
