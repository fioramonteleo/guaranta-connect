import { prisma } from '../database/prisma';
import { logger } from '../config/logger';
import { socketManager } from '../sockets/socketManager';
import { whatsappService } from '../whatsapp/baileysService';
import { IncomingWhatsAppMessage } from '../whatsapp/whatsappProvider';
import { sanitizePhone } from '../utils/validation';

export async function handleIncomingWhatsAppMessage(incoming: IncomingWhatsAppMessage) {
  const cleanPhone = sanitizePhone(incoming.phone);
  if (!cleanPhone) return null;

  // Evita duplicação pelo whatsappMessageId
  const existingMsg = await prisma.message.findUnique({
    where: { whatsappMessageId: incoming.whatsappMessageId },
  });
  if (existingMsg) {
    return existingMsg;
  }

  // Localiza ou cria contato sem duplicar
  let contact = await prisma.contact.findUnique({
    where: { telefone: cleanPhone },
  });

  if (!contact) {
    const defaultCategory = await prisma.category.findUnique({
      where: { slug: 'OUTROS' },
    });

    contact = await prisma.contact.create({
      data: {
        nome: incoming.pushName?.trim() || `Contato ${cleanPhone.slice(-4)}`,
        telefone: cleanPhone,
        whatsappJid: incoming.whatsappJid || null,
        categoria: 'OUTROS',
        categoryId: defaultCategory?.id ?? null,
      },
    });
  } else if (incoming.whatsappJid && contact.whatsappJid !== incoming.whatsappJid) {
    contact = await prisma.contact.update({
      where: { id: contact.id },
      data: { whatsappJid: incoming.whatsappJid },
    });
  }

  // Localiza ou cria conversa única por contato
  let conversation = await prisma.conversation.findUnique({
    where: { contactId: contact.id },
  });

  if (!conversation) {
    conversation = await prisma.conversation.create({
      data: {
        contactId: contact.id,
        status: 'ABERTO',
        unreadCount: 1,
        lastMessageAt: incoming.timestamp,
      },
    });
  } else {
    conversation = await prisma.conversation.update({
      where: { id: conversation.id },
      data: {
        unreadCount: { increment: 1 },
        lastMessageAt: incoming.timestamp,
        status: conversation.status === 'ARQUIVADO' ? 'ABERTO' : conversation.status,
      },
    });
  }

  const message = await prisma.message.create({
    data: {
      conversationId: conversation.id,
      whatsappMessageId: incoming.whatsappMessageId,
      conteudo: incoming.content,
      tipo: 'TEXT',
      direcao: 'INBOUND',
      status: 'DELIVERED',
      timestamp: incoming.timestamp,
    },
  });

  const updatedConversation = await prisma.conversation.findUnique({
    where: { id: conversation.id },
    include: {
      contact: true,
      assignedUser: { select: { id: true, nome: true, email: true, perfil: true } },
      messages: { orderBy: { timestamp: 'desc' }, take: 1 },
    },
  });

  socketManager.emit('message:new', {
    conversationId: conversation.id,
    contactName: contact.nome,
    contactCategory: contact.categoria,
    message,
  });
  socketManager.emitToConversation(conversation.id, 'message:new', {
    conversationId: conversation.id,
    contactName: contact.nome,
    contactCategory: contact.categoria,
    message,
  });
  socketManager.emit('conversation:updated', updatedConversation);
  socketManager.emit('conversation:unread', {
    conversationId: conversation.id,
    unreadCount: conversation.unreadCount,
  });

  return message;
}

export async function sendConversationMessage(params: {
  conversationId: string;
  conteudo: string;
  userId?: string;
  clientMessageId?: string;
}) {
  const conversation = await prisma.conversation.findUnique({
    where: { id: params.conversationId },
    include: { contact: true },
  });

  if (!conversation) {
    throw new Error('Conversa não encontrada.');
  }

  // Evita envio duplicado por clientMessageId
  if (params.clientMessageId) {
    const duplicate = await prisma.message.findUnique({
      where: { whatsappMessageId: params.clientMessageId },
    });
    if (duplicate) {
      return { message: duplicate, whatsappDelivered: duplicate.status === 'SENT' };
    }
  }

  const now = new Date();
  const initialMsg = await prisma.message.create({
    data: {
      conversationId: conversation.id,
      whatsappMessageId: params.clientMessageId || null,
      conteudo: params.conteudo,
      tipo: 'TEXT',
      direcao: 'OUTBOUND',
      status: 'PENDING',
      timestamp: now,
    },
  });

  let finalStatus: 'SENT' | 'FAILED' = 'SENT';
  let whatsappMessageId: string | null = params.clientMessageId || null;
  let whatsappDelivered = false;
  let deliveryNote: string | null = null;

  const waStatus = whatsappService.getStatus();
  if (waStatus.state === 'CONNECTED') {
    try {
      const sent = await whatsappService.sendTextMessage(
        conversation.contact.telefone,
        params.conteudo,
        conversation.contact.whatsappJid
      );
      whatsappMessageId = sent.whatsappMessageId;
      finalStatus = 'SENT';
      whatsappDelivered = true;
    } catch (err) {
      logger.warn({ err }, 'Falha ao enviar mensagem pelo Baileys');
      finalStatus = 'FAILED';
      deliveryNote =
        err instanceof Error && err.message.includes('não possui conta ativa')
          ? err.message
          : 'Falha no envio via WhatsApp. Mensagem salva no histórico local.';
    }
  } else {
    // Modo local sem WhatsApp conectado: persiste como registrada localmente (SENT) para operação contínua
    finalStatus = 'SENT';
    whatsappDelivered = false;
    deliveryNote = 'WhatsApp desconectado: mensagem registrada no histórico local.';
  }

  const message = await prisma.message.update({
    where: { id: initialMsg.id },
    data: {
      status: finalStatus,
      whatsappMessageId: whatsappMessageId || `local-${initialMsg.id}`,
    },
  });

  const updatedConversation = await prisma.conversation.update({
    where: { id: conversation.id },
    data: {
      lastMessageAt: now,
      unreadCount: 0,
      status:
        conversation.status === 'ABERTO' ? 'EM_ATENDIMENTO' : conversation.status,
      assignedUserId: conversation.assignedUserId ?? params.userId ?? null,
    },
    include: {
      contact: true,
      assignedUser: { select: { id: true, nome: true, email: true, perfil: true } },
      messages: { orderBy: { timestamp: 'desc' }, take: 1 },
    },
  });

  const eventName = finalStatus === 'FAILED' ? 'message:failed' : 'message:sent';
  socketManager.emit(eventName, { conversationId: conversation.id, message });
  socketManager.emitToConversation(conversation.id, eventName, {
    conversationId: conversation.id,
    message,
  });
  socketManager.emit('conversation:updated', updatedConversation);

  return { message, whatsappDelivered, deliveryNote };
}
