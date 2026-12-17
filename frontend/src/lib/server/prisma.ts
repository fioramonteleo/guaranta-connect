import { PrismaClient } from '@prisma/client';

const globalForPrisma = globalThis as unknown as {
  frontendPrisma: PrismaClient | undefined;
};

export const prisma =
  globalForPrisma.frontendPrisma ??
  new PrismaClient({
    log: ['error'],
  });

if (process.env.NODE_ENV !== 'production') {
  globalForPrisma.frontendPrisma = prisma;
}
