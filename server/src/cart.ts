// What is in a cart, with today's prices and stock. The browser never sends a price.
import { and, asc, eq, sql } from 'drizzle-orm';
import type { Db } from './db/client.ts';
import { cartItems, inventory, productImages, products, productVariants } from './db/schema.ts';

export const FREE_SHIPPING_FROM = 5000;
const SHIPPING_PRICE = 600;

export const shippingFor = (subtotal: number) => (subtotal === 0 || subtotal >= FREE_SHIPPING_FROM ? 0 : SHIPPING_PRICE);

// Works with the database itself or inside a transaction.
export type Reader = Pick<Db, 'select'>;

export async function readCart(db: Reader, cartId: string | undefined) {
  const items = cartId
    ? await db
        .select({
          variantId: cartItems.variantId,
          quantity: cartItems.quantity,
          slug: products.slug,
          title: products.title,
          tint: products.tint,
          options: productVariants.options,
          price: productVariants.price,
          available: sql<number>`coalesce(${inventory.onHand} - ${inventory.reserved}, 0)`.mapWith(Number),
          image: sql<string | null>`(SELECT url FROM ${productImages} WHERE ${productImages.productId} = ${products.id} ORDER BY ${productImages.position} LIMIT 1)`,
        })
        .from(cartItems)
        .innerJoin(productVariants, eq(productVariants.id, cartItems.variantId))
        .innerJoin(products, and(eq(products.id, productVariants.productId), eq(products.isPublished, true)))
        .leftJoin(inventory, eq(inventory.variantId, productVariants.id))
        .where(eq(cartItems.cartId, cartId))
        // Always the same order, so two checkouts can never wait for each other's stock.
        .orderBy(asc(cartItems.variantId))
    : [];
  const subtotal = items.reduce((sum, item) => sum + item.price * item.quantity, 0);
  const shipping = shippingFor(subtotal);
  return { items, subtotal, shipping, total: subtotal + shipping, currency: 'USD', freeShippingFrom: FREE_SHIPPING_FROM };
}
