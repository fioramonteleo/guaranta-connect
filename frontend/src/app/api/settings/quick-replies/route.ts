import { NextRequest } from 'next/server';
import { prisma } from '@/lib/server/prisma';
import { jsonNoStore, requireApiAuth } from '@/lib/server/auth';

export async function GET(req: NextRequest) {
  const auth = await requireApiAuth(req);
  if ('errorResponse' in auth) return auth.errorResponse;

  const quickReplies = await prisma.quickReply.findMany({
    where: { ativo: true },
    orderBy: { titulo: 'asc' },
  });
  return jsonNoStore({ quickReplies });
}

export async function POST(req: NextRequest) {
  const auth = await requireApiAuth(req, true);
  if ('errorResponse' in auth) return auth.errorResponse;

  try {
    const body = (await req.json()) as {
      titulo?: string;
      atalho?: string;
      categoria?: string | null;
      conteudo?: string;
    };
    const created = await prisma.quickReply.create({
      data: {
        titulo: (body.titulo || '').trim(),
        atalho: (body.atalho || '').trim().toLowerCase(),
        categoria: body.categoria || null,
        conteudo: (body.conteudo || '').trim(),
      },
    });
    return jsonNoStore({ quickReply: created }, 201);
  } catch {
    return jsonNoStore({ error: 'Não foi possível criar resposta rápida.' }, 400);
  }
}
