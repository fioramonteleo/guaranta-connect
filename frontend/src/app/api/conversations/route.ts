import { NextRequest } from 'next/server';
import { prisma } from '@/lib/server/prisma';
import { jsonNoStore, requireApiAuth } from '@/lib/server/auth';

function normalizeCategoryFilter(raw: string): string | null {
  const upper = raw.trim().toUpperCase();
  if (!upper || upper === 'ALL' || upper === 'TODOS') return null;
  if (upper === 'FUNCIONARIO' || upper === 'FUNCIONÁRIO' || upper === 'FUNCIONARIO_PREFEITURA') {
    return 'FUNCIONARIO_PREFEITURA';
  }
  return upper;
}

export async function GET(req: NextRequest) {
  const auth = await requireApiAuth(req);
  if ('errorResponse' in auth) return auth.errorResponse;

  const sp = req.nextUrl.searchParams;
  const search = (sp.get('search') || '').trim();
  const rawCat = sp.get('category') || sp.get('categoria') || '';
  const categoria = normalizeCategoryFilter(rawCat);
  const status = (sp.get('status') || '').trim();
  const includeArchived = sp.get('includeArchived') === 'true';

  const contactConditions: Array<Record<string, unknown>> = [];
  if (categoria) {
    contactConditions.push({
      OR: [{ categoria }, { categorias: { contains: `"${categoria}"` } }],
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

  const where: Record<string, unknown> = {
    contact: contactConditions.length > 0 ? { AND: contactConditions } : {},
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
        select: {
          id: true,
          conversationId: true,
          whatsappMessageId: true,
          conteudo: true,
          tipo: true,
          direcao: true,
          status: true,
          timestamp: true,
          createdAt: true,
        },
      },
    },
    orderBy: { lastMessageAt: 'desc' },
  });

  return jsonNoStore({ conversations });
}
