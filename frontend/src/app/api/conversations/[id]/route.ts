import { NextRequest } from 'next/server';
import { prisma } from '@/lib/server/prisma';
import { jsonNoStore, requireApiAuth } from '@/lib/server/auth';

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiAuth(req);
  if ('errorResponse' in auth) return auth.errorResponse;

  const { id } = await context.params;
  const conversation = await prisma.conversation.findUnique({
    where: { id },
    include: {
      contact: true,
      assignedUser: { select: { id: true, nome: true, email: true, perfil: true } },
    },
  });

  if (!conversation) return jsonNoStore({ error: 'Conversa não encontrada.' }, 404);
  return jsonNoStore({ conversation });
}
