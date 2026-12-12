import { Hono } from 'hono';
import { zValidator } from '@hono/zod-validator';
import { HandSchema } from '../schemas/hand.schema';
import { addHand, listHands } from '../store/hands';

export const handsRoutes = new Hono();

handsRoutes.get('/', async (c) => c.json(await listHands()));

handsRoutes.post('/', zValidator('json', HandSchema), async (c) => {
  const result = await addHand(c.req.valid('json'));

  return c.json(result.hand, result.created ? 201 : 200);
});
