import { Response, NextFunction } from 'express';
import bcrypt from 'bcryptjs';
import { prisma } from '../database/prisma';
import { env } from '../config/env';
import { loginSchema } from '../validators/schemas';
import { signToken } from '../middlewares/auth';
import { AppError } from '../middlewares/errorHandler';
import { AuthenticatedRequest, UserRole } from '../types';
import { recordAuditLog } from '../utils/audit';

export async function login(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const parsed = loginSchema.parse(req.body);
    const identifier = (parsed.username || parsed.email || '').trim().toLowerCase();
    const rawPassword = parsed.senha || parsed.password || '';

    const user = await prisma.user.findFirst({
      where: {
        OR: [{ username: identifier }, { email: identifier }],
      },
    });

    if (!user || !user.ativo) {
      throw new AppError('Usuário ou senha inválidos.', 401);
    }

    const passwordMatch = await bcrypt.compare(rawPassword, user.senha_hash);
    if (!passwordMatch) {
      throw new AppError('Usuário ou senha inválidos.', 401);
    }

    const payload = {
      id: user.id,
      nome: user.nome,
      username: user.username || user.email || user.id,
      email: user.email,
      perfil: user.perfil as UserRole,
    };

    const token = signToken(payload);

    res.cookie(env.cookieName, token, {
      httpOnly: true,
      secure: env.isProd,
      sameSite: env.isProd ? 'none' : 'lax',
      maxAge: 12 * 60 * 60 * 1000,
      path: '/',
    });

    await recordAuditLog({
      userId: user.id,
      acao: 'LOGIN',
      entidade: 'User',
      entidadeId: user.id,
      detalhes: 'Acesso autenticado à central Guarantã Connect',
      ip: req.ip,
    });

    res.json({
      user: payload,
      token,
    });
  } catch (err) {
    next(err);
  }
}

export async function logout(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (req.user) {
      await recordAuditLog({
        userId: req.user.id,
        acao: 'LOGOUT',
        entidade: 'User',
        entidadeId: req.user.id,
        detalhes: 'Encerramento de sessão',
        ip: req.ip,
      });
    }

    res.clearCookie(env.cookieName, {
      httpOnly: true,
      secure: env.isProd,
      sameSite: env.isProd ? 'none' : 'lax',
      path: '/',
    });

    res.json({ ok: true, message: 'Sessão encerrada com sucesso.' });
  } catch (err) {
    next(err);
  }
}

export async function me(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) {
      throw new AppError('Não autenticado.', 401);
    }
    res.json({ user: req.user });
  } catch (err) {
    next(err);
  }
}
