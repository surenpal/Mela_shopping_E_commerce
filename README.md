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

The tests place real orders in your local database. Orders give their stock back after 30 minutes.

## Put it online

The shop asks for its data at `/api` on its own address. Whoever hosts the shop must forward `/api/…` to the server without the `/api` part, as `vite.config.js` does on your computer. Without a running server and database, the shop opens but shows no products.

## Not connected yet

Card payment. Checkout saves the order and holds the items for 30 minutes, then the order is cancelled and the stock returns. Nothing is charged.
