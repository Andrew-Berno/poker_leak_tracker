import { Hono } from 'hono';
import { handsRoutes } from './routes/hands';
import { importsRoutes } from './routes/imports';

const app = new Hono();

app.get('/', (c) => {
  return c.text('Hello Hono!');
});

app.route('/hands', handsRoutes);
app.route('/imports', importsRoutes);

export default app;
