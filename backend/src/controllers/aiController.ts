import { Response, NextFunction } from 'express';
import { prisma } from '../database/prisma';
import { geminiService } from '../ai/geminiService';
import {
  extractContactDataSchema,
  suggestReplySchema,
} from '../validators/schemas';
import { AppError } from '../middlewares/errorHandler';
import { AuthenticatedRequest } from '../types';

export async function getAiStatus(
  _req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const info = geminiService.getConfigInfo();
    res.json(info);
  } catch (err) {
    next(err);
  }
}

export async function testAiConnection(
  _req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const result = await geminiService.testConnection();
    res.json(result);
  } catch (err) {
    next(err);
  }
}

export async function suggestReply(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { conversationId } = suggestReplySchema.parse(req.body);

    const conversation = await prisma.conversation.findUnique({
      where: { id: conversationId },
      include: {
        contact: true,
        messages: {
          orderBy: { timestamp: 'asc' },
          take: 20,
        },
      },
    });

    if (!conversation) {
      throw new AppError('Conversa não encontrada.', 404);
    }

    let suggestion: string;
    try {
      suggestion = await geminiService.suggestReply({
        contactName: conversation.contact.nome,
        category: conversation.contact.categoria,
        messages: conversation.messages.map((m) => ({
          direcao: m.direcao,
          conteudo: m.conteudo,
          timestamp: m.timestamp,
        })),
      });
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Não foi possível gerar sugestão com a IA no momento.';
      throw new AppError(msg, 503);
    }

    await prisma.aiInteraction.create({
      data: {
        conversationId: conversation.id,
        tipo: 'SUGGEST_REPLY',
        resultado: suggestion,
      },
    });

    res.json({ suggestion });
  } catch (err) {
    next(err);
  }
}

export async function extractContactData(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { conversationId } = extractContactDataSchema.parse(req.body);

    const conversation = await prisma.conversation.findUnique({
      where: { id: conversationId },
      include: {
        contact: true,
        messages: {
          orderBy: { timestamp: 'asc' },
          take: 30,
        },
      },
    });

    if (!conversation) {
      throw new AppError('Conversa não encontrada.', 404);
    }

    let extracted;
    try {
      extracted = await geminiService.extractContactData({
        messages: conversation.messages.map((m) => ({
          direcao: m.direcao,
          conteudo: m.conteudo,
          timestamp: m.timestamp,
        })),
        phone: conversation.contact.telefone,
        category: conversation.contact.categoria,
      });
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Não foi possível extrair dados com a IA no momento.';
      throw new AppError(msg, 503);
    }

    await prisma.aiInteraction.create({
      data: {
        conversationId: conversation.id,
        tipo: 'EXTRACT_CONTACT_DATA',
        resultado: JSON.stringify(extracted),
      },
    });

    res.json({ extracted });
  } catch (err) {
    next(err);
  }
}
