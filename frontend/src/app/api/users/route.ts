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

export async function GET(req: NextRequest) {
  const auth = await requireApiAuth(req, true);
  if ('errorResponse' in auth) return auth.errorResponse;

  const users = await prisma.user.findMany({
    select: PUBLIC_USER_SELECT,
    orderBy: [{ ativo: 'desc' }, { createdAt: 'desc' }],
  });
  return jsonNoStore({ users });
}

export async function POST(req: NextRequest) {
  const auth = await requireApiAuth(req, true);
  if ('errorResponse' in auth) return auth.errorResponse;

  try {
    const body = (await req.json()) as {
      nome?: string;
      username?: string;
      senha?: string;
      perfil?: string;
    };
    const nome = (body.nome || '').trim();
    const username = (body.username || '').trim().toLowerCase();
    const senha = body.senha || '';
    const perfil = body.perfil === 'ADMIN' ? 'ADMIN' : 'ATENDENTE';

    if (nome.length < 2 || username.length < 3 || senha.length < 6) {
      return jsonNoStore({ error: 'Preencha nome, usuário (mín. 3) e senha (mín. 6).' }, 400);
    }

    const existing = await prisma.user.findUnique({ where: { username } });
    if (existing) {
      return jsonNoStore({ error: 'Já existe um usuário com este nome de usuário.' }, 409);
    }

    const senha_hash = await bcrypt.hash(senha, 10);
    const user = await prisma.user.create({
      data: { nome, username, senha_hash, perfil, ativo: true },
      select: PUBLIC_USER_SELECT,
    });

    await prisma.auditLog
      .create({
        data: {
          userId: auth.user.id,
          acao: 'CREATE_USER',
          entidade: 'User',
          entidadeId: user.id,
          detalhes: `Usuário ${user.username} criado (${user.perfil})`,
        },
      })
      .catch(() => {});

    return jsonNoStore({ user }, 201);
  } catch {
    return jsonNoStore({ error: 'Erro ao criar usuário.' }, 500);
  }
}
