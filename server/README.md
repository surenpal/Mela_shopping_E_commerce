# Mela API

The backend of the shop: a PostgreSQL database and an HTTP API written in TypeScript with Fastify.

## Start it on your computer

You need Node 22.18 or newer, and Docker for the database.

```sh
cd server
npm install
cp .env.example .env
docker compose up -d     # starts PostgreSQL
npm run db:migrate       # creates the tables
npm run db:seed          # adds 12 sample products
npm run dev              # http://localhost:4000
```

## What the API answers

| Address | Result |
| --- | --- |
| `GET /categories` | Every category, with its number of products |
| `GET /products` | A page of products |
| `GET /products/:slug` | One product with its pictures, options and stock |
| `GET /cart` | The visitor's cart, with shipping and total |
| `PUT /cart/items/:variantId` | Sets how many of one item are in the cart; `0` removes it |
| `POST /checkout` | Turns the cart into an order and holds the stock for 30 minutes |
| `GET /orders/:publicId` | One order and its status |
| `GET /payments` | Whether card payment is on |
| `POST /orders/:publicId/pay` | Opens Stripe's payment page for an order and returns its address |
| `POST /orders/:publicId/check-payment` | Asks Stripe whether the order was paid, and returns the order |
| `POST /webhooks/stripe` | Stripe's own signed message about a payment |
| `POST /messages` | Saves a message from the contact page |
| `POST /subscribers` | Saves an address for the newsletter |
| `GET /health` | Whether the API can reach the database |

`GET /products` accepts `q`, `category`, `minPrice`, `maxPrice`, `sort` (`newest`, `price-asc`, `price-desc`, `name`), `inStock`, `page` and `perPage` (at most 48). The search also finds misspelled names.

A cookie remembers which cart belongs to the visitor. The browser never sends prices: the server reads them from the database.

Prices are whole numbers in cents: `4800` is $48.00.

## Change the database

Add a new numbered file to `migrations/`, such as `0003_add_reviews.sql`, and run `npm run db:migrate`. Never edit a file that has already run. If the API reads the new columns, add them to `src/db/schema.ts` too.

To start again with an empty local database, run `docker compose down -v`. This deletes everything in it.

## Tests

```sh
npm test
npm run typecheck
```

The tests create their own temporary database and remove it afterwards. Set `TEST_DATABASE_URL` to use a PostgreSQL server other than the one from Docker.
