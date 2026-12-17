import { NextRequest } from 'next/server';
import { prisma } from '@/lib/server/prisma';
import { jsonNoStore, requireApiAuth } from '@/lib/server/auth';

export async function POST(req: NextRequest) {
  const auth = await requireApiAuth(req);
  if ('errorResponse' in auth) return auth.errorResponse;

  try {
    const body = (await req.json()) as {
      nome?: string;
      telefone?: string;
      categoria?: string;
      categorias?: string[];
    };

    const nome = (body.nome || '').trim();
    const telefone = (body.telefone || '').replace(/\D/g, '');
    if (nome.length < 2 || telefone.length < 8) {
      return jsonNoStore({ error: 'Informe nome e telefone válidos.' }, 400);
    }

    const existing = await prisma.contact.findUnique({ where: { telefone } });
    if (existing) {
      return jsonNoStore({ error: 'Já existe um contato com este telefone.' }, 409);
    }

    const uniqueCategories = Array.from(
      new Set(
        body.categorias && body.categorias.length > 0
          ? body.categorias
          : [body.categoria || 'OUTROS']
      )
    );
    const primary = uniqueCategories[0];
    const catRecord = await prisma.category.findUnique({ where: { slug: primary } });

    const contact = await prisma.contact.create({
      data: {
        nome,
        telefone,
        categoria: primary,
        categorias: JSON.stringify(uniqueCategories),
        categoryId: catRecord?.id ?? null,
      },
    });

    const conversation = await prisma.conversation.create({
      data: {
        contactId: contact.id,
        status: 'ABERTO',
        unreadCount: 0,
        lastMessageAt: new Date(),
        assignedUserId: auth.user.id,
      },
      include: {
        contact: true,
        assignedUser: { select: { id: true, nome: true, email: true, perfil: true } },
        messages: { orderBy: { timestamp: 'desc' }, take: 1 },
      },
    });

    return jsonNoStore({ contact, conversation }, 201);
  } catch {
    return jsonNoStore({ error: 'Erro ao cadastrar contato.' }, 500);
  }
}
