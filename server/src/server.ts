import { buildApp } from './app.ts';
import { connect } from './db/client.ts';
import { env } from './env.ts';
import { releaseExpiredOrders } from './orders.ts';

const { db, pool } = connect(env.DATABASE_URL);
const app = await buildApp({ db, shopOrigin: env.SHOP_ORIGIN, logger: true });

// Every minute, put back the stock of orders that nobody paid for in time.
const cleanup = setInterval(() => {
  releaseExpiredOrders(db).catch((error: unknown) => app.log.error(error, 'Could not release expired orders'));
}, 60_000);

app.addHook('onClose', async () => {
  clearInterval(cleanup);
  await pool.end();
});

// Finish open requests before stopping.
for (const signal of ['SIGINT', 'SIGTERM'] as const) process.once(signal, () => void app.close());

await app.listen({ port: env.PORT, host: '0.0.0.0' });
