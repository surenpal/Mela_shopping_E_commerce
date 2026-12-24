import { randomUUID } from 'node:crypto';
import { eq, sql } from 'drizzle-orm';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, inject, it } from 'vitest';
import { buildApp } from '../src/app.ts';
import { connect } from '../src/db/client.ts';
import { cartItems, carts, contactMessages, inventory, orderItems, orders, stockMovements, subscribers } from '../src/db/schema.ts';
import { placeOrder, releaseExpiredOrders } from '../src/orders.ts';

const { db, pool } = connect(inject('databaseUrl'));
let app: Awaited<ReturnType<typeof buildApp>>;
let variants: Record<string, number>;

const shipTo = { name: 'Test Shopper', address: '1 Test Street', city: 'Tokyo', postalCode: '121-0823', country: 'Japan', phone: '0300000000' };
const email = 'shopper@example.com';

beforeAll(async () => {
  const { rows } = await db.execute<{ sku: string; id: string }>(sql`SELECT sku, id FROM product_variants`);
  variants = Object.fromEntries(rows.map((row) => [row.sku, Number(row.id)]));
});
beforeEach(async () => {
  // A new app per test starts with fresh rate limits.
  app = await buildApp({ db, shopOrigin: 'http://localhost:5173', requestsPerMinute: 10_000 });
});
afterEach(() => app.close());
afterAll(() => pool.end());

// A visitor who keeps cookies, like a browser.
function visitor() {
  let cookie = '';
  const send = async (method: 'GET' | 'PUT' | 'POST', url: string, payload?: object) => {
    const response = await app.inject({ method, url, payload, headers: cookie ? { cookie } : {} });
    const set = response.cookies[0];
    if (set) cookie = `${set.name}=${set.value}`;
    return { status: response.statusCode, body: response.json(), cookie: set };
  };
  return {
    cart: () => send('GET', '/cart'),
    put: (sku: string, quantity: number) => send('PUT', `/cart/items/${variants[sku]}`, { quantity }),
    checkout: (idempotencyKey: string = randomUUID()) => send('POST', '/checkout', { idempotencyKey, email, shipTo }),
    send,
  };
}
const stock = async (sku: string) => (await db.select().from(inventory).where(eq(inventory.variantId, variants[sku]!)))[0]!;

describe('cart', () => {
  it('is empty for a new visitor, and sets no cookie', async () => {
    const { status, body, cookie } = await visitor().cart();
    expect(status).toBe(200);
    expect(body).toMatchObject({ items: [], subtotal: 0, shipping: 0, total: 0 });
    expect(cookie).toBeUndefined();
  });

  it('remembers what a visitor added, and shows it to nobody else', async () => {
    const shopper = visitor();
    const { cookie } = await shopper.put('BIG-TALK-LIPSTICK-SATIN', 1);
    expect(cookie).toMatchObject({ httpOnly: true, sameSite: 'Lax' });
    const { body } = await shopper.cart();
    expect(body.items).toMatchObject([{ title: 'Big Talk lipstick', options: { finish: 'Satin' }, quantity: 1, price: 2400, image: '/products/lip.webp' }]);
    expect((await visitor().cart()).body.items).toEqual([]);
  });

  it('charges shipping below $50 and none from $50', async () => {
    const shopper = visitor();
    expect((await shopper.put('BIG-TALK-LIPSTICK-SATIN', 2)).body).toMatchObject({ subtotal: 4800, shipping: 600, total: 5400 });
    expect((await shopper.put('BIG-TALK-LIPSTICK-SATIN', 3)).body).toMatchObject({ subtotal: 7200, shipping: 0, total: 7200 });
  });

  it('changes and removes an item', async () => {
    const shopper = visitor();
    await shopper.put('BIG-TALK-LIPSTICK-SATIN', 1);
    expect((await shopper.put('BIG-TALK-LIPSTICK-SATIN', 4)).body.items).toMatchObject([{ quantity: 4 }]);
    expect((await shopper.put('BIG-TALK-LIPSTICK-SATIN', 0)).body.items).toEqual([]);
  });

  it('refuses more than there is, a sold-out option and an unknown product', async () => {
    const shopper = visitor();
    expect(await shopper.put('AMBER-ROAD-PERFUME-50-ML', 4)).toMatchObject({ status: 409, body: { error: 'Only 3 left.' } });
    expect(await shopper.put('AMBER-ROAD-PERFUME-100-ML', 1)).toMatchObject({ status: 409, body: { error: 'This one is sold out.' } });
    expect((await shopper.send('PUT', '/cart/items/999999', { quantity: 1 })).status).toBe(404);
    expect((await shopper.send('PUT', `/cart/items/${variants['BIG-TALK-LIPSTICK-SATIN']}`, { quantity: -1 })).status).toBe(400);
  });

  it('ignores a cookie that is not a cart id', async () => {
    const response = await app.inject({ url: '/cart', headers: { cookie: "mela_cart=' OR 1=1" } });
    expect(response.statusCode).toBe(200);
    expect(response.json().items).toEqual([]);
  });
});

describe('checkout', () => {
  it('saves the order, holds the stock and empties the cart', async () => {
    const shopper = visitor();
    const before = await stock('MONOLITH-SPEAKER-JAPAN');
    await shopper.put('MONOLITH-SPEAKER-JAPAN', 2);
    const { status, body } = await shopper.checkout();
    expect(status).toBe(201);
    expect(await stock('MONOLITH-SPEAKER-JAPAN')).toEqual({ ...before, reserved: before.reserved + 2 });
    expect((await shopper.cart()).body.items).toEqual([]);

    const order = await shopper.send('GET', `/orders/${body.publicId}`);
    expect(order.body).toMatchObject({
      status: 'pending',
      subtotal: 84000,
      shipping: 0,
      total: 84000,
      items: [{ title: 'Monolith speaker, Japan', unitPrice: 42000, quantity: 2 }],
    });
    // Anyone with the link sees the order, but not who it is for.
    expect(JSON.stringify(order.body)).not.toContain(email);
    expect(JSON.stringify(order.body)).not.toContain(shipTo.address);
  });

  it('makes one order when the button is pressed twice', async () => {
    const shopper = visitor();
    await shopper.put('HEAVY-HOOPS-LARGE', 1);
    const before = await stock('HEAVY-HOOPS-LARGE');
    const key = randomUUID();
    const [first, second] = await Promise.all([shopper.checkout(key), shopper.checkout(key)]);
    expect([first.status, second.status]).toEqual([201, 201]);
    expect(second.body.publicId).toBe(first.body.publicId);
    expect((await stock('HEAVY-HOOPS-LARGE')).reserved).toBe(before.reserved + 1);
  });

  it('refuses an empty cart and a form with missing answers', async () => {
    expect(await visitor().checkout()).toMatchObject({ status: 409, body: { error: 'Your cart is empty.' } });
    const shopper = visitor();
    await shopper.put('HEAVY-HOOPS-LARGE', 1);
    const noCity = { idempotencyKey: randomUUID(), email, shipTo: { ...shipTo, city: ' ' } };
    expect((await shopper.send('POST', '/checkout', noCity)).status).toBe(400);
    expect((await shopper.cart()).body.items).toHaveLength(1);
  });

  it('saves nothing when one item sold out after it was added', async () => {
    const shopper = visitor();
    await shopper.put('AFTER-EIGHT-WATCH-LONG', 1);
    await shopper.put('CLEAR-DAY-HELMET-L', 1);
    const other = visitor();
    await other.put('CLEAR-DAY-HELMET-L', 1);
    expect((await other.checkout()).status).toBe(201);

    const watch = await stock('AFTER-EIGHT-WATCH-LONG');
    const { status, body } = await shopper.checkout();
    expect(status).toBe(409);
    expect(body.error).toContain('Clear Day helmet, L');
    expect(await stock('AFTER-EIGHT-WATCH-LONG')).toEqual(watch);
    expect((await shopper.cart()).body.items).toHaveLength(2);
  });

  it('sells exactly 10 of 10 when 60 people buy at once', async () => {
    const variantId = variants['CLEAR-DAY-HELMET-XL']!;
    await db.update(inventory).set({ onHand: 10, reserved: 0 }).where(eq(inventory.variantId, variantId));
    const buyers = await db.insert(carts).values(Array.from({ length: 60 }, () => ({}))).returning();
    await db.insert(cartItems).values(buyers.map(({ id }) => ({ cartId: id, variantId, quantity: 1 })));

    const results = await Promise.allSettled(buyers.map(({ id }) => placeOrder(db, id, { idempotencyKey: randomUUID(), email, shipTo })));
    expect(results.filter((result) => result.status === 'fulfilled')).toHaveLength(10);
    expect(await stock('CLEAR-DAY-HELMET-XL')).toMatchObject({ onHand: 10, reserved: 10 });
  });

  it('cancels an unpaid order after its hold ends, once, and puts the stock back', async () => {
    const shopper = visitor();
    const before = await stock('EMBRACE-LOUNGE-CHAIR-LINEN');
    await shopper.put('EMBRACE-LOUNGE-CHAIR-LINEN', 1);
    const { publicId } = (await shopper.checkout()).body;
    expect(await releaseExpiredOrders(db)).toBe(0);

    await db.update(orders).set({ reservedUntil: sql`now() - interval '1 minute'` }).where(eq(orders.publicId, publicId));
    expect(await releaseExpiredOrders(db)).toBe(1);
    expect(await releaseExpiredOrders(db)).toBe(0);
    expect((await shopper.send('GET', `/orders/${publicId}`)).body.status).toBe('cancelled');
    expect(await stock('EMBRACE-LOUNGE-CHAIR-LINEN')).toEqual(before);

    const moves = await db.select().from(stockMovements).where(eq(stockMovements.variantId, variants['EMBRACE-LOUNGE-CHAIR-LINEN']!));
    expect(moves.map((move) => [move.reason, move.quantity])).toEqual([['reserve', -1], ['release', 1]]);
  });

  it('keeps the price an order was placed at', async () => {
    const shopper = visitor();
    await shopper.put('MOONLIGHT-LAMP-2-M', 1);
    const { publicId } = (await shopper.checkout()).body;
    const [order] = await db.select().from(orders).where(eq(orders.publicId, publicId));
    await db.execute(sql`UPDATE product_variants SET price = 1 WHERE sku = 'MOONLIGHT-LAMP-2-M'`);
    try {
      const [item] = await db.select().from(orderItems).where(eq(orderItems.orderId, order!.id));
      expect(item!.unitPrice).toBe(11800);
    } finally {
      await db.execute(sql`UPDATE product_variants SET price = 11800 WHERE sku = 'MOONLIGHT-LAMP-2-M'`);
    }
  });

  it('answers 404 for an order that does not exist', async () => {
    expect((await visitor().send('GET', `/orders/${randomUUID()}`)).status).toBe(404);
  });
});

describe('messages', () => {
  it('saves a contact message', async () => {
    const message = { name: 'Test Shopper', email, message: 'Do you ship to Osaka?' };
    expect((await visitor().send('POST', '/messages', message)).status).toBe(201);
    expect(await db.select().from(contactMessages)).toMatchObject([{ name: 'Test Shopper', body: 'Do you ship to Osaka?' }]);
  });

  it('keeps one newsletter row per address', async () => {
    for (const address of ['news@example.com', 'NEWS@example.com']) {
      expect((await visitor().send('POST', '/subscribers', { email: address })).status).toBe(201);
    }
    expect(await db.select().from(subscribers)).toHaveLength(1);
    expect((await visitor().send('POST', '/subscribers', { email: 'nope' })).status).toBe(400);
  });

  it('slows down someone who sends many messages', async () => {
    const codes = [];
    for (let i = 0; i < 6; i += 1) codes.push((await visitor().send('POST', '/subscribers', { email })).status);
    expect(codes).toEqual([201, 201, 201, 201, 201, 429]);
  });
});
