import { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { importHands } from '../services/import';

const MAX_IMPORT_BYTES = 5 * 1024 * 1024;

export const importsRoutes = new Hono();

importsRoutes.post(
  '/',
  bodyLimit({
    maxSize: MAX_IMPORT_BYTES,
    onError: (c) => c.json({ error: 'Import file is larger than 5 MB' }, 413),
  }),
  async (c) => {
    const result = await importHands(await c.req.text());
    return c.json(result, 200);
  },
);
