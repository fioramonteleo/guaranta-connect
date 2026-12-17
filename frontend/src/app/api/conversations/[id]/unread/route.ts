import { NextRequest } from 'next/server';
import { prisma } from '@/lib/server/prisma';
import { jsonNoStore, requireApiAuth } from '@/lib/server/auth';

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiAuth(req);
  if ('errorResponse' in auth) return auth.errorResponse;

  const { id } = await context.params;
  const existing = await prisma.conversation.findUnique({ where: { id } });
  if (!existing) return jsonNoStore({ error: 'Conversa não encontrada.' }, 404);

  const updated = await prisma.conversation.update({
    where: { id },
    data: { unreadCount: existing.unreadCount > 0 ? existing.unreadCount : 1 },
    include: {
      contact: true,
      assignedUser: { select: { id: true, nome: true, email: true, perfil: true } },
      messages: { orderBy: { timestamp: 'desc' }, take: 1 },
    },
  });

  return jsonNoStore({ conversation: updated });
}
