import { defineConfig, devices } from '@playwright/test';

// Starts the shop, the server and a stand-in for Stripe, then shops like a customer on a computer and on a phone.
// The ports differ from `npm run dev`, so both can run at once and your own Stripe key is never used.
const shop = 'http://localhost:5174';
const server = 'http://localhost:4100';
const payments = 'http://localhost:4242';

export default defineConfig({
  testDir: 'test',
  // Both sizes use one database.
  workers: 1,
  use: { baseURL: shop },
  projects: [
    { name: 'computer', use: devices['Desktop Chrome'] },
    { name: 'phone', use: devices['Pixel 7'] },
  ],
  webServer: [
    { command: 'node test/fake-stripe.ts', cwd: 'server', port: 4242, env: { PORT: '4242' } },
    {
      command: 'npm start',
      cwd: 'server',
      url: `${server}/products`,
      env: { PORT: '4100', SHOP_ORIGIN: shop, STRIPE_SECRET_KEY: 'sk_test_stand_in', STRIPE_API_URL: payments },
    },
    { command: 'npm run dev -- --port 5174 --strictPort', url: shop, env: { API_URL: server } },
  ],
});
