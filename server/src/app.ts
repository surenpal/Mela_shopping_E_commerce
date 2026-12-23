import cors from '@fastify/cors';
import helmet from '@fastify/helmet';
import rateLimit from '@fastify/rate-limit';
import { sql } from 'drizzle-orm';
import Fastify from 'fastify';
import { serializerCompiler, validatorCompiler, type ZodTypeProvider } from 'fastify-type-provider-zod';
import type { Db } from './db/client.ts';
import { catalogRoutes } from './routes/catalog.ts';

type Options = { db: Db; shopOrigin: string; logger?: boolean; requestsPerMinute?: number };

export async function buildApp({ db, shopOrigin, logger = false, requestsPerMinute = 300 }: Options) {
  const app = Fastify({ logger }).withTypeProvider<ZodTypeProvider>();
  app.setValidatorCompiler(validatorCompiler);
  app.setSerializerCompiler(serializerCompiler);

  app.setErrorHandler((error: Error & { statusCode?: number }, request, reply) => {
    const status = error.statusCode ?? 500;
    if (status < 500) return reply.code(status).send({ error: error.message });
    // Details go to the log. The visitor never sees them.
    request.log.error(error);
    return reply.code(500).send({ error: 'Something went wrong on our side.' });
  });

  await app.register(helmet);
  await app.register(cors, { origin: shopOrigin, credentials: true });
  await app.register(rateLimit, { max: requestsPerMinute, timeWindow: '1 minute' });

  app.get('/health', async () => {
    await db.execute(sql`SELECT 1`);
    return { status: 'ok' };
  });
  await app.register(catalogRoutes, { db });

  return app;
}
