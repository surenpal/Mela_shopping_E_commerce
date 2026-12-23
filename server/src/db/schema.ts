// TypeScript view of the tables the API uses so far.
// The SQL files in /migrations create the tables. This file must match them.
import { bigint, boolean, char, integer, jsonb, pgTable, text, timestamp } from 'drizzle-orm/pg-core';

const id = () => bigint({ mode: 'number' }).primaryKey().generatedAlwaysAsIdentity();

export const categories = pgTable('categories', {
  id: id(),
  parentId: bigint('parent_id', { mode: 'number' }),
  slug: text().notNull().unique(),
  name: text().notNull(),
});

export const products = pgTable('products', {
  id: id(),
  categoryId: bigint('category_id', { mode: 'number' }).notNull().references(() => categories.id),
  slug: text().notNull().unique(),
  title: text().notNull(),
  description: text().notNull().default(''),
  isPublished: boolean('is_published').notNull().default(false),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const productImages = pgTable('product_images', {
  id: id(),
  productId: bigint('product_id', { mode: 'number' }).notNull().references(() => products.id),
  url: text().notNull(),
  alt: text().notNull(),
  position: integer().notNull().default(0),
});

export const productVariants = pgTable('product_variants', {
  id: id(),
  productId: bigint('product_id', { mode: 'number' }).notNull().references(() => products.id),
  sku: text().notNull().unique(),
  options: jsonb().$type<Record<string, string>>().notNull().default({}),
  price: bigint({ mode: 'number' }).notNull(),
  currency: char({ length: 3 }).notNull().default('USD'),
});

export const inventory = pgTable('inventory', {
  variantId: bigint('variant_id', { mode: 'number' }).primaryKey().references(() => productVariants.id),
  onHand: integer('on_hand').notNull().default(0),
  reserved: integer().notNull().default(0),
});
