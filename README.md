# Mela

An online store. The shop is React and Tailwind CSS in `src/`. The backend is a PostgreSQL database and an HTTP API in [`server/`](server/README.md). Both are TypeScript, and the shop uses the server's own types, so a change on one side that breaks the other fails the type check.

## Start it on your computer

You need Node 22.18 or newer, and Docker for the database.

```sh
npm install
cd server
npm install
cp .env.example .env
docker compose up -d     # starts PostgreSQL
npm run db:migrate       # creates the tables
npm run db:seed          # adds 12 sample products
npm run dev              # the API, http://localhost:4000
```

Then in a second terminal, in the main folder:

```sh
npm run dev              # the shop, http://localhost:5173
```

## Where things are

| Folder | What is in it |
| --- | --- |
| `src/index.css` | Colors, lettering and shared button styles |
| `src/pages/` | One file per page |
| `src/components/` | Header, search, product card, cart and other shared parts |
| `src/api/` | Every call to the server |
| `test/` | Tests that shop like a customer, on a computer and a phone |

To feature other products on the home page, edit the lists at the top of `src/pages/Home.tsx`.

## Tests

```sh
npm run typecheck
npm run lint
npm test                 # needs the database; the first time, run: npx playwright install chromium
```

The tests place real orders in your local database. They use a stand-in for Stripe, so they need no Stripe account.

## Card payment, in test mode

Visitors pay on Stripe's own page, so card numbers never reach this shop. Only test keys are accepted, so nobody can be charged.

1. Create a free account at [stripe.com](https://dashboard.stripe.com/register). You do not need to add your bank or business details for testing.
2. Open a sandbox and copy its secret key from [API keys](https://dashboard.stripe.com/apikeys). It starts with `sk_test_`.
3. Paste it into `server/.env` after `STRIPE_SECRET_KEY=` and start the server again. Never put the key in the code or in a chat.

| Test card | What happens |
| --- | --- |
| `4242 4242 4242 4242` | The payment works |
| `4000 0000 0000 0002` | The card is declined |
| `4000 0000 0000 3220` | The bank asks the visitor to confirm |

Use any future date and any three digits for the CVC. Without a key, the shop still saves orders and says that payment is off.

An order that is not paid in time is cancelled and its stock returns. A payment that arrives after that is refunded.

## Put it online

The shop stays on Vercel. The server can run on [Render](https://render.com) and the database on [Neon](https://neon.com). Both have a free plan that needs no card. The free server sleeps after 15 quiet minutes, and the next visitor waits about a minute. Vercel's free plan does not allow commercial use, so a store that really sells needs a paid plan or another host.

1. In Neon, create a project in Singapore. Copy the connection string with **connection pooling switched off**: the search needs a direct connection.
2. In Render, choose **New > Blueprint** and pick this repository. It reads `render.yaml` and asks for:
   - `DATABASE_URL`: the string from Neon
   - `SHOP_ORIGIN`: the address of the shop, such as `https://mela-shopping-e-commerce.vercel.app`, with no `/` at the end
   - `STRIPE_SECRET_KEY`: your test key
3. In Stripe, add a webhook for `checkout.session.completed` that sends to `https://<your server>/webhooks/stripe`. Copy its signing secret and add it in Render, under **Environment**, as `STRIPE_WEBHOOK_SECRET`.
4. In `vercel.json`, add this as the first entry of `rewrites`:

   ```json
   { "source": "/api/:path*", "destination": "https://<your server>/:path*" }
   ```

Until step 4 is live, the shop opens but shows no products.
