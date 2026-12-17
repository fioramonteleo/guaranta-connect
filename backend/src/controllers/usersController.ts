import { Response, NextFunction } from 'express';
import bcrypt from 'bcryptjs';
import { prisma } from '../database/prisma';
import { createUserSchema, updateUserSchema } from '../validators/schemas';
import { AppError } from '../middlewares/errorHandler';
import { AuthenticatedRequest } from '../types';
import { recordAuditLog } from '../utils/audit';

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

export async function listUsers(
  _req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const users = await prisma.user.findMany({
      select: PUBLIC_USER_SELECT,
      orderBy: [{ ativo: 'desc' }, { createdAt: 'desc' }],
    });
    res.json({ users });
  } catch (err) {
    next(err);
  }
}

export async function createUser(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const data = createUserSchema.parse(req.body);
    const normalizedUsername = data.username.toLowerCase();

    const existing = await prisma.user.findUnique({
      where: { username: normalizedUsername },
    });
    if (existing) {
      throw new AppError('Já existe um usuário cadastrado com este nome de usuário.', 409);
    }

    const hash = await bcrypt.hash(data.senha, 10);

    const user = await prisma.user.create({
      data: {
        nome: data.nome,
        username: normalizedUsername,
        senha_hash: hash,
        perfil: data.perfil,
        ativo: true,
      },
      select: PUBLIC_USER_SELECT,
    });

    await recordAuditLog({
      userId: req.user?.id,
      acao: 'CREATE_USER',
      entidade: 'User',
      entidadeId: user.id,
      detalhes: `Usuário ${user.username} criado com perfil ${user.perfil}`,
      ip: req.ip,
    });

    res.status(201).json({ user });
  } catch (err) {
    next(err);
  }
}

export async function updateUser(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const id = String(req.params.id);
    const data = updateUserSchema.parse(req.body);

    const target = await prisma.user.findUnique({ where: { id } });
    if (!target) {
      throw new AppError('Usuário não encontrado.', 404);
    }

    const isSelf = req.user?.id === id;

    if (isSelf && data.perfil && data.perfil !== 'ADMIN' && target.perfil === 'ADMIN') {
      throw new AppError(
        'Você não pode remover seu próprio perfil de Administrador.',
        400
      );
    }

    if (isSelf && data.ativo === false) {
      throw new AppError('Você não pode desativar sua própria conta.', 400);
    }

    // Proteção do último administrador ativo
    if (
      target.perfil === 'ADMIN' &&
      target.ativo &&
      ((data.perfil && data.perfil !== 'ADMIN') || data.ativo === false)
    ) {
      const activeAdmins = await prisma.user.count({
        where: { perfil: 'ADMIN', ativo: true },
      });
      if (activeAdmins <= 1) {
        throw new AppError(
          'Não é possível desativar ou rebaixar o último administrador ativo do sistema.',
          400
        );
      }
    }

    let nextUsername = target.username;
    if (data.username && data.username.toLowerCase() !== target.username) {
      const normalized = data.username.toLowerCase();
      const duplicate = await prisma.user.findUnique({ where: { username: normalized } });
      if (duplicate) {
        throw new AppError('Este nome de usuário já está em uso.', 409);
      }
      nextUsername = normalized;
    }

    const passwordHash = data.senha ? await bcrypt.hash(data.senha, 10) : undefined;

    const updated = await prisma.user.update({
      where: { id },
      data: {
        ...(data.nome !== undefined ? { nome: data.nome } : {}),
        ...(data.username !== undefined ? { username: nextUsername } : {}),
        ...(data.perfil !== undefined ? { perfil: data.perfil } : {}),
        ...(data.ativo !== undefined ? { ativo: data.ativo } : {}),
        ...(passwordHash ? { senha_hash: passwordHash } : {}),
      },
      select: PUBLIC_USER_SELECT,
    });

    await recordAuditLog({
      userId: req.user?.id,
      acao: 'UPDATE_USER',
      entidade: 'User',
      entidadeId: updated.id,
      detalhes: `Perfil: ${updated.perfil}, Ativo: ${updated.ativo}`,
      ip: req.ip,
    });

    res.json({ user: updated });
  } catch (err) {
    next(err);
  }
}

export async function toggleUserActive(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const id = String(req.params.id);
    const target = await prisma.user.findUnique({ where: { id } });
    if (!target) {
      throw new AppError('Usuário não encontrado.', 404);
    }

    const nextActive = !target.ativo;

    if (req.user?.id === id && !nextActive) {
      throw new AppError('Você não pode desativar sua própria conta.', 400);
    }

    if (target.perfil === 'ADMIN' && target.ativo && !nextActive) {
      const activeAdmins = await prisma.user.count({
        where: { perfil: 'ADMIN', ativo: true },
      });
      if (activeAdmins <= 1) {
        throw new AppError(
          'Não é possível desativar o último administrador ativo do sistema.',
          400
        );
      }
    }

    const updated = await prisma.user.update({
      where: { id },
      data: { ativo: nextActive },
      select: PUBLIC_USER_SELECT,
    });

    await recordAuditLog({
      userId: req.user?.id,
      acao: nextActive ? 'REACTIVATE_USER' : 'DEACTIVATE_USER',
      entidade: 'User',
      entidadeId: updated.id,
      detalhes: `Usuário ${updated.username} ${nextActive ? 'reativado' : 'desativado'}`,
      ip: req.ip,
    });

    res.json({ user: updated });
  } catch (err) {
    next(err);
  }
}

export async function deleteUser(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const id = String(req.params.id);
    const target = await prisma.user.findUnique({ where: { id } });
    if (!target) {
      throw new AppError('Usuário não encontrado.', 404);
    }

    if (req.user?.id === id) {
      throw new AppError('Você não pode excluir sua própria conta.', 400);
    }

    if (target.perfil === 'ADMIN' && target.ativo) {
      const activeAdmins = await prisma.user.count({
        where: { perfil: 'ADMIN', ativo: true },
      });
      if (activeAdmins <= 1) {
        throw new AppError(
          'Não é possível excluir o último administrador ativo do sistema.',
          400
        );
      }
    }

    await prisma.user.delete({ where: { id } });

    await recordAuditLog({
      userId: req.user?.id,
      acao: 'DELETE_USER',
      entidade: 'User',
      entidadeId: id,
      detalhes: `Usuário ${target.username} excluído`,
      ip: req.ip,
    });

    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
}
