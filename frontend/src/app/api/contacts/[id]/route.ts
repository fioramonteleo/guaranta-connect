import { NextRequest } from 'next/server';
import { prisma } from '@/lib/server/prisma';
import { jsonNoStore, requireApiAuth } from '@/lib/server/auth';

export async function PUT(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiAuth(req);
  if ('errorResponse' in auth) return auth.errorResponse;

  const { id } = await context.params;
  const body = (await req.json()) as Record<string, string | null | undefined>;

  const existing = await prisma.contact.findUnique({ where: { id } });
  if (!existing) return jsonNoStore({ error: 'Contato não encontrado.' }, 404);

  const updated = await prisma.contact.update({
    where: { id },
    data: {
      ...(body.nome !== undefined && body.nome ? { nome: body.nome.trim() } : {}),
      ...(body.telefone !== undefined && body.telefone
        ? { telefone: body.telefone.replace(/\D/g, '') }
        : {}),
      ...(body.cpf !== undefined
        ? { cpf: body.cpf && body.cpf.trim() ? body.cpf.trim() : null }
        : {}),
      ...(body.numeroConta !== undefined
        ? {
            numeroConta:
              body.numeroConta && body.numeroConta.trim()
                ? body.numeroConta.trim()
                : null,
          }
        : {}),
      ...(body.dataNascimento !== undefined
        ? {
            dataNascimento:
              body.dataNascimento && body.dataNascimento.trim()
                ? body.dataNascimento.trim()
                : null,
          }
        : {}),
      ...(body.matricula !== undefined
        ? {
            matricula:
              body.matricula && body.matricula.trim() ? body.matricula.trim() : null,
          }
        : {}),
      ...(body.setor !== undefined
        ? { setor: body.setor && body.setor.trim() ? body.setor.trim() : null }
        : {}),
      ...(body.observacoes !== undefined
        ? {
            observacoes:
              body.observacoes && body.observacoes.trim()
                ? body.observacoes.trim()
                : null,
          }
        : {}),
    },
  });

  return jsonNoStore({ contact: updated });
}
