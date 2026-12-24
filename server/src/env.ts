import { z } from 'zod';

// An empty line in .env counts as not set.
const optional = <T extends z.ZodType>(type: T) => z.preprocess((value) => value || undefined, type.optional());

const Env = z.object({
  DATABASE_URL: z.url(),
  PORT: z.coerce.number().int().default(4000),
  SHOP_ORIGIN: z.url().default('http://localhost:5173'),
  // Set to true behind a host such as Render, so request limits count visitors and not the host's own address.
  TRUST_PROXY: z.stringbool().default(false),
  // Only test keys for now, so nobody can be charged by accident. Empty means that card payment is off.
  STRIPE_SECRET_KEY: optional(z.string().regex(/^(sk|rk)_test_/, 'Use a test key. It starts with sk_test_.')),
  STRIPE_WEBHOOK_SECRET: optional(z.string().startsWith('whsec_')),
  // Only for our own tests, which use a stand-in for Stripe.
  STRIPE_API_URL: optional(z.url()),
});

// Stops the server at start-up with a clear message if a setting is missing.
export const env = Env.parse(process.env);
