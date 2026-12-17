import { prisma } from '../database/prisma';
import { geminiService } from './geminiService';
import { socketManager } from '../sockets/socketManager';
import {
  formatCpf,
  isValidBrDate,
  isValidCpfStrict,
  onlyDigits,
} from '../utils/validation';
import { ContactCategory } from '../types';

const PT_MONTHS: Record<string, string> = {
  janeiro: '01',
  fevereiro: '02',
  marco: '03',
  março: '03',
  abril: '04',
  maio: '05',
  junho: '06',
  julho: '07',
  agosto: '08',
  setembro: '09',
  outubro: '10',
  novembro: '11',
  dezembro: '12',
};

export function normalizeAiCategory(raw: string): ContactCategory {
  const clean = raw
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');

  if (clean.includes('funcionario') || clean.includes('prefeitura') || clean.includes('servidor')) {
    return 'FUNCIONARIO_PREFEITURA';
  }
  if (clean === 'clt' || clean.includes('clt')) {
    return 'CLT';
  }
  if (clean.includes('cdhu') || clean.includes('habitac')) {
    return 'CDHU';
  }
  return 'OUTROS';
}

export function normalizeDateToBr(raw?: string | null): string | null {
  if (!raw || !raw.trim()) return null;
  const trimmed = raw.trim();

  // DDMMAAAA (8 dígitos sem separador, ex: 15041980)
  const bareEight = /^(\d{2})(\d{2})(\d{4})$/.exec(trimmed);
  if (bareEight) {
    const candidate = `${bareEight[1]}/${bareEight[2]}/${bareEight[3]}`;
    return isValidPastOrTodayBrDate(candidate) ? candidate : null;
  }

  // DD/MM/AAAA ou DD-MM-AAAA
  const slashOrDash = /^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/.exec(trimmed);
  if (slashOrDash) {
    const candidate = `${slashOrDash[1].padStart(2, '0')}/${slashOrDash[2].padStart(2, '0')}/${slashOrDash[3]}`;
    return isValidPastOrTodayBrDate(candidate) ? candidate : null;
  }

  // "15 de abril de 1980"
  const ptWritten = /^(\d{1,2})\s+de\s+([a-zA-ZçÇ]+)\s+de\s+(\d{4})$/i.exec(trimmed);
  if (ptWritten) {
    const monthNum = PT_MONTHS[ptWritten[2].toLowerCase()];
    if (!monthNum) return null;
    const candidate = `${ptWritten[1].padStart(2, '0')}/${monthNum}/${ptWritten[3]}`;
    return isValidPastOrTodayBrDate(candidate) ? candidate : null;
  }

  return null;
}

function isValidPastOrTodayBrDate(candidate: string): boolean {
  if (!isValidBrDate(candidate)) return false;
  const [d, m, y] = candidate.split('/').map(Number);
  const parsed = new Date(y, m - 1, d);
  const today = new Date();
  today.setHours(23, 59, 59, 999);
  return parsed <= today;
}

export function sanitizeExtractedCpf(
  rawCpf: string | null | undefined,
  contactPhone: string
): string | null {
  if (!rawCpf || !rawCpf.trim()) return null;
  const digits = onlyDigits(rawCpf);
  if (digits.length !== 11) return null;

  const phoneDigits = onlyDigits(contactPhone);
  if (phoneDigits && (phoneDigits === digits || phoneDigits.endsWith(digits))) {
    return null;
  }

  if (!isValidCpfStrict(digits)) {
    return null;
  }

  return formatCpf(digits);
}

export function sanitizeExtractedAccount(
  rawAccount: string | null | undefined,
  contactPhone: string,
  validCpf: string | null
): string | null {
  if (!rawAccount || !rawAccount.trim()) return null;
  // Preserva zeros à esquerda; remove espaços laterais
  const clean = rawAccount.trim();
  const digits = onlyDigits(clean);
  if (digits.length < 4 || clean.length > 30) return null;

  const phoneDigits = onlyDigits(contactPhone);
  if (phoneDigits && (digits === phoneDigits || phoneDigits.endsWith(digits))) {
    return null;
  }

  if (validCpf && digits === onlyDigits(validCpf)) {
    return null;
  }

  return clean;
}

export interface AnalysisOutcome {
  conversationId: string;
  contactName: string;
  updated: boolean;
  updatedFields: string[];
  divergencesDetected: string[];
  categoryChangedTo: ContactCategory | null;
}

export async function analyzeConversationById(
  conversationId: string
): Promise<AnalysisOutcome> {
  const conversation = await prisma.conversation.findUnique({
    where: { id: conversationId },
    include: {
      contact: true,
      messages: {
        orderBy: { timestamp: 'desc' },
        take: 25,
      },
    },
  });

  if (!conversation) {
    throw new Error(`Conversa ${conversationId} não encontrada.`);
  }

  // Captura o timestamp da última mensagem ANTES da chamada à IA
  // Se chegar nova mensagem durante a análise, ela continuará elegível no próximo ciclo.
  const snapshotLastMessageAt = conversation.lastMessageAt;
  const chronologicalMessages = [...conversation.messages].reverse();

  const aiResult = await geminiService.classifyAndExtractConversation({
    messages: chronologicalMessages.map((m) => ({
      direcao: m.direcao,
      conteudo: m.conteudo,
      timestamp: m.timestamp,
    })),
    phone: conversation.contact.telefone,
  });

  const normalizedCategory = normalizeAiCategory(aiResult.category);
  const validCpf = sanitizeExtractedCpf(aiResult.cpf, conversation.contact.telefone);
  const validDate = normalizeDateToBr(aiResult.data_nascimento);
  const validAccount = sanitizeExtractedAccount(
    aiResult.numero_conta,
    conversation.contact.telefone,
    validCpf
  );

  const contactUpdate: Record<string, unknown> = {};
  const updatedFields: string[] = [];
  const divergencesToCreate: Array<{
    campo: string;
    valorAtual: string;
    valorSugerido: string;
  }> = [];
  let categoryChangedTo: ContactCategory | null = null;

  // Regra 4.8: Respeitar classificação manual
  if (
    !conversation.contact.categoriaManual &&
    normalizedCategory !== conversation.contact.categoria
  ) {
    const catRecord = await prisma.category.findUnique({
      where: { slug: normalizedCategory },
    });
    contactUpdate.categoria = normalizedCategory;
    contactUpdate.categoryId = catRecord?.id ?? null;
    contactUpdate.categoriaOrigem = 'AUTO';
    categoryChangedTo = normalizedCategory;
    updatedFields.push('categoria');
  }

  // Regra 4.7: NUNCA sobrescrever dados existentes; registrar divergência se diferente
  if (validAccount) {
    const existing = conversation.contact.numeroConta?.trim() || '';
    if (!existing) {
      contactUpdate.numeroConta = validAccount;
      updatedFields.push('Conta');
    } else if (existing !== validAccount) {
      divergencesToCreate.push({
        campo: 'numero_conta',
        valorAtual: existing,
        valorSugerido: validAccount,
      });
    }
  }

  if (validCpf) {
    const existing = conversation.contact.cpf?.trim() || '';
    if (!existing) {
      contactUpdate.cpf = validCpf;
      updatedFields.push('CPF');
    } else if (onlyDigits(existing) !== onlyDigits(validCpf)) {
      divergencesToCreate.push({
        campo: 'cpf',
        valorAtual: existing,
        valorSugerido: validCpf,
      });
    }
  }

  if (validDate) {
    const existing = conversation.contact.dataNascimento?.trim() || '';
    if (!existing) {
      contactUpdate.dataNascimento = validDate;
      updatedFields.push('Data de Nascimento');
    } else if (existing !== validDate) {
      divergencesToCreate.push({
        campo: 'data_nascimento',
        valorAtual: existing,
        valorSugerido: validDate,
      });
    }
  }

  const hasContactUpdates = Object.keys(contactUpdate).length > 0;

  const updatedConversation = await prisma.$transaction(async (tx) => {
    if (hasContactUpdates) {
      await tx.contact.update({
        where: { id: conversation.contactId },
        data: contactUpdate,
      });
    }

    for (const div of divergencesToCreate) {
      const alreadyExists = await tx.contactDivergence.findFirst({
        where: {
          contactId: conversation.contactId,
          campo: div.campo,
          valorSugerido: div.valorSugerido,
          status: 'PENDENTE',
        },
      });
      if (!alreadyExists) {
        await tx.contactDivergence.create({
          data: {
            contactId: conversation.contactId,
            conversationId: conversation.id,
            campo: div.campo,
            valorAtual: div.valorAtual,
            valorSugerido: div.valorSugerido,
            status: 'PENDENTE',
          },
        });
      }
    }

    await tx.aiInteraction.create({
      data: {
        conversationId: conversation.id,
        tipo: 'AUTO_CLASSIFY_EXTRACT',
        resultado: JSON.stringify({
          category: normalizedCategory,
          updatedFields,
          divergences: divergencesToCreate.map((d) => d.campo),
        }),
      },
    });

    // Atualiza last_ai_checked_at somente após persistência bem-sucedida
    return tx.conversation.update({
      where: { id: conversation.id },
      data: { lastAiCheckedAt: snapshotLastMessageAt },
      include: {
        contact: true,
        assignedUser: { select: { id: true, nome: true, email: true, perfil: true } },
        messages: { orderBy: { timestamp: 'desc' }, take: 1 },
      },
    });
  });

  if (hasContactUpdates || divergencesToCreate.length > 0) {
    socketManager.emit('contact:updated', updatedConversation.contact);
    socketManager.emit('conversation:updated', updatedConversation);
  }

  return {
    conversationId: conversation.id,
    contactName: conversation.contact.nome,
    updated: hasContactUpdates,
    updatedFields,
    divergencesDetected: divergencesToCreate.map((d) => d.campo),
    categoryChangedTo,
  };
}
