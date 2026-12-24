import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';
import type { Db } from '../db/client.ts';
import { contactMessages, subscribers } from '../db/schema.ts';

const Saved = z.object({ saved: z.literal(true) });
const email = z.email().max(254);
const fewPerMinute = { rateLimit: { max: 5, timeWindow: '1 minute' } };

export const messageRoutes: FastifyPluginAsyncZod<{ db: Db }> = async (app, { db }) => {
  app.post(
    '/messages',
    {
      schema: {
        body: z.object({ name: z.string().trim().min(1).max(100), email, message: z.string().trim().min(1).max(5000) }),
        response: { 201: Saved },
      },
      config: fewPerMinute,
    },
    async ({ body }, reply) => {
      await db.insert(contactMessages).values({ name: body.name, email: body.email, body: body.message });
      return reply.code(201).send({ saved: true });
    },
  );

  app.post(
    '/subscribers',
    { schema: { body: z.object({ email }), response: { 201: Saved } }, config: fewPerMinute },
    async ({ body }, reply) => {
      // Signing up again after leaving puts the address back on the list.
      await db
        .insert(subscribers)
        .values({ email: body.email })
        .onConflictDoUpdate({ target: subscribers.email, set: { unsubscribedAt: null } });
      return reply.code(201).send({ saved: true });
    },
  );
};
