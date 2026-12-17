import {
  AuthenticationCreds,
  AuthenticationState,
  BufferJSON,
  initAuthCreds,
  SignalDataTypeMap,
} from '@whiskeysockets/baileys';
import { prisma } from '../database/prisma';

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

export async function usePrismaAuthState(): Promise<{
  state: AuthenticationState;
  saveCreds: () => Promise<void>;
}> {
  const readData = async (key: string): Promise<unknown | null> => {
    const row = await prisma.whatsAppSession.findUnique({ where: { key } });
    if (!row) return null;
    return JSON.parse(row.value, BufferJSON.reviver);
  };

  const writeData = async (key: string, data: unknown): Promise<void> => {
    const serialized = JSON.stringify(data, BufferJSON.replacer);
    await prisma.whatsAppSession.upsert({
      where: { key },
      update: { value: serialized },
      create: { key, value: serialized },
    });
  };

  const removeData = async (key: string): Promise<void> => {
    await prisma.whatsAppSession.deleteMany({ where: { key } });
  };

  const creds: AuthenticationCreds =
    ((await readData(CREDS_KEY)) as AuthenticationCreds | null) || initAuthCreds();

  return {
    state: {
      creds,
      keys: {
        get: async (type, ids) => {
          const data: { [id: string]: SignalDataTypeMap[typeof type] } = {};
          const dbKeys = ids.map((id) => `${type}-${id}`);
          const rows = await prisma.whatsAppSession.findMany({
            where: { key: { in: dbKeys } },
          });
          const rowMap = new Map(rows.map((r) => [r.key, r.value]));
          for (const id of ids) {
            const raw = rowMap.get(`${type}-${id}`);
            if (raw) {
              data[id] = JSON.parse(raw, BufferJSON.reviver);
            }
          }
          return data;
        },
        set: async (data) => {
          const ops: Array<Promise<void>> = [];
          for (const category of Object.keys(data) as Array<keyof SignalDataTypeMap>) {
            const categoryEntries = data[category];
            if (!categoryEntries) continue;
            for (const id of Object.keys(categoryEntries)) {
              const value = categoryEntries[id];
              const dbKey = `${category}-${id}`;
              if (value) {
                ops.push(writeData(dbKey, value));
              } else {
                ops.push(removeData(dbKey));
              }
            }
          }
          await Promise.all(ops);
        },
      },
    },
    saveCreds: async () => {
      await writeData(CREDS_KEY, creds);
    },
  };
}
