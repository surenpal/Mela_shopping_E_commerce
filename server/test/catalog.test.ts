import { eq, inArray } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { buildApp } from '../src/app.ts';
import { connect } from '../src/db/client.ts';
import { migrate } from '../src/db/migrate.ts';
import { sampleProducts } from '../src/db/sample-data.ts';
import { inventory, products } from '../src/db/schema.ts';
import { seed } from '../src/db/seed.ts';

const databaseUrl = inject('databaseUrl');
const { db, pool } = connect(databaseUrl);
let app: Awaited<ReturnType<typeof buildApp>>;

beforeAll(async () => {
  app = await buildApp({ db, shopOrigin: 'http://localhost:5173', requestsPerMinute: 10_000 });
});
afterAll(async () => {
  await app.close();
  await pool.end();
});

const get = async (url: string) => {
  const response = await app.inject({ url });
  return { status: response.statusCode, body: response.json() };
};
const titles = (body: { items: { title: string }[] }) => body.items.map((item) => item.title);

describe('database', () => {
  it('can migrate and seed twice without changing anything', async () => {
    expect(await migrate(databaseUrl)).toEqual([]);
    expect(await seed(db)).toBe(0);
    expect((await get('/products')).body.total).toBe(sampleProducts.length);
  });
});

describe('GET /products', () => {
  it('returns product cards with whole-number prices', async () => {
    const { status, body } = await get('/products?category=beauty&sort=price-asc');
    expect(status).toBe(200);
    expect(body.items[0]).toMatchObject({
      slug: 'big-talk-lipstick',
      title: 'Big Talk lipstick',
      category: 'Beauty',
      priceFrom: 2400,
      currency: 'USD',
      inStock: true,
      tint: '#F5DCD8',
      variants: [
        { options: { finish: 'Satin' }, price: 2400, available: 22 },
        { options: { finish: 'Matte' }, price: 2400, available: 9 },
        { options: { finish: 'Gloss' }, price: 2400, available: 2 },
      ],
      image: { url: '/products/lip.webp', alt: 'Open lipstick with its cap beside it' },
    });
  });

  it('finds a product when its name is misspelled', async () => {
    expect(titles((await get('/products?q=lipstik')).body)).toEqual(['Big Talk lipstick']);
  });

  it('finds words in the description', async () => {
    expect(titles((await get('/products?q=amber')).body)).toContain('Amber Road perfume');
  });

  it('returns an empty list when nothing matches', async () => {
    expect((await get('/products?q=zzzzqqq')).body).toMatchObject({ items: [], total: 0 });
  });

  it('treats special characters in a search as plain text', async () => {
    const { status, body } = await get(`/products?q=${encodeURIComponent("'; DROP TABLE products; --")}`);
    expect(status).toBe(200);
    expect(body.total).toBe(0);
  });

  it('filters by price, including both ends', async () => {
    const { body } = await get('/products?minPrice=2400&maxPrice=4800');
    const prices = body.items.map((item: { priceFrom: number }) => item.priceFrom);
    expect(prices).toContain(2400);
    expect(prices).toContain(4800);
    expect(prices.every((price: number) => price >= 2400 && price <= 4800)).toBe(true);
  });

  it('can leave out products that are sold out', async () => {
    const beauty = async (query = '') => titles((await get(`/products?category=beauty${query}`)).body);
    const { variants } = (await get('/products/amber-road-perfume')).body;
    const ids = variants.map((variant: { id: number }) => variant.id);
    const before = await db.select().from(inventory).where(inArray(inventory.variantId, ids));
    await db.update(inventory).set({ onHand: 0 }).where(inArray(inventory.variantId, ids));
    try {
      expect(await beauty()).toHaveLength(2);
      expect(await beauty('&inStock=true')).toEqual(['Big Talk lipstick']);
    } finally {
      for (const row of before) await db.update(inventory).set({ onHand: row.onHand }).where(eq(inventory.variantId, row.variantId));
    }
  });

  it('sorts by price in both directions', async () => {
    const prices = async (sort: string) =>
      (await get(`/products?sort=${sort}`)).body.items.map((item: { priceFrom: number }) => item.priceFrom);
    const up = await prices('price-asc');
    expect(up).toEqual([...up].sort((a, b) => a - b));
    expect(await prices('price-desc')).toEqual([...up].reverse());
  });

  it('shows every product exactly once across pages', async () => {
    const seen: string[] = [];
    for (let page = 1; page <= 3; page += 1) {
      const { body } = await get(`/products?perPage=5&page=${page}`);
      expect(body.total).toBe(sampleProducts.length);
      seen.push(...titles(body));
    }
    expect(seen.sort()).toEqual(sampleProducts.map((item) => item.title).sort());
  });

  it.each(['page=0', 'perPage=1000', 'sort=random', 'minPrice=-1', 'minPrice=abc'])('refuses %s', async (query) => {
    const { status, body } = await get(`/products?${query}`);
    expect(status).toBe(400);
    expect(body.error).toBeTypeOf('string');
  });
});

describe('GET /products/:slug', () => {
  it('returns every option with what is left to buy', async () => {
    const { status, body } = await get('/products/amber-road-perfume');
    expect(status).toBe(200);
    expect(body.category).toEqual({ slug: 'beauty', name: 'Beauty' });
    expect(body.variants.map((v: { options: object; available: number }) => [v.options, v.available])).toEqual([
      [{ size: '30 ml' }, 14],
      [{ size: '50 ml' }, 3],
      [{ size: '100 ml' }, 0],
    ]);
  });

  it('returns the facts shown on the product page', async () => {
    const { body } = await get('/products/amber-road-perfume');
    expect(body.details).toContainEqual({ label: 'Weight', value: '310 g' });
  });

  it('answers 404 for an unknown product', async () => {
    expect((await get('/products/nothing-here')).status).toBe(404);
  });

  it('hides a product that is not published', async () => {
    const slug = 'amber-road-perfume';
    await db.update(products).set({ isPublished: false }).where(eq(products.slug, slug));
    try {
      expect((await get(`/products/${slug}`)).status).toBe(404);
      expect((await get('/products')).body.total).toBe(sampleProducts.length - 1);
      const beauty = (await get('/categories')).body.find((c: { slug: string }) => c.slug === 'beauty');
      expect(beauty.products).toBe(sampleProducts.filter((p) => p.category === 'beauty').length - 1);
    } finally {
      await db.update(products).set({ isPublished: true }).where(eq(products.slug, slug));
    }
  });
});

describe('server', () => {
  it('reports that it is healthy', async () => {
    expect(await get('/health')).toEqual({ status: 200, body: { status: 'ok' } });
  });

  it('allows the shop, and only the shop, to call it from a browser', async () => {
    const response = await app.inject({ url: '/products', headers: { origin: 'https://other.example' } });
    expect(response.headers['access-control-allow-origin']).toBe('http://localhost:5173');
  });

  it('slows down a visitor who sends too many requests', async () => {
    const strict = await buildApp({ db, shopOrigin: 'http://localhost:5173', requestsPerMinute: 2 });
    const codes = [];
    for (let i = 0; i < 3; i += 1) codes.push((await strict.inject('/categories')).statusCode);
    await strict.close();
    expect(codes).toEqual([200, 200, 429]);
  });

  it('hides internal details when something breaks', async () => {
    const broken = connect('postgres://nobody:secret@127.0.0.1:1/none');
    const offline = await buildApp({ db: broken.db, shopOrigin: 'http://localhost:5173' });
    const response = await offline.inject('/products');
    await offline.close();
    await broken.pool.end();
    expect(response.statusCode).toBe(500);
    expect(response.json()).toEqual({ error: 'Something went wrong on our side.' });
  });
});
