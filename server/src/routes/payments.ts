import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import Stripe from 'stripe';
import { z } from 'zod';
import type { Db } from '../db/client.ts';
import { checkPayment, settle, startPayment, type Payments } from '../payments.ts';
import { OrderSchema, readOrder } from './orders.ts';

const Problem = z.object({ error: z.string() });
const params = z.object({ publicId: z.uuid() });
const PaymentStatus = z.object({ enabled: z.boolean() });
export type PaymentStatus = z.infer<typeof PaymentStatus>;

type Options = { db: Db; payments?: Payments | undefined; webhookSecret?: string | undefined };

export const paymentRoutes: FastifyPluginAsyncZod<Options> = async (app, { db, payments, webhookSecret }) => {
  // The shop asks this first, so it never shows a payment button that cannot work.
  app.get('/payments', { schema: { response: { 200: PaymentStatus } } }, () => ({ enabled: payments !== undefined }));
  if (!payments) return;
  const { stripe } = payments;

  app.post(
    '/orders/:publicId/pay',
    {
      schema: { params, response: { 200: z.object({ url: z.url() }), 502: Problem } },
      config: { rateLimit: { max: 20, timeWindow: '1 minute' } },
    },
    async (request, reply) => {
      try {
        return { url: await startPayment(db, payments, request.params.publicId) };
      } catch (error) {
        if (!(error instanceof Stripe.errors.StripeError)) throw error;
        request.log.error(error);
        return reply.code(502).send({ error: 'The payment page is not answering. Your order is saved, so please try again in a moment.' });
      }
    },
  );

  // The visitor is back from the payment page.
  app.post(
    '/orders/:publicId/check-payment',
    { schema: { params, response: { 200: OrderSchema, 404: Problem } }, config: { rateLimit: { max: 60, timeWindow: '1 minute' } } },
    async (request, reply) => {
      const { publicId } = request.params;
      try {
        await checkPayment(db, stripe, publicId);
      } catch (error) {
        // Show the order as it is. Stripe's own message or the next check brings the news.
        request.log.error(error);
      }
      return (await readOrder(db, publicId)) ?? reply.code(404).send({ error: 'We could not find this order.' });
    },
  );

  // Stripe's own message about a finished payment. It arrives even if the visitor closes the browser.
  if (!webhookSecret) return;
  await app.register(async (webhooks) => {
    // The signature covers the exact bytes, so the body must stay unread.
    webhooks.removeContentTypeParser('application/json');
    webhooks.addContentTypeParser('application/json', { parseAs: 'buffer' }, (_request, body, done) => done(null, body));
    webhooks.post('/webhooks/stripe', { config: { rateLimit: false } }, async (request, reply) => {
      let event: Stripe.Event;
      try {
        event = stripe.webhooks.constructEvent(request.body as Buffer, String(request.headers['stripe-signature']), webhookSecret);
      } catch {
        return reply.code(400).send({ error: 'The signature is not valid.' });
      }
      // An error here makes Stripe send the message again later.
      if (event.type === 'checkout.session.completed') await settle(db, stripe, event.data.object);
      return { received: true };
    });
  });
};
