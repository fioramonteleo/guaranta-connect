import { NextRequest } from 'next/server';
import { prisma } from '@/lib/server/prisma';
import { jsonNoStore, requireApiAuth } from '@/lib/server/auth';

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiAuth(req, true);
  if ('errorResponse' in auth) return auth.errorResponse;

  const { id } = await context.params;
  const target = await prisma.user.findUnique({ where: { id } });
  if (!target) return jsonNoStore({ error: 'Usuário não encontrado.' }, 404);

  const nextActive = !target.ativo;
  if (auth.user.id === id && !nextActive) {
    return jsonNoStore({ error: 'Você não pode desativar sua própria conta.' }, 400);
  }

  if (target.perfil === 'ADMIN' && target.ativo && !nextActive) {
    const activeAdmins = await prisma.user.count({ where: { perfil: 'ADMIN', ativo: true } });
    if (activeAdmins <= 1) {
      return jsonNoStore(
        { error: 'Não é possível desativar o último administrador ativo.' },
        400
      );
    }
  }

  const user = await prisma.user.update({
    where: { id },
    data: { ativo: nextActive },
    select: {
      id: true,
      nome: true,
      username: true,
      email: true,
      perfil: true,
      ativo: true,
      createdAt: true,
      updatedAt: true,
    },
  });

  return jsonNoStore({ user });
}
