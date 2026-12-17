import { eq } from 'drizzle-orm';
import { db } from '../db/client';
import { importJobs } from '../db/schema';
import type { ImportResult } from '../schemas/import.schema';

export type ImportJob = typeof importJobs.$inferSelect;

export const createJob = async (): Promise<string> => {
  const [job] = await db
    .insert(importJobs)
    .values({})
    .returning({ id: importJobs.id });
  if (!job) {
    throw new Error('Inserting an import job returned no row');
  }
  return job.id;
};

export const markRunning = async (id: string): Promise<void> => {
  await db
    .update(importJobs)
    .set({ status: 'running' })
    .where(eq(importJobs.id, id));
};

export const markDone = async (
  id: string,
  result: ImportResult,
): Promise<void> => {
  await db
    .update(importJobs)
    .set({
      status: 'done',
      total: result.total,
      imported: result.imported,
      duplicates: result.duplicates,
      failures: result.failed,
      finishedAt: new Date(),
    })
    .where(eq(importJobs.id, id));
};

export const markFailed = async (id: string, message: string): Promise<void> => {
  await db
    .update(importJobs)
    .set({ status: 'failed', error: message, finishedAt: new Date() })
    .where(eq(importJobs.id, id));
};

export const getJob = async (id: string): Promise<ImportJob | null> => {
  const [job] = await db
    .select()
    .from(importJobs)
    .where(eq(importJobs.id, id))
    .limit(1);
  return job ?? null;
};
