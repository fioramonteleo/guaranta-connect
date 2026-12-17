import { NextRequest } from 'next/server';
import { prisma } from '@/lib/server/prisma';
import { jsonNoStore, requireApiAuth } from '@/lib/server/auth';

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiAuth(req);
  if ('errorResponse' in auth) return auth.errorResponse;

  const { id } = await context.params;
  const body = (await req.json()) as { categoria?: string; categorias?: string[] };

  const existing = await prisma.contact.findUnique({ where: { id } });
  if (!existing) return jsonNoStore({ error: 'Contato não encontrado.' }, 404);

  const uniqueCategories = Array.from(
    new Set(
      body.categorias && body.categorias.length > 0
        ? body.categorias
        : body.categoria
        ? [body.categoria]
        : [existing.categoria]
    )
  );
  const primary = uniqueCategories[0];
  const catRecord = await prisma.category.findUnique({ where: { slug: primary } });

  const updated = await prisma.contact.update({
    where: { id },
    data: {
      categoria: primary,
      categorias: JSON.stringify(uniqueCategories),
      categoryId: catRecord?.id ?? null,
      categoriaManual: true,
      categoriaOrigem: 'MANUAL',
    },
  });

  return jsonNoStore({ contact: updated });
}
