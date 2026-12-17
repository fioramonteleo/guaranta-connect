import cron, { ScheduledTask } from 'node-cron';
import { prisma } from '../database/prisma';
import { env } from '../config/env';
import { geminiService } from '../ai/geminiService';
import { analyzeConversationById } from '../ai/aiClassificationService';

let isCronRunning = false;
let scheduledTask: ScheduledTask | null = null;

export interface CronRunSummary {
  checked: number;
  updated: number;
  unchanged: number;
  failed: number;
  skippedReason?: string;
}

function formatNowTime(): string {
  return new Date().toLocaleTimeString('pt-BR', {
    hour: '2-digit',
    minute: '2-digit',
    timeZone: env.cronTimezone,
  });
}

function logCron(message: string): void {
  if (env.nodeEnv === 'test') return;
  console.log(`[IA Cron] ${message}`);
}

export async function findPendingConversationsForAi(limit = env.aiCronMaxConversations) {
  // Busca apenas conversas ativas com mensagens e que nunca foram verificadas
  // ou receberam nova mensagem depois de last_ai_checked_at.
  const candidates = await prisma.conversation.findMany({
    where: {
      status: { not: 'ARQUIVADO' },
      messages: { some: {} },
    },
    orderBy: { lastMessageAt: 'desc' },
    take: Math.max(limit * 4, 40),
    select: {
      id: true,
      lastMessageAt: true,
      lastAiCheckedAt: true,
    },
  });

  return candidates
    .filter(
      (c) =>
        c.lastAiCheckedAt === null ||
        c.lastMessageAt.getTime() > c.lastAiCheckedAt.getTime()
    )
    .slice(0, limit);
}

export async function runAiClassificationCycle(options?: {
  maxConversations?: number;
}): Promise<CronRunSummary> {
  if (isCronRunning) {
    return {
      checked: 0,
      updated: 0,
      unchanged: 0,
      failed: 0,
      skippedReason: 'Execução anterior ainda em andamento.',
    };
  }

  if (!geminiService.isConfigured()) {
    return {
      checked: 0,
      updated: 0,
      unchanged: 0,
      failed: 0,
      skippedReason: 'GEMINI_API_KEY não configurada.',
    };
  }

  isCronRunning = true;
  let checked = 0;
  let updated = 0;
  let unchanged = 0;
  let failed = 0;

  try {
    const limit = options?.maxConversations ?? env.aiCronMaxConversations;
    const pending = await findPendingConversationsForAi(limit);

    if (pending.length === 0) {
      return { checked: 0, updated: 0, unchanged: 0, failed: 0 };
    }

    logCron(`Iniciando análise às ${formatNowTime()}.`);
    logCron(`${pending.length} conversa(s) pendente(s) encontrada(s).`);

    // Processamento sequencial controlado para economia de cota
    for (const conv of pending) {
      checked += 1;
      try {
        const result = await analyzeConversationById(conv.id);
        const firstName = result.contactName.split(' ')[0] || 'Contato';

        if (result.divergencesDetected.length > 0) {
          logCron(
            `Contato ${firstName}: divergência de ${result.divergencesDetected.join('/')} detectada, aguardando revisão.`
          );
        }

        if (result.updated) {
          updated += 1;
          const details: string[] = [];
          if (result.categoryChangedTo) {
            details.push(`categoria=${result.categoryChangedTo}`);
          }
          const dataFields = result.updatedFields.filter((f) => f !== 'categoria');
          if (dataFields.length > 0) {
            details.push(`${dataFields.join('/')} salvo(s)`);
          }
          logCron(`Contato ${firstName} atualizado: ${details.join(', ')}.`);
        } else {
          unchanged += 1;
          if (result.divergencesDetected.length === 0) {
            logCron(`Contato ${firstName}: nenhum dado cadastral novo identificado.`);
          }
        }
      } catch (err) {
        failed += 1;
        const msg = err instanceof Error ? err.message : 'erro inesperado';
        const isRateLimit = msg.includes('429') || msg.toLowerCase().includes('quota') || msg.toLowerCase().includes('rate');
        logCron(
          `Erro ao analisar conversa ${conv.id}: ${
            isRateLimit ? 'limite temporário da API' : 'falha na análise'
          }.`
        );
        // Backoff breve em caso de rate limit antes de continuar
        if (isRateLimit) {
          await new Promise((r) => setTimeout(r, 2000));
        }
      }
    }

    logCron(
      `Execução finalizada. Verificadas: ${checked} | Atualizadas: ${updated} | Sem alterações: ${unchanged} | Falhas: ${failed}.`
    );

    return { checked, updated, unchanged, failed };
  } finally {
    isCronRunning = false;
  }
}

export function startAiClassificationCron(): void {
  if (env.nodeEnv === 'test' || !env.aiCronEnabled) {
    return;
  }
  if (scheduledTask) return;

  scheduledTask = cron.schedule(
    '*/5 * * * *',
    () => {
      void runAiClassificationCycle();
    },
    {
      timezone: env.cronTimezone,
    }
  );

  logCron(`Rotina automática agendada (*/5 * * * *, timezone=${env.cronTimezone}).`);
}

export function stopAiClassificationCron(): void {
  if (scheduledTask) {
    scheduledTask.stop();
    scheduledTask = null;
  }
}
