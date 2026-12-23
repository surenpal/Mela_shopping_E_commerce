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
| `GET /health` | Whether the API can reach the database |

`GET /products` accepts `q`, `category`, `minPrice`, `maxPrice`, `sort` (`newest`, `price-asc`, `price-desc`, `name`), `page` and `perPage` (at most 48). The search also finds misspelled names.

Prices are whole numbers in cents: `4800` is $48.00.

## Change the database

Add a new numbered file to `migrations/`, such as `0002_add_reviews.sql`, and run `npm run db:migrate`. Never edit a file that has already run. If the API reads the new columns, add them to `src/db/schema.ts` too.

## Tests

```sh
npm test
npm run typecheck
```

The tests create their own temporary database and remove it afterwards. Set `TEST_DATABASE_URL` to use a PostgreSQL server other than the one from Docker.
