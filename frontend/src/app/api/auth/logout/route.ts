import { COOKIE_NAME, jsonNoStore } from '@/lib/server/auth';

export async function POST() {
  const res = jsonNoStore({ ok: true, message: 'Sessão encerrada com sucesso.' });
  res.cookies.set(COOKIE_NAME, '', {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    maxAge: 0,
    path: '/',
  });
  return res;
}
