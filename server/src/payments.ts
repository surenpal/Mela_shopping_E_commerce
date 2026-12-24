// Card payments with Stripe. The visitor types the card on Stripe's own page, so card numbers never reach this server.
import { and, asc, eq, lt, sql } from 'drizzle-orm';
import Stripe from 'stripe';
import type { Db } from './db/client.ts';
import { inventory, orderItems, orders, payments, stockMovements } from './db/schema.ts';
import { CheckoutError } from './orders.ts';

// Stripe does not allow less than 30 minutes. One more covers slow clocks.
const PAY_MINUTES = 31;

export type Payments = { stripe: Stripe; shopOrigin: string };

export function connectStripe(secretKey: string, apiUrl?: string): Stripe {
  const url = apiUrl ? new URL(apiUrl) : undefined;
  return new Stripe(secretKey, {
    timeout: 10_000,
    maxNetworkRetries: 1,
    ...(url && { host: url.hostname, port: url.port, protocol: url.protocol === 'http:' ? 'http' : 'https' }),
  });
}

// Opens Stripe's payment page for an order and returns its address. Asking again returns the same page.
export async function startPayment(db: Db, { stripe, shopOrigin }: Payments, publicId: string): Promise<string> {
  const { url, paid } = await db.transaction(async (tx) => {
    // The lock makes a second click wait, so one order never has two payment pages.
    const [order] = await tx.select().from(orders).where(eq(orders.publicId, publicId)).for('update');
    if (!order) throw new CheckoutError('We could not find this order.', 404);
    if (order.status !== 'pending') throw new CheckoutError(order.status === 'cancelled' ? 'This order was cancelled.' : 'This order is already paid.');

    const [started] = await tx.select().from(payments).where(eq(payments.orderId, order.id));
    if (started) {
      const session = await stripe.checkout.sessions.retrieve(started.providerRef);
      if (session.status === 'complete') return { paid: session };
      if (session.status !== 'open') throw new CheckoutError('The time to pay for this order has ended. Please order again.');
      return { url: session.url };
    }
    if (!order.reservedUntil || order.reservedUntil < new Date()) throw new CheckoutError('The time to pay for this order has ended. Please order again.');

    const items = await tx.select().from(orderItems).where(eq(orderItems.orderId, order.id)).orderBy(asc(orderItems.id));
    const line = (name: string, amount: number, quantity: number) => ({
      quantity,
      price_data: { currency: order.currency.toLowerCase(), unit_amount: amount, product_data: { name } },
    });
    const orderPage = `${shopOrigin}/order/${publicId}`;
    const expiresAt = Math.floor(Date.now() / 1000) + PAY_MINUTES * 60;
    const session = await stripe.checkout.sessions.create({
      mode: 'payment',
      allowed_payment_method_types: ['card'],
      // Always charge in the order's own currency.
      adaptive_pricing: { enabled: false },
      customer_email: order.email,
      client_reference_id: publicId,
      line_items: [...items.map((item) => line(item.title, item.unitPrice, item.quantity)), ...(order.shipping ? [line('Shipping', order.shipping, 1)] : [])],
      success_url: `${orderPage}?from=payment`,
      cancel_url: orderPage,
      expires_at: expiresAt,
    });
    await tx.insert(payments).values({ orderId: order.id, providerRef: session.id, amount: order.total, currency: order.currency });
    // Hold the stock a little longer than the payment page stays open.
    await tx
      .update(orders)
      .set({ reservedUntil: new Date((expiresAt + 5 * 60) * 1000) })
      .where(eq(orders.id, order.id));
    return { url: session.url };
  });
  if (paid) {
    await settle(db, stripe, paid);
    throw new CheckoutError('This order is already paid.');
  }
  if (!url) throw new Error('Stripe sent no address for its payment page');
  return url;
}

// Records a finished payment. Stripe's message and the visitor's return can both arrive, in any order and more than once.
export async function settle(db: Db, stripe: Stripe, session: Stripe.Checkout.Session): Promise<void> {
  if (session.payment_status !== 'paid' || !session.client_reference_id) return;
  const publicId = session.client_reference_id;

  const needsRefund = await db.transaction(async (tx) => {
    const [order] = await tx.select().from(orders).where(eq(orders.publicId, publicId)).for('update');
    if (!order) throw new Error(`Payment ${session.id} is for an order that does not exist`);
    if (session.amount_total !== order.total || session.currency !== order.currency.toLowerCase()) {
      throw new Error(`Payment ${session.id} does not match the total of order ${publicId}`);
    }

    const [payment] = await tx
      .insert(payments)
      .values({ orderId: order.id, providerRef: session.id, amount: order.total, currency: order.currency })
      .onConflictDoUpdate({ target: payments.providerRef, set: { amount: order.total } })
      .returning();
    if (payment!.status !== 'pending') return false;
    // Paid after the order was cancelled, or paid twice: the money goes back.
    // The payment stays pending until the refund is made, so a failed refund is tried again.
    if (order.status !== 'pending') return true;
    await tx.update(payments).set({ status: 'succeeded' }).where(eq(payments.id, payment!.id));

    await tx.update(orders).set({ status: 'paid', reservedUntil: null }).where(eq(orders.id, order.id));
    // The held items are now sold and leave the shelf.
    const items = await tx.select().from(orderItems).where(eq(orderItems.orderId, order.id)).orderBy(asc(orderItems.variantId));
    for (const { variantId, quantity } of items) {
      if (variantId === null) continue;
      await tx
        .update(inventory)
        .set({ onHand: sql`${inventory.onHand} - ${quantity}`, reserved: sql`${inventory.reserved} - ${quantity}` })
        .where(eq(inventory.variantId, variantId));
      await tx.insert(stockMovements).values([
        { variantId, orderId: order.id, reason: 'release', quantity },
        { variantId, orderId: order.id, reason: 'sale', quantity: -quantity },
      ]);
    }
    return false;
  });

  if (needsRefund) {
    const intent = typeof session.payment_intent === 'string' ? session.payment_intent : session.payment_intent?.id;
    if (!intent) throw new Error(`Payment ${session.id} cannot be refunded without its payment id`);
    // The key makes a repeated request refund only once.
    await stripe.refunds.create({ payment_intent: intent }, { idempotencyKey: `refund-${session.id}` });
    await db.update(payments).set({ status: 'refunded' }).where(eq(payments.providerRef, session.id));
  }
}

// Asks Stripe whether an order was paid. Used when the visitor comes back, in case Stripe's own message is late.
export async function checkPayment(db: Db, stripe: Stripe, publicId: string): Promise<void> {
  const [payment] = await db
    .select({ providerRef: payments.providerRef })
    .from(payments)
    .innerJoin(orders, eq(orders.id, payments.orderId))
    .where(and(eq(orders.publicId, publicId), eq(payments.status, 'pending')));
  if (payment) await settle(db, stripe, await stripe.checkout.sessions.retrieve(payment.providerRef));
}

// Before unpaid orders are cancelled, records any that were paid after all.
// Returns the orders Stripe gave no answer about, so they are left alone for now.
export async function checkExpiredPayments(db: Db, stripe: Stripe): Promise<string[]> {
  const expired = await db
    .selectDistinct({ publicId: orders.publicId })
    .from(orders)
    .innerJoin(payments, eq(payments.orderId, orders.id))
    .where(and(eq(orders.status, 'pending'), lt(orders.reservedUntil, sql`now()`)));
  const unknown: string[] = [];
  for (const { publicId } of expired) {
    try {
      await checkPayment(db, stripe, publicId);
    } catch {
      unknown.push(publicId);
    }
  }
  return unknown;
}
