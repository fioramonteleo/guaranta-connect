import { Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../config/env';
import { prisma } from '../database/prisma';
import { AuthenticatedRequest, AuthUserPayload, UserRole } from '../types';

export function signToken(payload: AuthUserPayload): string {
  return jwt.sign(payload, env.jwtSecret, {
    expiresIn: env.jwtExpiresIn as jwt.SignOptions['expiresIn'],
  });
}

export function verifyToken(token: string): AuthUserPayload {
  return jwt.verify(token, env.jwtSecret) as AuthUserPayload;
}

export function extractTokenFromRequest(req: AuthenticatedRequest): string | null {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const bearer = authHeader.slice(7).trim();
    if (bearer) return bearer;
  }
  if (req.cookies && req.cookies[env.cookieName]) {
    return req.cookies[env.cookieName];
  }
  return null;
}

export async function requireAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const token = extractTokenFromRequest(req);
    if (!token) {
      res.status(401).json({ error: 'Autenticação necessária para acessar este recurso.' });
      return;
    }

    const decoded = verifyToken(token);
    const user = await prisma.user.findUnique({
      where: { id: decoded.id },
      select: { id: true, nome: true, username: true, email: true, perfil: true, ativo: true },
    });

    if (!user || !user.ativo) {
      res.status(401).json({ error: 'Sessão inválida ou usuário desativado.' });
      return;
    }

    req.user = {
      id: user.id,
      nome: user.nome,
      username: user.username || user.email || user.id,
      email: user.email,
      perfil: user.perfil as UserRole,
    };

    next();
  } catch {
    res.status(401).json({ error: 'Token de sessão expirado ou inválido.' });
  }
}

export function requireRole(...roles: UserRole[]) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({ error: 'Usuário não autenticado.' });
      return;
    }
    if (!roles.includes(req.user.perfil)) {
      res.status(403).json({ error: 'Permissão insuficiente para executar esta operação.' });
      return;
    }
    next();
  };
}
