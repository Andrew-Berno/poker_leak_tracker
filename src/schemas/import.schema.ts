import * as z from 'zod';

export const IMPORT_JOB_STATUSES = [
  'queued',
  'running',
  'done',
  'failed',
] as const;

export const ImportJobStatusSchema = z.enum(IMPORT_JOB_STATUSES);

export type ImportJobStatus = z.infer<typeof ImportJobStatusSchema>;

export const ImportFailureSchema = z.object({
  handId: z.string().nullable(),
  error: z.string(),
});

export type ImportFailure = z.infer<typeof ImportFailureSchema>;

export const ImportResultSchema = z.object({
  total: z.number().int().nonnegative(),
  imported: z.number().int().nonnegative(),
  duplicates: z.number().int().nonnegative(),
  failed: z.array(ImportFailureSchema),
});

export type ImportResult = z.infer<typeof ImportResultSchema>;

// Checked before the id reaches Postgres: a malformed uuid would otherwise
// make the query itself fail (a 500) instead of giving a 400.
export const ImportJobIdParamSchema = z.object({ id: z.uuid() });
