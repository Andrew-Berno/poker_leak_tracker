import { Hono } from 'hono';
import { getStats } from '../services/stats';

export const statsRoutes = new Hono();

statsRoutes.get('/', async (c) => c.json(await getStats()));
