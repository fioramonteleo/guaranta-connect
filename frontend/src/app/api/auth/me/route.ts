import { NextRequest } from 'next/server';
import { jsonNoStore, requireApiAuth } from '@/lib/server/auth';

export async function GET(req: NextRequest) {
  const auth = await requireApiAuth(req);
  if ('errorResponse' in auth) return auth.errorResponse;
  return jsonNoStore({ user: auth.user });
}
