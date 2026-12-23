import { z } from 'zod';

const Env = z.object({
  DATABASE_URL: z.url(),
  PORT: z.coerce.number().int().default(4000),
  SHOP_ORIGIN: z.url().default('http://localhost:5173'),
});

// Stops the server at start-up with a clear message if a setting is missing.
export const env = Env.parse(process.env);
