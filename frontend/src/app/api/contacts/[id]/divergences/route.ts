import { NextRequest } from 'next/server';
import { prisma } from '@/lib/server/prisma';
import { jsonNoStore, requireApiAuth } from '@/lib/server/auth';

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiAuth(req);
  if ('errorResponse' in auth) return auth.errorResponse;

  const { id } = await context.params;
  const divergences = await prisma.contactDivergence.findMany({
    where: { contactId: id, status: 'PENDENTE' },
    orderBy: { createdAt: 'desc' },
  });

  return jsonNoStore({ divergences });
}
