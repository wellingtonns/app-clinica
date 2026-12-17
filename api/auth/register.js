import { json } from "./_utils.js";

// Cadastro público desativado: qualquer conta criada aqui tinha acesso total aos dados.
// Novos usuários são criados pelo seed (npm run prisma:seed) até existir o fluxo de convite.
export default async function handler(_req, res) {
  return json(res, 403, { error: "Cadastro desativado. Solicite acesso ao administrador da clínica." });
}
