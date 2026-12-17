import { clinicHasAccess, loadSessionUser } from "../_lib/session.js";
import { permissionsForRole } from "../_lib/roles.js";
import { clearSessionCookie, json, publicUser } from "./_utils.js";

export default async function handler(req, res) {
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return json(res, 405, { error: "Método não permitido." });
  }

  try {
    const user = await loadSessionUser(req);
    if (!user) {
      clearSessionCookie(res);
      return json(res, 401, { error: "Sessão não encontrada." });
    }

    // Clínica suspensa: o administrador global continua entrando, mas sem acesso aos dados da clínica.
    const hasClinicAccess = clinicHasAccess(user.clinic);
    if (!hasClinicAccess && !user.isPlatformAdmin) {
      clearSessionCookie(res);
      return json(res, 403, { error: "O acesso desta clínica está suspenso. Fale com o suporte do SteticSoft." });
    }

    const visibleUser = hasClinicAccess ? user : { ...user, clinic: null };
    return json(res, 200, { user: publicUser(visibleUser, hasClinicAccess ? permissionsForRole(user.role) : []) });
  } catch (error) {
    console.error("[auth:me]", error?.code ?? "", error?.message ?? error);
    return json(res, 500, { error: "Não foi possível verificar a sessão." });
  }
}
