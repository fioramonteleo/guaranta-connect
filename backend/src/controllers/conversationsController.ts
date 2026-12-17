import { Response, NextFunction } from 'express';
import { prisma } from '../database/prisma';
import {
  sendMessageSchema,
  updateConversationStatusSchema,
} from '../validators/schemas';
import { AppError } from '../middlewares/errorHandler';
import { AuthenticatedRequest } from '../types';
import {
  forwardConversationMessage,
  sendConversationMessage,
} from '../services/messageService';
import { socketManager } from '../sockets/socketManager';
import { recordAuditLog } from '../utils/audit';

function normalizeCategoryFilter(raw: string): string | null {
  const upper = raw.trim().toUpperCase();
  if (!upper || upper === 'ALL' || upper === 'TODOS') return null;
  if (upper === 'FUNCIONARIO' || upper === 'FUNCIONÁRIO' || upper === 'FUNCIONARIO_PREFEITURA') {
    return 'FUNCIONARIO_PREFEITURA';
  }
  if (upper === 'CLT') return 'CLT';
  if (upper === 'CDHU') return 'CDHU';
  if (upper === 'OUTROS') return 'OUTROS';
  return upper;
}

export async function listConversations(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
    const rawCat =
      typeof req.query.category === 'string'
        ? req.query.category
        : typeof req.query.categoria === 'string'
        ? req.query.categoria
        : '';
    const categoria = normalizeCategoryFilter(rawCat);
    const status = typeof req.query.status === 'string' ? req.query.status.trim() : '';
    const includeArchived = req.query.includeArchived === 'true';

    const contactConditions: Array<Record<string, unknown>> = [];
    if (categoria) {
      contactConditions.push({
        OR: [
          { categoria },
          { categorias: { contains: `"${categoria}"` } },
        ],
      });
    }

    if (search) {
      const digits = search.replace(/\D/g, '');
      const formattedCpf =
        digits.length === 11
          ? `${digits.slice(0, 3)}.${digits.slice(3, 6)}.${digits.slice(6, 9)}-${digits.slice(9, 11)}`
          : null;

      contactConditions.push({
        OR: [
          { nome: { contains: search, mode: 'insensitive' } },
          { telefone: { contains: digits || search, mode: 'insensitive' } },
          { cpf: { contains: search, mode: 'insensitive' } },
          ...(digits ? [{ cpf: { contains: digits, mode: 'insensitive' } }] : []),
          ...(formattedCpf ? [{ cpf: { contains: formattedCpf, mode: 'insensitive' } }] : []),
          { numeroConta: { contains: search, mode: 'insensitive' } },
          { matricula: { contains: search, mode: 'insensitive' } },
        ],
      });
    }

    const contactWhere: Record<string, unknown> =
      contactConditions.length > 0 ? { AND: contactConditions } : {};

    const where: Record<string, unknown> = {
      contact: contactWhere,
    };

    if (status && status !== 'TODOS') {
      where.status = status;
    } else if (!includeArchived) {
      where.status = { not: 'ARQUIVADO' };
    }

    const conversations = await prisma.conversation.findMany({
      where,
      include: {
        contact: true,
        assignedUser: { select: { id: true, nome: true, email: true, perfil: true } },
        messages: {
          orderBy: { timestamp: 'desc' },
          take: 1,
        },
      },
      orderBy: { lastMessageAt: 'desc' },
    });

    // Indicadores reais do banco (excluindo arquivadas para métricas ativas)
    const [totalAtivas, naoLidas, emAtendimento, resolvidas, arquivadas] = await Promise.all([
      prisma.conversation.count({ where: { status: { not: 'ARQUIVADO' } } }),
      prisma.conversation.count({ where: { unreadCount: { gt: 0 }, status: { not: 'ARQUIVADO' } } }),
      prisma.conversation.count({ where: { status: 'EM_ATENDIMENTO' } }),
      prisma.conversation.count({ where: { status: 'RESOLVIDO' } }),
      prisma.conversation.count({ where: { status: 'ARQUIVADO' } }),
    ]);

    res.json({
      conversations,
      indicators: {
        total: totalAtivas,
        unread: naoLidas,
        inProgress: emAtendimento,
        resolved: resolvidas,
        archived: arquivadas,
      },
    });
  } catch (err) {
    next(err);
  }
}

export async function getConversationById(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const id = String(req.params.id);
    const conversation = await prisma.conversation.findUnique({
      where: { id },
      include: {
        contact: true,
        assignedUser: { select: { id: true, nome: true, email: true, perfil: true } },
      },
    });

    if (!conversation) {
      throw new AppError('Conversa não encontrada.', 404);
    }

    res.json({ conversation });
  } catch (err) {
    next(err);
  }
}

export async function listConversationMessages(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const id = String(req.params.id);
    const limit = Math.min(Math.max(Number(req.query.limit || 40), 1), 100);
    const cursor = typeof req.query.cursor === 'string' ? req.query.cursor : undefined;

    const conversation = await prisma.conversation.findUnique({ where: { id } });
    if (!conversation) {
      throw new AppError('Conversa não encontrada.', 404);
    }

    const rows = await prisma.message.findMany({
      where: { conversationId: id },
      orderBy: [{ timestamp: 'desc' }, { createdAt: 'desc' }],
      take: limit + 1,
      ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
    });

    const hasMore = rows.length > limit;
    const sliced = hasMore ? rows.slice(0, limit) : rows;
    const nextCursor = hasMore ? sliced[sliced.length - 1]?.id ?? null : null;

    // Retorna em ordem cronológica crescente para renderização no chat
    const messages = sliced.reverse();

    res.json({
      messages,
      hasMore,
      nextCursor,
    });
  } catch (err) {
    next(err);
  }
}

export async function postMessage(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const id = String(req.params.id);
    const { conteudo, clientMessageId } = sendMessageSchema.parse(req.body);

    const result = await sendConversationMessage({
      conversationId: id,
      conteudo,
      userId: req.user?.id,
      clientMessageId,
    });

    res.status(201).json(result);
  } catch (err) {
    if (err instanceof Error && err.message === 'Conversa não encontrada.') {
      return next(new AppError(err.message, 404));
    }
    next(err);
  }
}

export async function updateConversationStatus(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const id = String(req.params.id);
    const { status } = updateConversationStatusSchema.parse(req.body);

    const existing = await prisma.conversation.findUnique({ where: { id } });
    if (!existing) {
      throw new AppError('Conversa não encontrada.', 404);
    }

    const updated = await prisma.conversation.update({
      where: { id },
      data: {
        status,
        assignedUserId:
          status === 'EM_ATENDIMENTO' && !existing.assignedUserId
            ? req.user?.id ?? null
            : existing.assignedUserId,
      },
      include: {
        contact: true,
        assignedUser: { select: { id: true, nome: true, email: true, perfil: true } },
        messages: { orderBy: { timestamp: 'desc' }, take: 1 },
      },
    });

    await recordAuditLog({
      userId: req.user?.id,
      acao: 'UPDATE_CONVERSATION_STATUS',
      entidade: 'Conversation',
      entidadeId: id,
      detalhes: `Status alterado de ${existing.status} para ${status}`,
      ip: req.ip,
    });

    socketManager.emit('conversation:updated', updated);
    res.json({ conversation: updated });
  } catch (err) {
    next(err);
  }
}

export async function markConversationRead(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const id = String(req.params.id);
    const existing = await prisma.conversation.findUnique({ where: { id } });
    if (!existing) {
      throw new AppError('Conversa não encontrada.', 404);
    }

    const updated = await prisma.conversation.update({
      where: { id },
      data: { unreadCount: 0 },
      include: {
        contact: true,
        assignedUser: { select: { id: true, nome: true, email: true, perfil: true } },
        messages: { orderBy: { timestamp: 'desc' }, take: 1 },
      },
    });

    socketManager.emit('conversation:updated', updated);
    socketManager.emit('conversation:unread', { conversationId: id, unreadCount: 0 });
    res.json({ conversation: updated });
  } catch (err) {
    next(err);
  }
}

export async function markConversationUnread(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const id = String(req.params.id);
    const existing = await prisma.conversation.findUnique({ where: { id } });
    if (!existing) {
      throw new AppError('Conversa não encontrada.', 404);
    }

    const nextUnread = existing.unreadCount > 0 ? existing.unreadCount : 1;
    const updated = await prisma.conversation.update({
      where: { id },
      data: { unreadCount: nextUnread },
      include: {
        contact: true,
        assignedUser: { select: { id: true, nome: true, email: true, perfil: true } },
        messages: { orderBy: { timestamp: 'desc' }, take: 1 },
      },
    });

    socketManager.emit('conversation:updated', updated);
    socketManager.emit('conversation:unread', { conversationId: id, unreadCount: nextUnread });
    res.json({ conversation: updated });
  } catch (err) {
    next(err);
  }
}

export async function forwardMessage(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const targetConversationId = String(req.params.id);
    const messageId =
      typeof req.body?.messageId === 'string' ? req.body.messageId.trim() : '';

    if (!messageId) {
      throw new AppError('messageId é obrigatório para encaminhar.', 400);
    }

    const result = await forwardConversationMessage({
      messageId,
      targetConversationId,
      userId: req.user?.id,
    });

    res.status(201).json(result);
  } catch (err) {
    if (
      err instanceof Error &&
      (err.message.includes('não encontrada'))
    ) {
      return next(new AppError(err.message, 404));
    }
    next(err);
  }
}
