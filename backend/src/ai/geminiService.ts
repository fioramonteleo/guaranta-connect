import { GoogleGenAI, Type } from '@google/genai';
import { env } from '../config/env';
import { logger } from '../config/logger';
import {
  aiAutoAnalysisResultSchema,
  extractedContactResultSchema,
} from '../validators/schemas';

export interface ConversationMessageForAi {
  direcao: string;
  conteudo: string;
  timestamp: Date;
}

export interface ExtractedContactData {
  numero_conta: string | null;
  cpf: string | null;
  data_nascimento: string | null;
  observacoes: string | null;
  conflitos: string[];
}

export interface AutoAnalysisResult {
  category: string;
  numero_conta: string | null;
  cpf: string | null;
  data_nascimento: string | null;
}

export class GeminiService {
  private getApiKey(): string {
    return process.env.GEMINI_API_KEY || env.geminiApiKey || '';
  }

  private getModel(): string {
    return process.env.GEMINI_MODEL || env.geminiModel || 'gemini-2.5-flash';
  }

  private async generateWithFallback(
    ai: GoogleGenAI,
    params: Parameters<GoogleGenAI['models']['generateContent']>[0]
  ) {
    try {
      const response = await ai.models.generateContent(params);
      return { response, usedModel: params.model };
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (
        (msg.includes('NOT_FOUND') || msg.includes('404') || msg.includes('no longer available')) &&
        params.model !== 'gemini-3.5-flash-lite'
      ) {
        logger.warn(
          { requestedModel: params.model, fallbackModel: 'gemini-3.5-flash-lite' },
          'Modelo Gemini indisponível para esta conta; utilizando fallback gemini-3.5-flash-lite'
        );
        const response = await ai.models.generateContent({
          ...params,
          model: 'gemini-3.5-flash-lite',
        });
        return { response, usedModel: 'gemini-3.5-flash-lite' };
      }
      throw err;
    }
  }

  private getClient(): GoogleGenAI {
    const apiKey = this.getApiKey();
    if (!apiKey) {
      throw new Error(
        'Chave da API Gemini não configurada. Defina GEMINI_API_KEY no arquivo backend/.env.'
      );
    }
    return new GoogleGenAI({ apiKey });
  }

  public isConfigured(): boolean {
    return Boolean(this.getApiKey().trim());
  }

  public getConfigInfo(): { configured: boolean; model: string } {
    return {
      configured: this.isConfigured(),
      model: this.getModel(),
    };
  }

  public async testConnection(): Promise<{
    ok: boolean;
    model: string;
    message: string;
    latencyMs?: number;
  }> {
    const model = this.getModel();
    if (!this.isConfigured()) {
      return {
        ok: false,
        model,
        message: 'Chave GEMINI_API_KEY não configurada no backend/.env.',
      };
    }

    const start = Date.now();
    try {
      const ai = this.getClient();
      const { response, usedModel } = await this.generateWithFallback(ai, {
        model,
        contents: 'Responda apenas com a palavra: OK',
      });

      const text = response.text?.trim() || '';
      if (!text) {
        return {
          ok: false,
          model: usedModel,
          message: 'A API Gemini respondeu sem conteúdo textual válido.',
        };
      }

      return {
        ok: true,
        model: usedModel,
        message: 'Conexão estabelecida com sucesso com a API Google Gemini.',
        latencyMs: Date.now() - start,
      };
    } catch (err) {
      logger.warn({ err }, 'Falha no teste de conexão com a API Gemini');
      const rawMsg = err instanceof Error ? err.message : 'Erro desconhecido';
      const safeMsg = rawMsg.replace(/AIza[0-9A-Za-z\-_]+/g, '[REDACTED]').replace(/AQ\.[0-9A-Za-z\-_]+/g, '[REDACTED]');
      return {
        ok: false,
        model,
        message: `Não foi possível conectar ao Gemini: ${safeMsg}`,
      };
    }
  }

  public async suggestReply(params: {
    contactName: string;
    category: string;
    messages: ConversationMessageForAi[];
  }): Promise<string> {
    const ai = this.getClient();
    const model = this.getModel();

    const categoryLabel =
      params.category === 'CDHU'
        ? 'CDHU (Habitação / Parcelas)'
        : params.category === 'FUNCIONARIO_PREFEITURA'
        ? 'Funcionário da Prefeitura (Servidor Público)'
        : 'Atendimento Geral ao Cidadão (Outros)';

    const transcript = params.messages
      .slice(-15)
      .map((m) => {
        const role = m.direcao === 'INBOUND' ? 'Cidadão/Servidor' : 'Atendente';
        return `${role}: ${m.conteudo}`;
      })
      .join('\n');

    const prompt = `Você é um assistente de atendimento institucional oficial do Município de Guarantã - SP (plataforma Guarantã Connect).

DIRETRIZES OBRIGATÓRIAS:
- Gere uma única sugestão de resposta em português brasileiro pronta para o atendente revisar antes de enviar.
- Seja educado, objetivo, humanizado, claro e institucional.
- Evite informalidade excessiva e jargões técnicos desnecessários.
- NUNCA invente informações, números de protocolo, valores, legislação, benefícios ou procedimentos administrativos.
- NUNCA prometa prazos sem confirmação ou afirme que um procedimento já foi concluído sem evidência no histórico.
- Se não houver informação suficiente para responder com segurança, sugira uma resposta prudente solicitando os dados necessários ou orientando o cidadão/servidor a procurar o setor responsável no Paço Municipal.
- Retorne APENAS o texto sugerido da resposta, sem aspas, sem prefixos como "Resposta:" e sem explicações adicionais.

Contexto do atendimento:
- Nome do contato: ${params.contactName}
- Categoria: ${categoryLabel}

Histórico recente da conversa:
${transcript || '(Sem mensagens anteriores)'}`;

    const { response } = await this.generateWithFallback(ai, {
      model,
      contents: prompt,
    });

    const suggestion = response.text?.trim();
    if (!suggestion) {
      throw new Error('A IA não retornou uma sugestão de resposta válida.');
    }

    return suggestion;
  }

  public async extractContactData(params: {
    messages: ConversationMessageForAi[];
    phone?: string;
    category?: string;
  }): Promise<ExtractedContactData> {
    const ai = this.getClient();
    const model = this.getModel();

    const transcript = params.messages
      .slice(-25)
      .map((m) => {
        const role = m.direcao === 'INBOUND' ? 'Cidadão/Servidor' : 'Atendente';
        return `${role}: ${m.conteudo}`;
      })
      .join('\n');

    const isCdhu = params.category === 'CDHU';

    const prompt = `Analise o histórico de mensagens abaixo de um atendimento da Prefeitura de Guarantã - SP e extraia as informações fornecidas nas mensagens (podem estar em uma única mensagem ou em mensagens separadas).

Categoria atual do contato: ${params.category || 'Não informada'}.

REGRAS ESTRITAS:
1. NÃO invente dados e NÃO complete informações por suposição.
2. NÃO confunda o telefone do contato (${params.phone || 'telefone'}) com CPF ou número da conta.
3. ${
      isCdhu
        ? 'Como este contato é da categoria CDHU, cidadãos frequentemente enviam os 3 dados apenas como números soltos em mensagens separadas (sem escrever "conta:", "CPF:" ou "nascimento:"). Identifique pelo padrão: número de 5 a 9 dígitos costuma ser o numero_conta CDHU (ex: 1008763 ou 12345678); número de 11 dígitos é o CPF (ex: 33446423568 -> 334.464.235-68); número de 8 dígitos no padrão DDMMAAAA (ex: 15041980 -> 15/04/1980) ou data com barras/extenso é a data_nascimento.'
        : 'Identifique numero_conta pelo contexto (ou sequência de 5 a 9 dígitos enviada junto com CPF e data de nascimento em atendimento habitacional/CDHU).'
    }
4. Retorne null para qualquer campo que não esteja presente no histórico.
5. Formate CPF como 000.000.000-00 se encontrado com 11 dígitos.
6. Formate data_nascimento como DD/MM/AAAA se encontrada (reconheça DD/MM/AAAA, DD-MM-AAAA, DDMMAAAA de 8 dígitos e data por extenso). Se o cidadão digitou uma data com ano impossível/futuro (ex: 28022987 -> 28/02/2987), retorne null em data_nascimento e registre um aviso claro em "conflitos" informando o valor digitado para revisão humana.
7. Em "observacoes", faça um resumo objetivo e fiel da solicitação do cidadão/servidor (ou null se o cidadão apenas enviou números sem texto explicativo).
8. Em "conflitos", liste eventuais dados conflitantes ou com provável erro de digitação (ex: data impossível).

Histórico da conversa:
${transcript || '(Sem mensagens)'}`;

    const { response } = await this.generateWithFallback(ai, {
      model,
      contents: prompt,
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            numero_conta: { type: Type.STRING, nullable: true },
            cpf: { type: Type.STRING, nullable: true },
            data_nascimento: { type: Type.STRING, nullable: true },
            observacoes: { type: Type.STRING, nullable: true },
            conflitos: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
            },
          },
          required: ['numero_conta', 'cpf', 'data_nascimento', 'observacoes', 'conflitos'],
        },
      },
    });

    const rawText = response.text?.trim() || '{}';
    let parsedJson: unknown;
    try {
      parsedJson = JSON.parse(rawText);
    } catch {
      const jsonMatch = rawText.match(/\{[\s\S]*\}/);
      parsedJson = jsonMatch ? JSON.parse(jsonMatch[0]) : {};
    }

    const validated = extractedContactResultSchema.parse(parsedJson);

    // Proteção extra: impedir que o telefone do contato seja confundido com CPF
    const phoneDigits = (params.phone || '').replace(/\D/g, '');
    let cpf = validated.cpf || null;
    if (cpf) {
      const cpfDigits = cpf.replace(/\D/g, '');
      if (phoneDigits && (phoneDigits.endsWith(cpfDigits) || cpfDigits === phoneDigits)) {
        cpf = null;
      }
    }

    return {
      numero_conta: validated.numero_conta || null,
      cpf,
      data_nascimento: validated.data_nascimento || null,
      observacoes: validated.observacoes || null,
      conflitos: validated.conflitos || [],
    };
  }

  public async classifyAndExtractConversation(params: {
    messages: ConversationMessageForAi[];
    phone?: string;
    timeoutMs?: number;
  }): Promise<AutoAnalysisResult> {
    const ai = this.getClient();
    const model = this.getModel();

    const transcript = params.messages
      .slice(-25)
      .map((m) => {
        const role = m.direcao === 'INBOUND' ? 'Cidadão/Contato' : 'Atendente';
        return `${role}: ${m.conteudo}`;
      })
      .join('\n');

    const prompt = `Analise o conjunto de mensagens abaixo de uma conversa de atendimento do Município de Guarantã - SP.

TAREFA 1 — CLASSIFICAÇÃO (campo "category"):
Classifique em EXATAMENTE uma das opções: "Funcionário", "CLT", "CDHU" ou "Outros".
- "Funcionário": servidor público municipal, prefeitura, matrícula funcional, folha de pagamento, holerite, férias de servidor, Departamento Pessoal, RH municipal, secretaria, setor público.
- "CLT": carteira de trabalho, registro CLT, vínculo empregatício privado, FGTS, rescisão trabalhista, contrato de trabalho privado, direitos trabalhistas CLT.
- "CDHU": habitação, moradia, parcela habitacional, número da conta CDHU, segunda via de parcela, financiamento habitacional, prestação, emissão de parcela.
- "Outros": quando não houver elementos suficientes para enquadrar nas demais categorias (ex: horário de atendimento, protocolo geral, dúvidas gerais).
Considere sempre o contexto completo da conversa, nunca uma palavra isolada fora de contexto.

TAREFA 2 — EXTRAÇÃO DE DADOS CADASTRAIS (podem estar em uma única mensagem ou em mensagens separadas, inclusive apenas como números soltos):
- "numero_conta": número da conta CDHU/habitacional (tipicamente 5 a 9 dígitos, ex: 1008763 ou 00123456; preserve zeros à esquerda; nunca confunda com telefone ${params.phone || ''} ou CPF). Quando o cidadão envia uma sequência de números soltos (conta 5-9 dígitos + CPF 11 dígitos + data 8 dígitos), reconheça o número de 5-9 dígitos como numero_conta. Retorne null se não encontrado.
- "cpf": CPF com 11 dígitos formatado como 000.000.000-00 (reconheça tanto 123.456.789-00 quanto 12345678900). Nunca confunda com telefone. Retorne null se não encontrado.
- "data_nascimento": data de nascimento formatada como DD/MM/AAAA (reconheça 15/04/1980, 15-04-1980, 15041980 de 8 dígitos no formato DDMMAAAA e "15 de abril de 1980"). Retorne null se não encontrada ou se for data impossível/futura.

Retorne APENAS um único objeto JSON válido, sem Markdown e sem explicações.

Histórico da conversa:
${transcript || '(Sem mensagens)'}`;

    const timeoutMs = params.timeoutMs ?? env.aiCallTimeoutMs;

    const callPromise = this.generateWithFallback(ai, {
      model,
      contents: prompt,
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            category: { type: Type.STRING },
            numero_conta: { type: Type.STRING, nullable: true },
            cpf: { type: Type.STRING, nullable: true },
            data_nascimento: { type: Type.STRING, nullable: true },
          },
          required: ['category', 'numero_conta', 'cpf', 'data_nascimento'],
        },
      },
    });

    let timer: NodeJS.Timeout | undefined;
    const timeoutPromise = new Promise<never>((_, reject) => {
      timer = setTimeout(
        () => reject(new Error('Tempo limite excedido na chamada à API Gemini.')),
        timeoutMs
      );
    });

    const { response } = await Promise.race([callPromise, timeoutPromise]).finally(() => {
      if (timer) clearTimeout(timer);
    });

    const rawText = response.text?.trim() || '{}';
    let parsedJson: unknown;
    try {
      parsedJson = JSON.parse(rawText);
    } catch {
      const jsonMatch = rawText.match(/\{[\s\S]*\}/);
      parsedJson = jsonMatch ? JSON.parse(jsonMatch[0]) : {};
    }

    const validated = aiAutoAnalysisResultSchema.parse(parsedJson);
    return {
      category: validated.category,
      numero_conta: validated.numero_conta ?? null,
      cpf: validated.cpf ?? null,
      data_nascimento: validated.data_nascimento ?? null,
    };
  }
}

export const geminiService = new GeminiService();
