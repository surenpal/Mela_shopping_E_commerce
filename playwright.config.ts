import { defineConfig, devices } from '@playwright/test';

// Starts the server and the shop, then shops like a customer on a computer and on a phone.
export default defineConfig({
  testDir: 'test',
  // Both sizes use one database.
  workers: 1,
  use: { baseURL: 'http://localhost:5173' },
  projects: [
    { name: 'computer', use: devices['Desktop Chrome'] },
    { name: 'phone', use: devices['Pixel 7'] },
  ],
  webServer: [
    { command: 'npm start', cwd: 'server', url: 'http://localhost:4000/products', reuseExistingServer: true },
    { command: 'npm run dev', url: 'http://localhost:5173', reuseExistingServer: true },
  ],
});
