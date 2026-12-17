import { NextRequest } from 'next/server';
import { GoogleGenAI, Type } from '@google/genai';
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
      messages: { orderBy: { timestamp: 'asc' }, take: 30 },
    },
  });
  if (!conversation) return jsonNoStore({ error: 'Conversa não encontrada.' }, 404);

  const transcript = conversation.messages
    .slice(-25)
    .map((m) => `${m.direcao === 'INBOUND' ? 'Cidadão/Servidor' : 'Atendente'}: ${m.conteudo}`)
    .join('\n');

  const isCdhu = conversation.contact.categoria === 'CDHU';

  try {
    const ai = new GoogleGenAI({ apiKey });
    const response = await ai.models.generateContent({
      model,
      contents: `Analise o histórico abaixo e extraia os dados fornecidos (em uma ou várias mensagens). Categoria: ${conversation.contact.categoria}.
Regras:
1. Nunca invente dados e nunca confunda o telefone (${conversation.contact.telefone}) com CPF ou conta.
2. ${isCdhu ? 'Como este contato é CDHU, cidadãos enviam números soltos em mensagens separadas: 5 a 9 dígitos = numero_conta; 11 dígitos = CPF (000.000.000-00); 8 dígitos DDMMAAAA ou data com barra/extenso = data_nascimento (DD/MM/AAAA).' : 'Identifique numero_conta pelo contexto.'}
3. Se houver data impossível/futura (ex: 28022987), retorne null em data_nascimento e informe o aviso em conflitos.
4. Retorne JSON válido.

Histórico:
${transcript}`,
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            numero_conta: { type: Type.STRING, nullable: true },
            cpf: { type: Type.STRING, nullable: true },
            data_nascimento: { type: Type.STRING, nullable: true },
            observacoes: { type: Type.STRING, nullable: true },
            conflitos: { type: Type.ARRAY, items: { type: Type.STRING } },
          },
          required: ['numero_conta', 'cpf', 'data_nascimento', 'observacoes', 'conflitos'],
        },
      },
    });

    const raw = response.text?.trim() || '{}';
    const parsed = JSON.parse(raw) as {
      numero_conta?: string | null;
      cpf?: string | null;
      data_nascimento?: string | null;
      observacoes?: string | null;
      conflitos?: string[];
    };

    const extracted = {
      numero_conta: parsed.numero_conta || null,
      cpf: parsed.cpf || null,
      data_nascimento: parsed.data_nascimento || null,
      observacoes: parsed.observacoes || null,
      conflitos: Array.isArray(parsed.conflitos) ? parsed.conflitos : [],
    };

    await prisma.aiInteraction.create({
      data: {
        conversationId: conversation.id,
        tipo: 'EXTRACT_CONTACT_DATA',
        resultado: JSON.stringify(extracted),
      },
    });

    return jsonNoStore({ extracted });
  } catch {
    return jsonNoStore({ error: 'Não foi possível extrair dados com a IA.' }, 503);
  }
}
