import Fastify from 'fastify';
import type { ApiError } from '@mik/shared';
import { ChainReader } from './chain.ts';
import { config } from './config.ts';
import { openDb, schema } from './db/index.ts';
import { demoProducers } from './demo-producers.ts';
import { createPassportService } from './passports.ts';
import { SerialQueue } from './queue.ts';
import { RegistryClient } from './registry.ts';
import { producerRoutes } from './routes/producer.ts';
import { publicRoutes } from './routes/public.ts';

const app = Fastify({ logger: { level: 'info' } });

const db = openDb(config.databasePath);
for (const p of demoProducers) {
  db.insert(schema.producers).values(p).onConflictDoUpdate({ target: schema.producers.id, set: p }).run();
}

const chain = new ChainReader(config.rpcUrl, config.chainConfirmTimeoutMs);
const service = createPassportService({
  db,
  registry: new RegistryClient(config.registryUrl),
  chain,
  queue: new SerialQueue(), // the only path to the Registry's POST/PUT (rule 3)
  chainId: config.chainId,
  profileTarIdOverride: config.profileTarIdOverride,
});

app.setErrorHandler((err: Error & { statusCode?: number }, req, reply) => {
  const status = err.statusCode && err.statusCode >= 400 && err.statusCode < 600 ? err.statusCode : 500;
  if (status >= 500) req.log.error(err);
  const body: ApiError =
    status === 502
      ? { error: 'Registry or chain error', detail: err.message }
      : status >= 500
        ? { error: 'Internal error', detail: err.message }
        : { error: err.message };
  return reply.code(status).send(body);
});

app.get('/api/health', async () => ({ ok: true, chainId: config.chainId }));
await app.register(producerRoutes(service));
await app.register(publicRoutes(service));

// Refuse to run against a chain other than the configured one (rule 5: never mainnet).
const rpcChainId = await chain.getChainId().catch(() => undefined);
if (rpcChainId === undefined) {
  app.log.warn(`Chain RPC ${config.rpcUrl} not reachable yet. Is the Registry compose running?`);
} else if (rpcChainId !== config.chainId) {
  throw new Error(`RPC_URL ${config.rpcUrl} is chain ${rpcChainId}, but CHAIN_ID is ${config.chainId}.`);
}

// The web app reaches the API through Vite's /api proxy, so the browser sees one origin and no CORS is needed.
await app.listen({ port: config.port, host: '0.0.0.0' });
app.log.info(`Chain ${config.chainId}, Registry ${config.registryUrl}, DB ${config.databasePath}`);

service.ensureProfile().then(
  (profileTarId) => app.log.info(`Passport profile TAR: ${profileTarId}`),
  (err: unknown) => app.log.warn(`Could not register the passport profile yet (retried on the first passport): ${String(err)}`),
);
