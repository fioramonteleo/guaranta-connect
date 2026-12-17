import { NextRequest } from 'next/server';
import { GoogleGenAI } from '@google/genai';
import { prisma } from '@/lib/server/prisma';
import { jsonNoStore, requireApiAuth } from '@/lib/server/auth';

export async function POST(req: NextRequest) {
  const auth = await requireApiAuth(req);
  if ('errorResponse' in auth) return auth.errorResponse;

  const body = (await req.json()) as { conversationId?: string };
  if (!body.conversationId) {
    return jsonNoStore({ error: 'conversationId é obrigatório.' }, 400);
  }

  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  const model = process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite';
  if (!apiKey) {
    return jsonNoStore({ error: 'Chave da API Gemini não configurada.' }, 503);
  }

  const conversation = await prisma.conversation.findUnique({
    where: { id: body.conversationId },
    include: {
      contact: true,
      messages: { orderBy: { timestamp: 'asc' }, take: 20 },
    },
  });
  if (!conversation) return jsonNoStore({ error: 'Conversa não encontrada.' }, 404);

  const transcript = conversation.messages
    .slice(-15)
    .map((m) => `${m.direcao === 'INBOUND' ? 'Cidadão/Servidor' : 'Atendente'}: ${m.conteudo}`)
    .join('\n');

  try {
    const ai = new GoogleGenAI({ apiKey });
    const response = await ai.models.generateContent({
      model,
      contents: `Você é assistente de atendimento institucional do Município de Guarantã - SP. Gere uma única resposta educada, clara e objetiva em português brasileiro, sem inventar dados ou prometer prazos. Retorne apenas o texto da resposta.\n\nContato: ${conversation.contact.nome}\nCategoria: ${conversation.contact.categoria}\n\nHistórico:\n${transcript}`,
    });
    const suggestion = response.text?.trim();
    if (!suggestion) return jsonNoStore({ error: 'Sem sugestão retornada.' }, 503);

    await prisma.aiInteraction.create({
      data: { conversationId: conversation.id, tipo: 'SUGGEST_REPLY', resultado: suggestion },
    });

    return jsonNoStore({ suggestion });
  } catch {
    return jsonNoStore({ error: 'Não foi possível gerar sugestão com a IA.' }, 503);
  }
}
