import type {} from '@fastify/cookie'; // Adds request.cookies to the types.
import { and, eq, sql } from 'drizzle-orm';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { readCart } from '../cart.ts';
import type { Db } from '../db/client.ts';
import { cartItems, carts, inventory, products, productVariants } from '../db/schema.ts';

export const CART_COOKIE = 'mela_cart';
const NINETY_DAYS = 60 * 60 * 24 * 90;

const Cart = z.object({
  items: z.array(
    z.object({
      variantId: z.number().int(),
      quantity: z.number().int(),
      slug: z.string(),
      title: z.string(),
      tint: z.string(),
      options: z.record(z.string(), z.string()),
      price: z.number().int(),
      available: z.number().int(),
      image: z.string().nullable(),
    }),
  ),
  subtotal: z.number().int(),
  shipping: z.number().int(),
  total: z.number().int(),
  currency: z.string(),
  freeShippingFrom: z.number().int(),
});
export type Cart = z.infer<typeof Cart>;

const Problem = z.object({ error: z.string() });

// The cookie holds a random id that cannot be guessed. Anything else counts as no cart.
export const cartIdFrom = (cookies: Record<string, string | undefined>) => z.uuid().safeParse(cookies[CART_COOKIE]).data;

export const cartRoutes: FastifyPluginAsyncZod<{ db: Db; secureCookie: boolean }> = async (app, { db, secureCookie }) => {
  app.get('/cart', { schema: { response: { 200: Cart } } }, ({ cookies }) => readCart(db, cartIdFrom(cookies)));

  app.put(
    '/cart/items/:variantId',
    {
      schema: {
        params: z.object({ variantId: z.coerce.number().int().positive() }),
        body: z.object({ quantity: z.number().int().min(0).max(99) }),
        response: { 200: Cart, 404: Problem, 409: Problem },
      },
    },
    async ({ params: { variantId }, body: { quantity }, cookies }, reply) => {
      let cartId = cartIdFrom(cookies);

      if (quantity === 0) {
        if (cartId) await db.delete(cartItems).where(and(eq(cartItems.cartId, cartId), eq(cartItems.variantId, variantId)));
        return readCart(db, cartId);
      }

      const [variant] = await db
        .select({ available: sql<number>`coalesce(${inventory.onHand} - ${inventory.reserved}, 0)`.mapWith(Number) })
        .from(productVariants)
        .innerJoin(products, and(eq(products.id, productVariants.productId), eq(products.isPublished, true)))
        .leftJoin(inventory, eq(inventory.variantId, productVariants.id))
        .where(eq(productVariants.id, variantId));
      if (!variant) return reply.code(404).send({ error: 'This product does not exist.' });
      if (variant.available < quantity) {
        return reply.code(409).send({ error: variant.available > 0 ? `Only ${variant.available} left.` : 'This one is sold out.' });
      }

      // Create the cart on the first item, or bring it back if the cookie outlived it.
      const [cart] = await db
        .insert(carts)
        .values(cartId ? { id: cartId } : {})
        .onConflictDoUpdate({ target: carts.id, set: { updatedAt: sql`now()` } })
        .returning({ id: carts.id });
      cartId = cart!.id;
      await db
        .insert(cartItems)
        .values({ cartId, variantId, quantity })
        .onConflictDoUpdate({ target: [cartItems.cartId, cartItems.variantId], set: { quantity } });

      reply.setCookie(CART_COOKIE, cartId, { path: '/', httpOnly: true, sameSite: 'lax', secure: secureCookie, maxAge: NINETY_DAYS });
      return readCart(db, cartId);
    },
  );
};
