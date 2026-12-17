import { NextRequest } from 'next/server';
import { prisma } from '@/lib/server/prisma';
import { jsonNoStore, requireApiAuth } from '@/lib/server/auth';

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiAuth(req);
  if ('errorResponse' in auth) return auth.errorResponse;

  const { id } = await context.params;
  const body = (await req.json()) as { status?: string };
  if (!body.status) return jsonNoStore({ error: 'Status é obrigatório.' }, 400);

  const updated = await prisma.conversation.update({
    where: { id },
    data: { status: body.status },
    include: {
      contact: true,
      assignedUser: { select: { id: true, nome: true, email: true, perfil: true } },
      messages: { orderBy: { timestamp: 'desc' }, take: 1 },
    },
  });

  return jsonNoStore({ conversation: updated });
}
