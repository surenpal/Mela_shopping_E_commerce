import { and, asc, count, desc, eq, gte, inArray, lte, sql, type SQL } from 'drizzle-orm';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';
import type { Db } from '../db/client.ts';
import { categories, inventory, productImages, products, productVariants } from '../db/schema.ts';

const Variant = z.object({
  id: z.number().int(),
  sku: z.string(),
  options: z.record(z.string(), z.string()),
  price: z.number().int(),
  currency: z.string(),
  available: z.number().int(),
});

const ProductCard = z.object({
  slug: z.string(),
  title: z.string(),
  category: z.string(),
  priceFrom: z.number().int(),
  currency: z.string(),
  inStock: z.boolean(),
  tint: z.string(),
  image: z.object({ url: z.string(), alt: z.string() }).nullable(),
  variants: z.array(Variant),
});

const ProductPage = z.object({
  slug: z.string(),
  title: z.string(),
  description: z.string(),
  category: z.object({ slug: z.string(), name: z.string() }),
  images: z.array(z.object({ url: z.string(), alt: z.string() })),
  tint: z.string(),
  details: z.array(z.object({ label: z.string(), value: z.string() })),
  variants: z.array(Variant),
});

const ListQuery = z.object({
  q: z.string().trim().max(100).optional(),
  category: z.string().max(60).optional(),
  minPrice: z.coerce.number().int().min(0).optional(),
  maxPrice: z.coerce.number().int().min(0).optional(),
  inStock: z.stringbool().optional(),
  sort: z.enum(['newest', 'price-asc', 'price-desc', 'name']).optional(),
  page: z.coerce.number().int().min(1).max(1000).default(1),
  perPage: z.coerce.number().int().min(1).max(48).default(24),
});

const ProductList = z.object({ items: z.array(ProductCard), page: z.number(), perPage: z.number(), total: z.number() });
const CategoryList = z.array(z.object({ slug: z.string(), name: z.string(), products: z.number().int() }));
const NotFound = z.object({ error: z.string() });

// The shop imports these types, so a changed field shows up as an error there.
export type ProductList = z.infer<typeof ProductList>;
export type ProductCard = z.infer<typeof ProductCard>;
export type ProductPage = z.infer<typeof ProductPage>;
export type Variant = z.infer<typeof Variant>;
export type CategoryList = z.infer<typeof CategoryList>;

export const catalogRoutes: FastifyPluginAsyncZod<{ db: Db }> = async (app, { db }) => {
  // One row per product: its lowest price, and whether any variant can be bought.
  const offers = db
    .select({
      productId: productVariants.productId,
      priceFrom: sql<number>`min(${productVariants.price})`.mapWith(Number).as('price_from'),
      currency: sql<string>`min(${productVariants.currency})`.as('currency'),
      inStock: sql<boolean>`coalesce(bool_or(${inventory.onHand} > ${inventory.reserved}), false)`.as('in_stock'),
    })
    .from(productVariants)
    .leftJoin(inventory, eq(inventory.variantId, productVariants.id))
    .groupBy(productVariants.productId)
    .as('offers');

  // Every option of these products, with what is left to buy.
  const variantsOf = (productIds: number[]) =>
    db
      .select({
        productId: productVariants.productId,
        id: productVariants.id,
        sku: productVariants.sku,
        options: productVariants.options,
        price: productVariants.price,
        currency: productVariants.currency,
        available: sql<number>`coalesce(${inventory.onHand} - ${inventory.reserved}, 0)`.mapWith(Number),
      })
      .from(productVariants)
      .leftJoin(inventory, eq(inventory.variantId, productVariants.id))
      .where(inArray(productVariants.productId, productIds))
      .orderBy(asc(productVariants.id));

  app.get('/categories', { schema: { response: { 200: CategoryList } } }, () =>
    db
      .select({ slug: categories.slug, name: categories.name, products: count(products.id) })
      .from(categories)
      .leftJoin(products, and(eq(products.categoryId, categories.id), eq(products.isPublished, true)))
      .groupBy(categories.id)
      .orderBy(asc(categories.id)),
  );

  app.get(
    '/products',
    {
      schema: {
        querystring: ListQuery,
        response: { 200: ProductList },
      },
    },
    async ({ query }) => {
      const { q, page, perPage } = query;
      const words = sql`websearch_to_tsquery('english', ${q})`;
      const where = and(
        eq(products.isPublished, true),
        // Matches whole words anywhere, or a misspelled word in the title.
        q ? sql`(products.search @@ ${words} OR ${q} <% ${products.title})` : undefined,
        query.category ? eq(categories.slug, query.category) : undefined,
        query.minPrice === undefined ? undefined : gte(offers.priceFrom, query.minPrice),
        query.maxPrice === undefined ? undefined : lte(offers.priceFrom, query.maxPrice),
        query.inStock ? eq(offers.inStock, true) : undefined,
      );

      const bestMatch = sql`ts_rank(products.search, ${words}) + word_similarity(${q}, ${products.title}) DESC`;
      const orders: Record<NonNullable<typeof query.sort>, SQL> = {
        newest: desc(products.createdAt),
        'price-asc': asc(offers.priceFrom),
        'price-desc': desc(offers.priceFrom),
        name: asc(products.title),
      };
      const order = query.sort ? orders[query.sort] : q ? bestMatch : orders.newest;

      const firstImage = sql<{ url: string; alt: string } | null>`(
        SELECT json_build_object('url', i.url, 'alt', i.alt)
        FROM product_images i WHERE i.product_id = ${products.id} ORDER BY i.position LIMIT 1)`;

      const [rows, [matches]] = await Promise.all([
        db
          .select({
            id: products.id,
            slug: products.slug,
            title: products.title,
            category: categories.name,
            priceFrom: offers.priceFrom,
            currency: offers.currency,
            inStock: offers.inStock,
            tint: products.tint,
            image: firstImage,
          })
          .from(products)
          .innerJoin(categories, eq(categories.id, products.categoryId))
          .innerJoin(offers, eq(offers.productId, products.id))
          .where(where)
          // The id breaks ties, so no product appears on two pages.
          .orderBy(order, asc(products.id))
          .limit(perPage)
          .offset((page - 1) * perPage),
        db
          .select({ total: count() })
          .from(products)
          .innerJoin(categories, eq(categories.id, products.categoryId))
          .innerJoin(offers, eq(offers.productId, products.id))
          .where(where),
      ]);

      const variants = await variantsOf(rows.map((row) => row.id));
      const items = rows.map((row) => ({ ...row, variants: variants.filter((variant) => variant.productId === row.id) }));
      return { items, page, perPage, total: matches?.total ?? 0 };
    },
  );

  app.get(
    '/products/:slug',
    { schema: { params: z.object({ slug: z.string().max(120) }), response: { 200: ProductPage, 404: NotFound } } },
    async ({ params }, reply) => {
      const [product] = await db
        .select({
          id: products.id,
          slug: products.slug,
          title: products.title,
          description: products.description,
          tint: products.tint,
          details: products.details,
          category: { slug: categories.slug, name: categories.name },
        })
        .from(products)
        .innerJoin(categories, eq(categories.id, products.categoryId))
        .where(and(eq(products.slug, params.slug), eq(products.isPublished, true)));
      if (!product) return reply.code(404).send({ error: 'This product does not exist.' });

      const [images, variants] = await Promise.all([
        db
          .select({ url: productImages.url, alt: productImages.alt })
          .from(productImages)
          .where(eq(productImages.productId, product.id))
          .orderBy(asc(productImages.position)),
        variantsOf([product.id]),
      ]);

      return { ...product, images, variants };
    },
  );
};
