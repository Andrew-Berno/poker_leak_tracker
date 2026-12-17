import { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { zValidator } from '@hono/zod-validator';
import { ImportJobIdParamSchema } from '../schemas/import.schema';
import { runImportJob } from '../services/import';
import { createJob, getJob } from '../store/importJobs';

const MAX_IMPORT_BYTES = 5 * 1024 * 1024;

export const importsRoutes = new Hono();

importsRoutes.post(
  '/',
  bodyLimit({
    maxSize: MAX_IMPORT_BYTES,
    onError: (c) => c.json({ error: 'Import file is larger than 5 MB' }, 413),
  }),
  async (c) => {
    const text = await c.req.text();
    const jobId = await createJob();

    // Not awaited: the client polls GET /imports/:id. runImportJob never
    // throws, so nothing is left unhandled.
    void runImportJob(jobId, text);

    return c.json({ jobId }, 202);
  },
);

importsRoutes.get(
  '/:id',
  zValidator('param', ImportJobIdParamSchema),
  async (c) => {
    const job = await getJob(c.req.valid('param').id);
    if (!job) {
      return c.json({ error: 'Import job not found' }, 404);
    }
    return c.json(job, 200);
  },
);
