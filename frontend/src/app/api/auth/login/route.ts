import { NextRequest } from 'next/server';
import bcrypt from 'bcryptjs';
import { prisma } from '@/lib/server/prisma';
import { COOKIE_NAME, jsonNoStore, signAuthToken } from '@/lib/server/auth';
import { UserRole } from '@/types';

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      username?: string;
      email?: string;
      senha?: string;
      password?: string;
    };
    const identifier = (body.username || body.email || '').trim().toLowerCase();
    const rawPassword = body.senha || body.password || '';

    if (!identifier || !rawPassword) {
      return jsonNoStore({ error: 'Informe usuário e senha.' }, 400);
    }

    const user = await prisma.user.findFirst({
      where: {
        OR: [{ username: identifier }, { email: identifier }],
      },
    });

    if (!user || !user.ativo) {
      return jsonNoStore({ error: 'Usuário ou senha inválidos.' }, 401);
    }

    const match = await bcrypt.compare(rawPassword, user.senha_hash);
    if (!match) {
      return jsonNoStore({ error: 'Usuário ou senha inválidos.' }, 401);
    }

    const payload = {
      id: user.id,
      nome: user.nome,
      username: user.username || user.email || user.id,
      email: user.email,
      perfil: user.perfil as UserRole,
    };

    const token = signAuthToken(payload);

    await prisma.auditLog
      .create({
        data: {
          userId: user.id,
          acao: 'LOGIN',
          entidade: 'User',
          entidadeId: user.id,
          detalhes: 'Acesso autenticado via Vercel',
        },
      })
      .catch(() => {});

    const res = jsonNoStore({ user: payload, token });
    res.cookies.set(COOKIE_NAME, token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      maxAge: 12 * 60 * 60,
      path: '/',
    });

    return res;
  } catch {
    return jsonNoStore({ error: 'Erro interno ao autenticar.' }, 500);
  }
}
