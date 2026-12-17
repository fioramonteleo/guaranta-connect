import { NextRequest } from 'next/server';
import { jsonNoStore, requireApiAuth } from '@/lib/server/auth';

export async function GET(req: NextRequest) {
  const auth = await requireApiAuth(req, true);
  if ('errorResponse' in auth) return auth.errorResponse;

  return jsonNoStore({
    configured: Boolean((process.env.GEMINI_API_KEY || '').trim()),
    model: process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite',
  });
}
