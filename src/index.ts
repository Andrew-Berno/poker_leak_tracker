import { Hono } from 'hono';
import { handsRoutes } from './routes/hands';
import { importsRoutes } from './routes/imports';
import { statsRoutes } from './routes/stats';

const app = new Hono();

app.get('/', (c) => {
  return c.text('Hello Hono!');
});

app.route('/hands', handsRoutes);
app.route('/imports', importsRoutes);
app.route('/stats', statsRoutes);

export default app;
