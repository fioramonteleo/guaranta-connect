import { NextRequest } from 'next/server';
import { GoogleGenAI } from '@google/genai';
import { jsonNoStore, requireApiAuth } from '@/lib/server/auth';

export async function POST(req: NextRequest) {
  const auth = await requireApiAuth(req, true);
  if ('errorResponse' in auth) return auth.errorResponse;

  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  const model = process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite';

  if (!apiKey) {
    return jsonNoStore({
      ok: false,
      model,
      message: 'GEMINI_API_KEY não configurada nas variáveis de ambiente.',
    });
  }

  const start = Date.now();
  try {
    const ai = new GoogleGenAI({ apiKey });
    const response = await ai.models.generateContent({
      model,
      contents: 'Responda apenas com a palavra: OK',
    });
    const text = response.text?.trim() || '';
    if (!text) {
      return jsonNoStore({ ok: false, model, message: 'Resposta vazia da API Gemini.' });
    }
    return jsonNoStore({
      ok: true,
      model,
      message: 'Conexão validada com sucesso com a API Google Gemini.',
      latencyMs: Date.now() - start,
    });
  } catch (err) {
    const raw = err instanceof Error ? err.message : 'Erro desconhecido';
    const safe = raw.replace(/AIza[0-9A-Za-z\-_]+/g, '[REDACTED]').replace(/AQ\.[0-9A-Za-z\-_]+/g, '[REDACTED]');
    return jsonNoStore({ ok: false, model, message: `Falha ao conectar ao Gemini: ${safe}` });
  }
}
