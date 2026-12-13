import Fastify from 'fastify';
import { producerRoutes } from './routes/producer.ts';
import { publicRoutes } from './routes/public.ts';

const port = Number(process.env.API_PORT ?? 3000);

const app = Fastify({ logger: { level: 'info' } });

app.get('/api/health', async () => ({ ok: true }));
await app.register(producerRoutes);
await app.register(publicRoutes);

// The web app reaches the API through Vite's /api proxy, so the browser sees one origin and no CORS is needed.
await app.listen({ port, host: '0.0.0.0' });
app.log.warn('Skeleton API: routes return MOCK data and do not call the Registry yet (build order step 3).');
