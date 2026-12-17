import { Response, NextFunction } from 'express';
import { prisma } from '../database/prisma';
import { quickReplySchema } from '../validators/schemas';
import { AppError } from '../middlewares/errorHandler';
import { AuthenticatedRequest } from '../types';
import { createDatabaseBackup } from '../utils/backup';
import { recordAuditLog } from '../utils/audit';
import { env } from '../config/env';

export async function listCategories(
  _req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const categories = await prisma.category.findMany({
      orderBy: { nome: 'asc' },
    });
    res.json({ categories });
  } catch (err) {
    next(err);
  }
}

export async function listQuickReplies(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const categoria = typeof req.query.categoria === 'string' ? req.query.categoria : undefined;
    const quickReplies = await prisma.quickReply.findMany({
      where: {
        ativo: true,
        ...(categoria
          ? {
              OR: [{ categoria: null }, { categoria }],
            }
          : {}),
      },
      orderBy: { titulo: 'asc' },
    });
    res.json({ quickReplies });
  } catch (err) {
    next(err);
  }
}

export async function createQuickReply(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const data = quickReplySchema.parse(req.body);
    const created = await prisma.quickReply.create({
      data: {
        titulo: data.titulo.trim(),
        atalho: data.atalho.trim().toLowerCase(),
        categoria: data.categoria ?? null,
        conteudo: data.conteudo.trim(),
      },
    });
    await recordAuditLog({
      userId: req.user?.id,
      acao: 'CREATE_QUICK_REPLY',
      entidade: 'QuickReply',
      entidadeId: created.id,
      detalhes: `Atalho ${created.atalho}`,
      ip: req.ip,
    });
    res.status(201).json({ quickReply: created });
  } catch (err) {
    next(err);
  }
}

export async function deleteQuickReply(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const id = String(req.params.id);
    const existing = await prisma.quickReply.findUnique({ where: { id } });
    if (!existing) {
      throw new AppError('Resposta rápida não encontrada.', 404);
    }
    await prisma.quickReply.delete({ where: { id } });
    await recordAuditLog({
      userId: req.user?.id,
      acao: 'DELETE_QUICK_REPLY',
      entidade: 'QuickReply',
      entidadeId: id,
      detalhes: `Atalho ${existing.atalho} removido`,
      ip: req.ip,
    });
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
}

export async function listAuditLogs(
  _req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const logs = await prisma.auditLog.findMany({
      orderBy: { createdAt: 'desc' },
      take: 50,
      include: {
        user: { select: { id: true, nome: true, email: true, perfil: true } },
      },
    });
    res.json({ logs, lgpdRetentionDays: env.lgpdRetentionDays });
  } catch (err) {
    next(err);
  }
}

export async function triggerDatabaseBackup(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const backup = await createDatabaseBackup();
    await recordAuditLog({
      userId: req.user?.id,
      acao: 'DATABASE_BACKUP',
      entidade: 'Database',
      detalhes: `Backup gerado: ${backup.filename} (${backup.sizeBytes} bytes)`,
      ip: req.ip,
    });
    res.json({
      ok: true,
      filename: backup.filename,
      sizeBytes: backup.sizeBytes,
      message: 'Backup do banco de dados realizado com sucesso.',
    });
  } catch (err) {
    next(err);
  }
}
