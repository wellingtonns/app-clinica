import { prisma } from "../_prisma.js";

// Registra uma ação administrativa. Nunca interrompe a operação principal se falhar.
// Não grave senhas, tokens nem dados clínicos em metadata.
export async function writeAudit(ctx, { clinicId = null, action, entityType, entityId = "", summary = "", metadata = {} }) {
  try {
    await prisma.auditLog.create({
      data: {
        clinicId,
        actorUserId: ctx?.userId ?? null,
        actorEmail: ctx?.user?.email ?? "",
        action,
        entityType,
        entityId: String(entityId ?? ""),
        summary: String(summary).slice(0, 500),
        metadata
      }
    });
  } catch (error) {
    console.error("[audit] Falha ao registrar auditoria", action, error?.code ?? error?.message);
  }
}
