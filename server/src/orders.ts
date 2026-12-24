import { and, asc, eq, gte, lt, notInArray, sql } from 'drizzle-orm';
import { readCart } from './cart.ts';
import type { Db } from './db/client.ts';
import { cartItems, carts, inventory, orderItems, orders, stockMovements, type ShipTo } from './db/schema.ts';

const HOLD_MINUTES = 30;

// A problem the shopper can fix, such as an item that just sold out.
export class CheckoutError extends Error {
  statusCode: number;
  constructor(message: string, statusCode = 409) {
    super(message);
    this.statusCode = statusCode;
  }
}

export type Checkout = { idempotencyKey: string; email: string; shipTo: ShipTo };

// Turns a cart into an order and holds its stock. Everything here is saved, or nothing is.
export async function placeOrder(db: Db, cartId: string, { idempotencyKey, email, shipTo }: Checkout): Promise<string> {
  return db.transaction(async (tx) => {
    // A double click waits here until the first click is finished.
    await tx.select().from(carts).where(eq(carts.id, cartId)).for('update');
    const [existing] = await tx.select({ publicId: orders.publicId }).from(orders).where(eq(orders.idempotencyKey, idempotencyKey));
    if (existing) return existing.publicId;

    const cart = await readCart(tx, cartId);
    if (!cart.items.length) throw new CheckoutError('Your cart is empty.');

    const [order] = await tx
      .insert(orders)
      .values({
        email,
        shipTo,
        idempotencyKey,
        currency: cart.currency,
        subtotal: cart.subtotal,
        shipping: cart.shipping,
        total: cart.total,
        reservedUntil: sql`now() + make_interval(mins => ${HOLD_MINUTES})`,
      })
      .returning({ id: orders.id, publicId: orders.publicId });

    for (const item of cart.items) {
      // Check and hold in one step, so two shoppers can never get the same last item.
      const held = await tx
        .update(inventory)
        .set({ reserved: sql`${inventory.reserved} + ${item.quantity}` })
        .where(and(eq(inventory.variantId, item.variantId), gte(sql`${inventory.onHand} - ${inventory.reserved}`, item.quantity)))
        .returning({ variantId: inventory.variantId });
      const name = `${item.title}, ${Object.values(item.options).join(', ')}`;
      if (!held.length) throw new CheckoutError(`There is not enough left of ${name}. Please change the amount in your cart.`);

      await tx.insert(orderItems).values({ orderId: order!.id, variantId: item.variantId, title: name, unitPrice: item.price, quantity: item.quantity });
      await tx.insert(stockMovements).values({ variantId: item.variantId, orderId: order!.id, reason: 'reserve', quantity: -item.quantity });
    }
    await tx.delete(cartItems).where(eq(cartItems.cartId, cartId));
    return order!.publicId;
  });
}

// Cancels unpaid orders whose hold has ended, and puts their stock back. Returns how many.
export async function releaseExpiredOrders(db: Db, except: string[] = []): Promise<number> {
  return db.transaction(async (tx) => {
    const expired = await tx
      .select({ id: orders.id })
      .from(orders)
      .where(and(eq(orders.status, 'pending'), lt(orders.reservedUntil, sql`now()`), notInArray(orders.publicId, except)))
      .orderBy(asc(orders.id))
      .limit(100)
      // Two servers never work on the same order.
      .for('update', { skipLocked: true });

    for (const { id } of expired) {
      await tx.update(orders).set({ status: 'cancelled' }).where(eq(orders.id, id));
      const items = await tx.select().from(orderItems).where(eq(orderItems.orderId, id)).orderBy(asc(orderItems.variantId));
      for (const { variantId, quantity } of items) {
        if (variantId === null) continue;
        await tx.update(inventory).set({ reserved: sql`${inventory.reserved} - ${quantity}` }).where(eq(inventory.variantId, variantId));
        await tx.insert(stockMovements).values({ variantId, orderId: id, reason: 'release', quantity });
      }
    }
    return expired.length;
  });
}
