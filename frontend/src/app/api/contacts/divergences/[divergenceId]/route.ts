import { NextRequest } from 'next/server';
import { prisma } from '@/lib/server/prisma';
import { jsonNoStore, requireApiAuth } from '@/lib/server/auth';

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ divergenceId: string }> }
) {
  const auth = await requireApiAuth(req);
  if ('errorResponse' in auth) return auth.errorResponse;

  const { divergenceId } = await context.params;
  const body = (await req.json()) as { action?: string };
  const action = body.action === 'ACEITO' ? 'ACEITO' : 'DESCARTADO';

  const divergence = await prisma.contactDivergence.findUnique({
    where: { id: divergenceId },
  });
  if (!divergence) return jsonNoStore({ error: 'Divergência não encontrada.' }, 404);

  const contact = await prisma.$transaction(async (tx) => {
    await tx.contactDivergence.update({
      where: { id: divergenceId },
      data: { status: action, resolvedAt: new Date() },
    });

    if (action === 'ACEITO') {
      const data: Record<string, string> = {};
      if (divergence.campo === 'cpf') data.cpf = divergence.valorSugerido;
      if (divergence.campo === 'numero_conta') data.numeroConta = divergence.valorSugerido;
      if (divergence.campo === 'data_nascimento') data.dataNascimento = divergence.valorSugerido;
      return tx.contact.update({ where: { id: divergence.contactId }, data });
    }
    return tx.contact.findUniqueOrThrow({ where: { id: divergence.contactId } });
  });

  return jsonNoStore({ contact, action });
}
