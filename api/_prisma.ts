import { PrismaClient } from '@prisma/client';

const globalForPrisma = globalThis as unknown as {
  __folioGridPrisma?: PrismaClient;
};

/**
 * Returns a shared PrismaClient instance reusing connections across
 * serverless invocations and Vite HMR reloads.
 */
export function getPrisma(): PrismaClient {
  if (!globalForPrisma.__folioGridPrisma) {
    globalForPrisma.__folioGridPrisma = new PrismaClient({
      log: process.env.NODE_ENV === 'development' ? ['error', 'warn'] : ['error'],
    });
  }
  return globalForPrisma.__folioGridPrisma;
}

export function isDatabaseConfigured(): boolean {
  return Boolean(process.env.DATABASE_URL?.trim());
}
