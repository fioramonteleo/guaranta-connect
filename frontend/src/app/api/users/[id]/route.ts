import { NextRequest } from 'next/server';
import bcrypt from 'bcryptjs';
import { prisma } from '@/lib/server/prisma';
import { jsonNoStore, requireApiAuth } from '@/lib/server/auth';

const PUBLIC_USER_SELECT = {
  id: true,
  nome: true,
  username: true,
  email: true,
  perfil: true,
  ativo: true,
  createdAt: true,
  updatedAt: true,
};

export async function PUT(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiAuth(req, true);
  if ('errorResponse' in auth) return auth.errorResponse;

  const { id } = await context.params;
  const body = (await req.json()) as {
    nome?: string;
    username?: string;
    senha?: string;
    perfil?: 'ADMIN' | 'ATENDENTE';
    ativo?: boolean;
  };

  const target = await prisma.user.findUnique({ where: { id } });
  if (!target) return jsonNoStore({ error: 'Usuário não encontrado.' }, 404);

  const isSelf = auth.user.id === id;
  if (isSelf && body.perfil && body.perfil !== 'ADMIN' && target.perfil === 'ADMIN') {
    return jsonNoStore({ error: 'Você não pode remover seu próprio perfil ADMIN.' }, 400);
  }
  if (isSelf && body.ativo === false) {
    return jsonNoStore({ error: 'Você não pode desativar sua própria conta.' }, 400);
  }

  if (
    target.perfil === 'ADMIN' &&
    target.ativo &&
    ((body.perfil && body.perfil !== 'ADMIN') || body.ativo === false)
  ) {
    const activeAdmins = await prisma.user.count({ where: { perfil: 'ADMIN', ativo: true } });
    if (activeAdmins <= 1) {
      return jsonNoStore(
        { error: 'Não é possível desativar ou rebaixar o último administrador ativo.' },
        400
      );
    }
  }

  let nextUsername = target.username;
  if (body.username && body.username.trim().toLowerCase() !== target.username) {
    const normalized = body.username.trim().toLowerCase();
    const dup = await prisma.user.findUnique({ where: { username: normalized } });
    if (dup) return jsonNoStore({ error: 'Este nome de usuário já está em uso.' }, 409);
    nextUsername = normalized;
  }

  const passwordHash =
    body.senha && body.senha.trim().length >= 6
      ? await bcrypt.hash(body.senha, 10)
      : undefined;

  const updated = await prisma.user.update({
    where: { id },
    data: {
      ...(body.nome ? { nome: body.nome.trim() } : {}),
      ...(body.username ? { username: nextUsername } : {}),
      ...(body.perfil ? { perfil: body.perfil } : {}),
      ...(body.ativo !== undefined ? { ativo: body.ativo } : {}),
      ...(passwordHash ? { senha_hash: passwordHash } : {}),
    },
    select: PUBLIC_USER_SELECT,
  });

  return jsonNoStore({ user: updated });
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiAuth(req, true);
  if ('errorResponse' in auth) return auth.errorResponse;

  const { id } = await context.params;
  if (auth.user.id === id) {
    return jsonNoStore({ error: 'Você não pode excluir sua própria conta.' }, 400);
  }

  const target = await prisma.user.findUnique({ where: { id } });
  if (!target) return jsonNoStore({ error: 'Usuário não encontrado.' }, 404);

  if (target.perfil === 'ADMIN' && target.ativo) {
    const activeAdmins = await prisma.user.count({ where: { perfil: 'ADMIN', ativo: true } });
    if (activeAdmins <= 1) {
      return jsonNoStore(
        { error: 'Não é possível excluir o último administrador ativo.' },
        400
      );
    }
  }

  await prisma.user.delete({ where: { id } });
  return jsonNoStore({ ok: true });
}
