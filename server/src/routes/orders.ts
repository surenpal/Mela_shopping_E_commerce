import type {} from '@fastify/cookie'; // Adds request.cookies to the types.
import { asc, eq } from 'drizzle-orm';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';
import type { Db } from '../db/client.ts';
import { orderItems, orders, orderStatus } from '../db/schema.ts';
import { placeOrder } from '../orders.ts';
import { cartIdFrom } from './cart.ts';

const line = z.string().trim().min(1).max(200);
const CheckoutForm = z.object({
  idempotencyKey: z.uuid(),
  email: z.email().max(254),
  shipTo: z.object({ name: line, address: line, city: line, postalCode: z.string().trim().min(1).max(20), country: line, phone: z.string().trim().min(5).max(30) }),
});
export type CheckoutForm = z.infer<typeof CheckoutForm>;

export const OrderSchema = z.object({
  publicId: z.string(),
  status: z.enum(orderStatus.enumValues),
  subtotal: z.number().int(),
  shipping: z.number().int(),
  total: z.number().int(),
  currency: z.string(),
  heldUntil: z.iso.datetime().nullable(),
  items: z.array(z.object({ title: z.string(), unitPrice: z.number().int(), quantity: z.number().int() })),
});
export type Order = z.infer<typeof OrderSchema>;

export async function readOrder(db: Db, publicId: string): Promise<Order | undefined> {
  const [order] = await db.select().from(orders).where(eq(orders.publicId, publicId));
  if (!order) return undefined;
  const items = await db
    .select({ title: orderItems.title, unitPrice: orderItems.unitPrice, quantity: orderItems.quantity })
    .from(orderItems)
    .where(eq(orderItems.orderId, order.id))
    .orderBy(asc(orderItems.id));
  return { ...order, heldUntil: order.reservedUntil?.toISOString() ?? null, items };
}

const Problem = z.object({ error: z.string() });

export const orderRoutes: FastifyPluginAsyncZod<{ db: Db }> = async (app, { db }) => {
  app.post(
    '/checkout',
    {
      schema: { body: CheckoutForm, response: { 201: z.object({ publicId: z.string() }), 409: Problem } },
      config: { rateLimit: { max: 10, timeWindow: '1 minute' } },
    },
    async ({ body, cookies }, reply) => {
      const cartId = cartIdFrom(cookies);
      if (!cartId) return reply.code(409).send({ error: 'Your cart is empty.' });
      return reply.code(201).send({ publicId: await placeOrder(db, cartId, body) });
    },
  );

  // The id is a long random one, so only someone with the link can open the order.
  // The answer still leaves out the email and address.
  app.get(
    '/orders/:publicId',
    { schema: { params: z.object({ publicId: z.uuid() }), response: { 200: OrderSchema, 404: Problem } } },
    async ({ params }, reply) => {
      const order = await readOrder(db, params.publicId);
      return order ?? reply.code(404).send({ error: 'We could not find this order.' });
    },
  );
};
