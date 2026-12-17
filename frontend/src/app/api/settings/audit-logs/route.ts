import { NextRequest } from 'next/server';
import { prisma } from '@/lib/server/prisma';
import { jsonNoStore, requireApiAuth } from '@/lib/server/auth';

export async function GET(req: NextRequest) {
  const auth = await requireApiAuth(req, true);
  if ('errorResponse' in auth) return auth.errorResponse;

  const logs = await prisma.auditLog.findMany({
    orderBy: { createdAt: 'desc' },
    take: 50,
    include: {
      user: { select: { id: true, nome: true, email: true, perfil: true } },
    },
  });

  return jsonNoStore({
    logs,
    lgpdRetentionDays: Number(process.env.LGPD_RETENTION_DAYS || 365),
  });
}
