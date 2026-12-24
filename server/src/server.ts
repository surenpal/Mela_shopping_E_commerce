import { buildApp } from './app.ts';
import { connect } from './db/client.ts';
import { env } from './env.ts';
import { releaseExpiredOrders } from './orders.ts';
import { checkExpiredPayments, connectStripe } from './payments.ts';

const { db, pool } = connect(env.DATABASE_URL);
const stripe = env.STRIPE_SECRET_KEY ? connectStripe(env.STRIPE_SECRET_KEY, env.STRIPE_API_URL) : undefined;
const app = await buildApp({ db, shopOrigin: env.SHOP_ORIGIN, stripe, webhookSecret: env.STRIPE_WEBHOOK_SECRET, trustProxy: env.TRUST_PROXY, logger: true });
app.log.info(stripe ? 'Card payment is on, in test mode' : 'Card payment is off: STRIPE_SECRET_KEY is not set');

// Every minute, put back the stock of orders that nobody paid for in time.
async function releaseExpired() {
  const unknown = stripe ? await checkExpiredPayments(db, stripe) : [];
  if (unknown.length) app.log.warn({ orders: unknown }, 'Stripe did not answer about these orders, so they are kept for now');
  await releaseExpiredOrders(db, unknown);
}
const cleanup = setInterval(() => {
  releaseExpired().catch((error: unknown) => app.log.error(error, 'Could not release expired orders'));
}, 60_000);

app.addHook('onClose', async () => {
  clearInterval(cleanup);
  await pool.end();
});

// Finish open requests before stopping.
for (const signal of ['SIGINT', 'SIGTERM'] as const) process.once(signal, () => void app.close());

await app.listen({ port: env.PORT, host: '0.0.0.0' });
