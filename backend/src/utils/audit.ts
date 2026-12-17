import { prisma } from '../database/prisma';
import { logger } from '../config/logger';

interface AuditParams {
  userId?: string | null;
  acao: string;
  entidade: string;
  entidadeId?: string | null;
  detalhes?: string | null;
  ip?: string | null;
}

export async function recordAuditLog(params: AuditParams): Promise<void> {
  try {
    await prisma.auditLog.create({
      data: {
        userId: params.userId ?? null,
        acao: params.acao,
        entidade: params.entidade,
        entidadeId: params.entidadeId ?? null,
        detalhes: params.detalhes ?? null,
        ip: params.ip ?? null,
      },
    });
  } catch (err) {
    logger.warn({ err }, 'Falha ao gravar registro de auditoria');
  }
}
