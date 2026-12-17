import {
  AuthenticationCreds,
  AuthenticationState,
  BufferJSON,
  initAuthCreds,
  SignalDataTypeMap,
} from '@whiskeysockets/baileys';
import { prisma } from '../database/prisma';
import { logger } from '../config/logger';

const CREDS_KEY = 'creds';

export async function hasStoredPrismaSession(): Promise<boolean> {
  try {
    const row = await prisma.whatsAppSession.findUnique({
      where: { key: CREDS_KEY },
      select: { key: true },
    });
    return Boolean(row);
  } catch {
    return false;
  }
}

export async function clearPrismaSession(): Promise<void> {
  await prisma.whatsAppSession.deleteMany({});
}

/**
 * AuthState de alta performance com cache em memória (RAM) + persistência no Neon PostgreSQL.
 * Elimina dezenas de round-trips de rede durante o handshake e o envio de mensagens.
 */
export async function usePrismaAuthState(): Promise<{
  state: AuthenticationState;
  saveCreds: () => Promise<void>;
}> {
  // Carrega toda a sessão do Neon em UMA única consulta
  const allRows = await prisma.whatsAppSession.findMany();
  const memoryCache = new Map<string, string>();
  for (const row of allRows) {
    memoryCache.set(row.key, row.value);
  }

  // Fila de escrita assíncrona com debounce curto para persistir sem travar o envio
  const pendingWrites = new Map<string, string | null>();
  let flushTimer: NodeJS.Timeout | null = null;

  const flushToDb = async () => {
    flushTimer = null;
    if (pendingWrites.size === 0) return;

    const batch = Array.from(pendingWrites.entries());
    pendingWrites.clear();

    try {
      await Promise.all(
        batch.map(([key, serialized]) => {
          if (serialized === null) {
            return prisma.whatsAppSession.deleteMany({ where: { key } });
          }
          return prisma.whatsAppSession.upsert({
            where: { key },
            update: { value: serialized },
            create: { key, value: serialized },
          });
        })
      );
    } catch (err) {
      logger.warn({ err }, 'Falha ao sincronizar chaves de sessão WhatsApp no banco');
    }
  };

  const scheduleFlush = () => {
    if (flushTimer) return;
    flushTimer = setTimeout(() => {
      void flushToDb();
    }, 300);
  };

  const rawCreds = memoryCache.get(CREDS_KEY);
  const creds: AuthenticationCreds = rawCreds
    ? (JSON.parse(rawCreds, BufferJSON.reviver) as AuthenticationCreds)
    : initAuthCreds();

  return {
    state: {
      creds,
      keys: {
        get: async (type, ids) => {
          const data: { [id: string]: SignalDataTypeMap[typeof type] } = {};
          for (const id of ids) {
            const raw = memoryCache.get(`${type}-${id}`);
            if (raw) {
              data[id] = JSON.parse(raw, BufferJSON.reviver);
            }
          }
          return data;
        },
        set: async (data) => {
          for (const category of Object.keys(data) as Array<keyof SignalDataTypeMap>) {
            const categoryEntries = data[category];
            if (!categoryEntries) continue;
            for (const id of Object.keys(categoryEntries)) {
              const value = categoryEntries[id];
              const dbKey = `${category}-${id}`;
              if (value) {
                const serialized = JSON.stringify(value, BufferJSON.replacer);
                memoryCache.set(dbKey, serialized);
                pendingWrites.set(dbKey, serialized);
              } else {
                memoryCache.delete(dbKey);
                pendingWrites.set(dbKey, null);
              }
            }
          }
          scheduleFlush();
        },
      },
    },
    saveCreds: async () => {
      const serialized = JSON.stringify(creds, BufferJSON.replacer);
      memoryCache.set(CREDS_KEY, serialized);
      pendingWrites.set(CREDS_KEY, serialized);
      // Persiste creds imediatamente para garantir segurança na reconexão
      await flushToDb();
    },
  };
}
