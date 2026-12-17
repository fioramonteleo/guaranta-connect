import { NextRequest, NextResponse } from 'next/server';
import jwt from 'jsonwebtoken';
import { prisma } from './prisma';
import { AuthUser, UserRole } from '@/types';

export const COOKIE_NAME =
  process.env.COOKIE_NAME || 'guaranta_connect_session';

export function getJwtSecret(): string {
  return (
    process.env.JWT_SECRET ||
    'guaranta-connect-dev-secret-key-2026-municipio-guaranta-sp'
  );
}

export function signAuthToken(payload: AuthUser): string {
  return jwt.sign(payload, getJwtSecret(), { expiresIn: '12h' });
}

export function jsonNoStore(data: unknown, status = 200): NextResponse {
  const res = NextResponse.json(data, { status });
  res.headers.set('Cache-Control', 'no-store, no-cache, must-revalidate, private');
  res.headers.set('Pragma', 'no-cache');
  return res;
}

export async function getAuthUser(req: NextRequest): Promise<AuthUser | null> {
  try {
    let token = req.cookies.get(COOKIE_NAME)?.value;
    if (!token) {
      const header = req.headers.get('authorization');
      if (header && header.startsWith('Bearer ')) {
        token = header.slice(7).trim();
      }
    }
    if (!token) return null;

    const decoded = jwt.verify(token, getJwtSecret()) as AuthUser;
    const dbUser = await prisma.user.findUnique({
      where: { id: decoded.id },
      select: {
        id: true,
        nome: true,
        username: true,
        email: true,
        perfil: true,
        ativo: true,
      },
    });

    if (!dbUser || !dbUser.ativo) return null;

    return {
      id: dbUser.id,
      nome: dbUser.nome,
      username: dbUser.username || dbUser.email || dbUser.id,
      email: dbUser.email,
      perfil: dbUser.perfil as UserRole,
    };
  } catch {
    return null;
  }
}

export async function requireApiAuth(
  req: NextRequest,
  adminOnly = false
): Promise<{ user: AuthUser } | { errorResponse: NextResponse }> {
  const user = await getAuthUser(req);
  if (!user) {
    return {
      errorResponse: jsonNoStore(
        { error: 'Autenticação necessária para acessar este recurso.' },
        401
      ),
    };
  }
  if (adminOnly && user.perfil !== 'ADMIN') {
    return {
      errorResponse: jsonNoStore(
        { error: 'Permissão insuficiente para executar esta operação.' },
        403
      ),
    };
  }
  return { user };
}
