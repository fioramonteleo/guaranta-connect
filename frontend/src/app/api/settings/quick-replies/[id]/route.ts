import { NextRequest } from 'next/server';
import { prisma } from '@/lib/server/prisma';
import { jsonNoStore, requireApiAuth } from '@/lib/server/auth';

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiAuth(req, true);
  if ('errorResponse' in auth) return auth.errorResponse;

  const { id } = await context.params;
  await prisma.quickReply.delete({ where: { id } });
  return jsonNoStore({ ok: true });
}
