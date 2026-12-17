import { Response, NextFunction } from 'express';
import { prisma } from '../database/prisma';
import {
  createContactSchema,
  updateCategorySchema,
  updateContactSchema,
} from '../validators/schemas';
import { AppError } from '../middlewares/errorHandler';
import { AuthenticatedRequest } from '../types';
import { formatCpf, sanitizePhone, sanitizeText } from '../utils/validation';
import { socketManager } from '../sockets/socketManager';
import { recordAuditLog } from '../utils/audit';

export async function listContacts(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
    const categoria = typeof req.query.categoria === 'string' ? req.query.categoria.trim() : '';
    const includeArchived = req.query.includeArchived === 'true';

    const where: Record<string, unknown> = {};
    if (!includeArchived) {
      where.arquivado = false;
    }
    if (categoria && categoria !== 'TODOS') {
      where.categoria = categoria;
    }
    if (search) {
      const digits = search.replace(/\D/g, '');
      where.OR = [
        { nome: { contains: search } },
        { telefone: { contains: digits || search } },
        { cpf: { contains: search } },
        ...(digits ? [{ cpf: { contains: digits } }] : []),
        { numeroConta: { contains: search } },
        { matricula: { contains: search } },
      ];
    }

    const contacts = await prisma.contact.findMany({
      where,
      orderBy: { updatedAt: 'desc' },
    });

    res.json({ contacts });
  } catch (err) {
    next(err);
  }
}

export async function getContactById(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const contact = await prisma.contact.findUnique({
      where: { id: String(req.params.id) },
    });
    if (!contact) {
      throw new AppError('Contato não encontrado.', 404);
    }
    res.json({ contact });
  } catch (err) {
    next(err);
  }
}

export async function createContact(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const data = createContactSchema.parse(req.body);
    const cleanPhone = sanitizePhone(data.telefone);

    const existing = await prisma.contact.findUnique({
      where: { telefone: cleanPhone },
    });
    if (existing) {
      throw new AppError('Já existe um contato cadastrado com este telefone.', 409);
    }

    const uniqueCategories = Array.from(
      new Set(
        data.categorias && data.categorias.length > 0
          ? data.categorias
          : [data.categoria]
      )
    );
    const primaryCategory = uniqueCategories[0];

    const categoryRecord = await prisma.category.findUnique({
      where: { slug: primaryCategory },
    });

    const contact = await prisma.contact.create({
      data: {
        nome: sanitizeText(data.nome),
        telefone: cleanPhone,
        categoria: primaryCategory,
        categorias: JSON.stringify(uniqueCategories),
        categoryId: categoryRecord?.id ?? null,
        cpf: data.cpf ? formatCpf(data.cpf) : null,
        numeroConta: data.numeroConta ? sanitizeText(data.numeroConta) : null,
        dataNascimento: data.dataNascimento ? data.dataNascimento.trim() : null,
        matricula: data.matricula ? sanitizeText(data.matricula) : null,
        setor: data.setor ? sanitizeText(data.setor) : null,
        observacoes: data.observacoes ? sanitizeText(data.observacoes) : null,
      },
    });

    const conversation = await prisma.conversation.create({
      data: {
        contactId: contact.id,
        status: 'ABERTO',
        unreadCount: 0,
        lastMessageAt: new Date(),
        assignedUserId: req.user?.id ?? null,
      },
      include: {
        contact: true,
        assignedUser: { select: { id: true, nome: true, email: true, perfil: true } },
        messages: { orderBy: { timestamp: 'desc' }, take: 1 },
      },
    });

    await recordAuditLog({
      userId: req.user?.id,
      acao: 'CREATE_CONTACT',
      entidade: 'Contact',
      entidadeId: contact.id,
      detalhes: `Categoria: ${contact.categoria}`,
      ip: req.ip,
    });

    socketManager.emit('contact:updated', contact);
    socketManager.emit('conversation:updated', conversation);

    res.status(201).json({ contact, conversation });
  } catch (err) {
    next(err);
  }
}

export async function updateContact(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const id = String(req.params.id);
    const data = updateContactSchema.parse(req.body);

    const existing = await prisma.contact.findUnique({ where: { id } });
    if (!existing) {
      throw new AppError('Contato não encontrado.', 404);
    }

    const nextCategoriesList =
      data.categorias && data.categorias.length > 0
        ? Array.from(new Set(data.categorias))
        : data.categoria
        ? [data.categoria]
        : null;
    const nextPrimaryCategory = nextCategoriesList ? nextCategoriesList[0] : undefined;

    let categoryId = existing.categoryId;
    if (nextPrimaryCategory && nextPrimaryCategory !== existing.categoria) {
      const cat = await prisma.category.findUnique({ where: { slug: nextPrimaryCategory } });
      categoryId = cat?.id ?? null;
    }

    const updated = await prisma.contact.update({
      where: { id },
      data: {
        ...(data.nome !== undefined ? { nome: sanitizeText(data.nome) } : {}),
        ...(data.telefone !== undefined ? { telefone: sanitizePhone(data.telefone) } : {}),
        ...(nextPrimaryCategory !== undefined && nextCategoriesList
          ? {
              categoria: nextPrimaryCategory,
              categorias: JSON.stringify(nextCategoriesList),
              categoryId,
              categoriaManual: true,
              categoriaOrigem: 'MANUAL',
            }
          : {}),
        ...(data.cpf !== undefined
          ? { cpf: data.cpf && data.cpf.trim() ? formatCpf(data.cpf) : null }
          : {}),
        ...(data.numeroConta !== undefined
          ? { numeroConta: data.numeroConta && data.numeroConta.trim() ? sanitizeText(data.numeroConta) : null }
          : {}),
        ...(data.dataNascimento !== undefined
          ? {
              dataNascimento:
                data.dataNascimento && data.dataNascimento.trim()
                  ? data.dataNascimento.trim()
                  : null,
            }
          : {}),
        ...(data.matricula !== undefined
          ? { matricula: data.matricula && data.matricula.trim() ? sanitizeText(data.matricula) : null }
          : {}),
        ...(data.setor !== undefined
          ? { setor: data.setor && data.setor.trim() ? sanitizeText(data.setor) : null }
          : {}),
        ...(data.observacoes !== undefined
          ? {
              observacoes:
                data.observacoes && data.observacoes.trim()
                  ? sanitizeText(data.observacoes)
                  : null,
            }
          : {}),
      },
    });

    const conversation = await prisma.conversation.findUnique({
      where: { contactId: updated.id },
      include: {
        contact: true,
        assignedUser: { select: { id: true, nome: true, email: true, perfil: true } },
        messages: { orderBy: { timestamp: 'desc' }, take: 1 },
      },
    });

    await recordAuditLog({
      userId: req.user?.id,
      acao: 'UPDATE_CONTACT',
      entidade: 'Contact',
      entidadeId: updated.id,
      detalhes: `Categoria: ${updated.categoria}`,
      ip: req.ip,
    });

    socketManager.emit('contact:updated', updated);
    if (conversation) {
      socketManager.emit('conversation:updated', conversation);
    }

    res.json({ contact: updated, conversation });
  } catch (err) {
    next(err);
  }
}

export async function updateContactCategory(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const id = String(req.params.id);
    const parsed = updateCategorySchema.parse(req.body);

    const existing = await prisma.contact.findUnique({ where: { id } });
    if (!existing) {
      throw new AppError('Contato não encontrado.', 404);
    }

    const uniqueCategories = Array.from(
      new Set(
        parsed.categorias && parsed.categorias.length > 0
          ? parsed.categorias
          : parsed.categoria
          ? [parsed.categoria]
          : [existing.categoria]
      )
    );
    const primaryCategory = uniqueCategories[0];

    const cat = await prisma.category.findUnique({ where: { slug: primaryCategory } });

    const updated = await prisma.contact.update({
      where: { id },
      data: {
        categoria: primaryCategory,
        categorias: JSON.stringify(uniqueCategories),
        categoryId: cat?.id ?? null,
        categoriaManual: true,
        categoriaOrigem: 'MANUAL',
      },
    });

    const conversation = await prisma.conversation.findUnique({
      where: { contactId: updated.id },
      include: {
        contact: true,
        assignedUser: { select: { id: true, nome: true, email: true, perfil: true } },
        messages: { orderBy: { timestamp: 'desc' }, take: 1 },
      },
    });

    await recordAuditLog({
      userId: req.user?.id,
      acao: 'CHANGE_CATEGORY',
      entidade: 'Contact',
      entidadeId: updated.id,
      detalhes: `Alterado de ${existing.categoria} para ${uniqueCategories.join(', ')}`,
      ip: req.ip,
    });

    socketManager.emit('contact:updated', updated);
    if (conversation) {
      socketManager.emit('conversation:updated', conversation);
    }

    res.json({ contact: updated, conversation });
  } catch (err) {
    next(err);
  }
}

export async function archiveContact(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const id = String(req.params.id);
    const existing = await prisma.contact.findUnique({ where: { id } });
    if (!existing) {
      throw new AppError('Contato não encontrado.', 404);
    }

    const updated = await prisma.contact.update({
      where: { id },
      data: { arquivado: true },
    });

    await prisma.conversation.updateMany({
      where: { contactId: id },
      data: { status: 'ARQUIVADO' },
    });

    await recordAuditLog({
      userId: req.user?.id,
      acao: 'ARCHIVE_CONTACT',
      entidade: 'Contact',
      entidadeId: id,
      detalhes: 'Contato e conversa arquivados',
      ip: req.ip,
    });

    socketManager.emit('contact:updated', updated);
    res.json({ contact: updated, message: 'Contato arquivado com sucesso.' });
  } catch (err) {
    next(err);
  }
}

export async function listContactDivergences(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const contactId = String(req.params.id);
    const divergences = await prisma.contactDivergence.findMany({
      where: { contactId, status: 'PENDENTE' },
      orderBy: { createdAt: 'desc' },
    });
    res.json({ divergences });
  } catch (err) {
    next(err);
  }
}

export async function resolveContactDivergence(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const divergenceId = String(req.params.divergenceId);
    const action = req.body?.action === 'ACEITO' ? 'ACEITO' : 'DESCARTADO';

    const divergence = await prisma.contactDivergence.findUnique({
      where: { id: divergenceId },
    });
    if (!divergence) {
      throw new AppError('Divergência não encontrada.', 404);
    }

    const updatedContact = await prisma.$transaction(async (tx) => {
      await tx.contactDivergence.update({
        where: { id: divergenceId },
        data: { status: action, resolvedAt: new Date() },
      });

      if (action === 'ACEITO') {
        const updateData: Record<string, string> = {};
        if (divergence.campo === 'cpf') updateData.cpf = divergence.valorSugerido;
        if (divergence.campo === 'numero_conta')
          updateData.numeroConta = divergence.valorSugerido;
        if (divergence.campo === 'data_nascimento')
          updateData.dataNascimento = divergence.valorSugerido;

        return tx.contact.update({
          where: { id: divergence.contactId },
          data: updateData,
        });
      }

      return tx.contact.findUniqueOrThrow({ where: { id: divergence.contactId } });
    });

    socketManager.emit('contact:updated', updatedContact);
    res.json({ contact: updatedContact, action });
  } catch (err) {
    next(err);
  }
}
