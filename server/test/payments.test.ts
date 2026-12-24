import { randomUUID } from 'node:crypto';
import { eq, sql } from 'drizzle-orm';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, inject, it } from 'vitest';
import { buildApp } from '../src/app.ts';
import { connect } from '../src/db/client.ts';
import { cartItems, carts, inventory, orderEvents, orders, payments, stockMovements } from '../src/db/schema.ts';
import { placeOrder, releaseExpiredOrders } from '../src/orders.ts';
import { checkExpiredPayments, connectStripe } from '../src/payments.ts';
import { startFakeStripe } from './fake-stripe.ts';

const { db, pool } = connect(inject('databaseUrl'));
const fake = await startFakeStripe();
const stripe = connectStripe('sk_test_fake', fake.url);
const webhookSecret = 'whsec_test';
const shopOrigin = 'http://localhost:5173';
let app: Awaited<ReturnType<typeof buildApp>>;
let variantId: number;

beforeAll(async () => {
  const { rows } = await db.execute<{ id: string }>(sql`SELECT id FROM product_variants WHERE sku = 'HEAVY-HOOPS-SMALL'`);
  variantId = Number(rows[0]!.id);
});
beforeEach(async () => {
  fake.state.down = false;
  await db.update(inventory).set({ onHand: 10, reserved: 0 }).where(eq(inventory.variantId, variantId));
  app = await buildApp({ db, shopOrigin, stripe, webhookSecret });
});
afterEach(() => app.close());
afterAll(async () => {
  await fake.stop();
  await pool.end();
});

const stock = async () => (await db.select({ onHand: inventory.onHand, reserved: inventory.reserved }).from(inventory).where(eq(inventory.variantId, variantId)))[0];
const post = async (url: string) => {
  const response = await app.inject({ method: 'POST', url });
  return { status: response.statusCode, body: response.json() };
};
const statusOf = async (publicId: string) => (await app.inject({ url: `/orders/${publicId}` })).json().status;
const paymentsOf = (publicId: string) =>
  db.select({ status: payments.status, ref: payments.providerRef, amount: payments.amount }).from(payments).innerJoin(orders, eq(orders.id, payments.orderId)).where(eq(orders.publicId, publicId));
const endHold = (publicId: string) => db.update(orders).set({ reservedUntil: sql`now() - interval '1 minute'` }).where(eq(orders.publicId, publicId));

// An order for 2 pairs of hoops, $144.
async function order() {
  const [cart] = await db.insert(carts).values({}).returning();
  await db.insert(cartItems).values({ cartId: cart!.id, variantId, quantity: 2 });
  const shipTo = { name: 'Test Shopper', address: '1 Test Street', city: 'Tokyo', postalCode: '121-0823', country: 'Japan', phone: '0300000000' };
  return placeOrder(db, cart!.id, { idempotencyKey: randomUUID(), email: 'shopper@example.com', shipTo });
}
async function orderWithPaymentPage() {
  const publicId = await order();
  expect((await post(`/orders/${publicId}/pay`)).status).toBe(200);
  const [payment] = await paymentsOf(publicId);
  return { publicId, session: fake.sessions.get(payment!.ref)! };
}
// Stripe's signed message.
function webhook(session: object, secret = webhookSecret) {
  const payload = JSON.stringify({ id: `evt_${randomUUID()}`, object: 'event', type: 'checkout.session.completed', data: { object: session } });
  const signature = stripe.webhooks.generateTestHeaderString({ payload, secret });
  return app.inject({ method: 'POST', url: '/webhooks/stripe', payload, headers: { 'content-type': 'application/json', 'stripe-signature': signature } });
}

describe('card payment', () => {
  it('opens a payment page for the exact total, and keeps the stock held while it is open', async () => {
    const { publicId, session } = await orderWithPaymentPage();
    expect(session).toMatchObject({ amount_total: 14400, currency: 'usd', client_reference_id: publicId });
    const [saved] = await db.select().from(orders).where(eq(orders.publicId, publicId));
    expect(saved!.reservedUntil!.getTime()).toBeGreaterThan(Number(session.expires_at) * 1000);
    expect(await statusOf(publicId)).toBe('pending');
  });

  it('gives the same page when the button is pressed twice', async () => {
    const publicId = await order();
    const [first, second] = await Promise.all([post(`/orders/${publicId}/pay`), post(`/orders/${publicId}/pay`)]);
    expect(first.body.url).toBe(second.body.url);
    expect(await paymentsOf(publicId)).toHaveLength(1);
  });

  it('marks the order paid when the visitor comes back, and takes the items off the shelf', async () => {
    const { publicId, session } = await orderWithPaymentPage();
    expect((await post(`/orders/${publicId}/check-payment`)).body.status).toBe('pending');
    fake.pay(session.id);
    expect((await post(`/orders/${publicId}/check-payment`)).body).toMatchObject({ status: 'paid', heldUntil: null });
    expect(await stock()).toEqual({ onHand: 8, reserved: 0 });
    expect((await paymentsOf(publicId))[0]).toMatchObject({ status: 'succeeded', amount: 14400 });
    expect((await post(`/orders/${publicId}/pay`)).body.error).toBe('This order is already paid.');
  });

  it('counts a payment once when the message and the visitor arrive together, and the message repeats', async () => {
    const { publicId, session } = await orderWithPaymentPage();
    fake.pay(session.id);
    await Promise.all([webhook(session), webhook(session), post(`/orders/${publicId}/check-payment`)]);
    expect((await webhook(session)).statusCode).toBe(200);
    expect(await statusOf(publicId)).toBe('paid');
    expect(await stock()).toEqual({ onHand: 8, reserved: 0 });

    const [saved] = await db.select().from(orders).where(eq(orders.publicId, publicId));
    expect(await db.select().from(orderEvents).where(eq(orderEvents.orderId, saved!.id))).toHaveLength(1);
    const moves = await db.select().from(stockMovements).where(eq(stockMovements.orderId, saved!.id));
    expect(moves.map((move) => [move.reason, move.quantity])).toEqual([['reserve', -2], ['release', 2], ['sale', -2]]);
    expect(fake.refunds.has(`refund-${session.id}`)).toBe(false);
  });

  it('refuses a message that Stripe did not sign', async () => {
    const { publicId, session } = await orderWithPaymentPage();
    const forged = { ...session, payment_status: 'paid' };
    expect((await webhook(forged, 'whsec_wrong')).statusCode).toBe(400);
    expect((await app.inject({ method: 'POST', url: '/webhooks/stripe', payload: { type: 'checkout.session.completed', data: { object: forged } } })).statusCode).toBe(400);
    expect(await statusOf(publicId)).toBe('pending');
  });

  it('does not accept a payment for another amount', async () => {
    const { publicId, session } = await orderWithPaymentPage();
    expect((await webhook({ ...session, payment_status: 'paid', amount_total: 1 })).statusCode).toBe(500);
    expect(await statusOf(publicId)).toBe('pending');
  });

  it('gives the money back, once, when the order was cancelled before the payment arrived', async () => {
    const { publicId, session } = await orderWithPaymentPage();
    await endHold(publicId);
    await releaseExpiredOrders(db);
    expect(await statusOf(publicId)).toBe('cancelled');

    fake.pay(session.id);
    // The first try to refund fails, so Stripe sends the message again.
    fake.state.down = true;
    expect((await webhook(session)).statusCode).toBe(500);
    fake.state.down = false;
    expect((await webhook(session)).statusCode).toBe(200);
    expect((await webhook(session)).statusCode).toBe(200);
    expect(fake.refunds.get(`refund-${session.id}`)).toBe(session.payment_intent);
    expect((await paymentsOf(publicId))[0]!.status).toBe('refunded');
    expect(await statusOf(publicId)).toBe('cancelled');
    expect(await stock()).toEqual({ onHand: 10, reserved: 0 });
  });

  it('keeps an order that was paid, even if every message was lost', async () => {
    const { publicId, session } = await orderWithPaymentPage();
    fake.pay(session.id);
    await endHold(publicId);
    // While Stripe does not answer, nothing is cancelled.
    fake.state.down = true;
    const unknown = await checkExpiredPayments(db, stripe);
    expect(unknown).toEqual([publicId]);
    expect(await releaseExpiredOrders(db, unknown)).toBe(0);
    fake.state.down = false;
    expect(await checkExpiredPayments(db, stripe)).toEqual([]);
    expect(await statusOf(publicId)).toBe('paid');
  });

  it('keeps the order when Stripe does not answer, and says so', async () => {
    const publicId = await order();
    fake.state.down = true;
    const answer = await post(`/orders/${publicId}/pay`);
    expect(answer).toMatchObject({ status: 502, body: { error: expect.stringContaining('Your order is saved') } });
    fake.state.down = false;
    expect((await post(`/orders/${publicId}/pay`)).status).toBe(200);
  });

  it('refuses to pay for an unknown, cancelled or closed order', async () => {
    expect((await post(`/orders/${randomUUID()}/pay`)).status).toBe(404);
    const late = await order();
    await endHold(late);
    expect((await post(`/orders/${late}/pay`)).body.error).toContain('The time to pay');
    await releaseExpiredOrders(db);
    expect((await post(`/orders/${late}/pay`)).body.error).toBe('This order was cancelled.');

    const { publicId, session } = await orderWithPaymentPage();
    session.status = 'expired';
    expect((await post(`/orders/${publicId}/pay`)).body.error).toContain('The time to pay');
  });

  it('is off without a key', async () => {
    const publicId = await order();
    expect((await app.inject({ url: '/payments' })).json()).toEqual({ enabled: true });
    const without = await buildApp({ db, shopOrigin });
    expect((await without.inject({ url: '/payments' })).json()).toEqual({ enabled: false });
    expect((await without.inject({ method: 'POST', url: `/orders/${publicId}/pay` })).statusCode).toBe(404);
    await without.close();
  });
});
