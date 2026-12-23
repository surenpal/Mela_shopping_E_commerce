import { buildApp } from './app.ts';
import { connect } from './db/client.ts';
import { env } from './env.ts';

const { db, pool } = connect(env.DATABASE_URL);
const app = await buildApp({ db, shopOrigin: env.SHOP_ORIGIN, logger: true });
app.addHook('onClose', () => pool.end());

// Finish open requests before stopping.
for (const signal of ['SIGINT', 'SIGTERM'] as const) process.once(signal, () => void app.close());

await app.listen({ port: env.PORT, host: '0.0.0.0' });
