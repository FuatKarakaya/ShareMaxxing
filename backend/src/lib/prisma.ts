import 'dotenv/config';
import { PrismaClient } from '@prisma/client';

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

// The free Render instance has 0.15 CPU. Under load a request can wait seconds
// for the CPU, and Prisma's defaults (2 s to start a transaction, 5 s to finish
// it) then abort bookings and cancellations with P2028 (WBS-28.3 load test).
export const prisma = globalForPrisma.prisma ?? new PrismaClient({
  transactionOptions: { maxWait: 10_000, timeout: 20_000 },
});

if (process.env.NODE_ENV !== 'production') {
  globalForPrisma.prisma = prisma;
}
