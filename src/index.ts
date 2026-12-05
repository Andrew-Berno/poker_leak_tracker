import { Hono } from 'hono';
import { handsRoutes } from './routes/hands';

const app = new Hono();

app.get('/', (c) => {
  return c.text('Hello Hono!');
});

app.route('/hands', handsRoutes);

export default app;
