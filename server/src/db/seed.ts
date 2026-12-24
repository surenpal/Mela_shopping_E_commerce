// Fills an empty catalog with sample products. Running it twice changes nothing.
import { connect, type Db } from './client.ts';
import { sampleCategories, sampleProducts } from './sample-data.ts';
import { categories, inventory, productImages, products, productVariants } from './schema.ts';

export async function seed(db: Db): Promise<number> {
  return db.transaction(async (tx) => {
    await tx.insert(categories).values(sampleCategories.map((name) => ({ name, slug: name.toLowerCase() }))).onConflictDoNothing();
    const categoryIds = new Map((await tx.select().from(categories)).map((row) => [row.slug, row.id]));

    let added = 0;
    for (const item of sampleProducts) {
      const [product] = await tx
        .insert(products)
        .values({
          categoryId: categoryIds.get(item.category)!,
          slug: item.slug,
          title: item.title,
          description: item.description,
          tint: item.tint,
          details: item.details,
          isPublished: true,
        })
        .onConflictDoNothing()
        .returning({ id: products.id });
      if (!product) continue;

      await tx.insert(productImages).values({ productId: product.id, url: item.image, alt: item.alt });
      for (const [name, stock] of item.variants) {
        const [variant] = await tx
          .insert(productVariants)
          .values({
            productId: product.id,
            sku: `${item.slug}-${name}`.toUpperCase().replaceAll(' ', '-'),
            options: { [item.option]: name },
            price: item.price,
          })
          .returning({ id: productVariants.id });
        await tx.insert(inventory).values({ variantId: variant!.id, onHand: stock });
      }
      added += 1;
    }
    return added;
  });
}

if (import.meta.main) {
  const { env } = await import('../env.ts');
  const { db, pool } = connect(env.DATABASE_URL);
  console.log(`Added ${await seed(db)} products.`);
  await pool.end();
}
