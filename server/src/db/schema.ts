// TypeScript view of the tables the API uses so far.
// The SQL files in /migrations create the tables. This file must match them.
import { bigint, boolean, char, integer, jsonb, pgEnum, pgTable, primaryKey, text, timestamp, uuid } from 'drizzle-orm/pg-core';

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
  tint: text().notNull().default('#F1F4F1'),
  details: jsonb().$type<{ label: string; value: string }[]>().notNull().default([]),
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

export const carts = pgTable('carts', {
  id: uuid().primaryKey().defaultRandom(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const cartItems = pgTable(
  'cart_items',
  {
    cartId: uuid('cart_id').notNull().references(() => carts.id),
    variantId: bigint('variant_id', { mode: 'number' }).notNull().references(() => productVariants.id),
    quantity: integer().notNull(),
  },
  (table) => [primaryKey({ columns: [table.cartId, table.variantId] })],
);

export const orderStatus = pgEnum('order_status', ['pending', 'paid', 'packed', 'shipped', 'delivered', 'cancelled', 'refunded']);
export type ShipTo = { name: string; address: string; city: string; postalCode: string; country: string; phone: string };

export const orders = pgTable('orders', {
  id: id(),
  publicId: uuid('public_id').notNull().unique().defaultRandom(),
  email: text().notNull(),
  status: orderStatus().notNull().default('pending'),
  currency: char({ length: 3 }).notNull(),
  subtotal: bigint({ mode: 'number' }).notNull(),
  shipping: bigint({ mode: 'number' }).notNull().default(0),
  total: bigint({ mode: 'number' }).notNull(),
  shipTo: jsonb('ship_to').$type<ShipTo>().notNull(),
  idempotencyKey: uuid('idempotency_key').notNull().unique(),
  reservedUntil: timestamp('reserved_until', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

// The database adds a row here by itself whenever an order's status changes.
export const orderEvents = pgTable('order_events', {
  id: id(),
  orderId: bigint('order_id', { mode: 'number' }).notNull().references(() => orders.id),
  fromStatus: orderStatus('from_status'),
  toStatus: orderStatus('to_status').notNull(),
});

export const payments = pgTable('payments', {
  id: id(),
  orderId: bigint('order_id', { mode: 'number' }).notNull().references(() => orders.id),
  providerRef: text('provider_ref').notNull().unique(),
  status: pgEnum('payment_status', ['pending', 'succeeded', 'failed', 'refunded'])().notNull().default('pending'),
  amount: bigint({ mode: 'number' }).notNull(),
  currency: char({ length: 3 }).notNull(),
});

export const orderItems = pgTable('order_items', {
  id: id(),
  orderId: bigint('order_id', { mode: 'number' }).notNull().references(() => orders.id),
  variantId: bigint('variant_id', { mode: 'number' }).references(() => productVariants.id),
  title: text().notNull(),
  unitPrice: bigint('unit_price', { mode: 'number' }).notNull(),
  quantity: integer().notNull(),
});

export const stockMovements = pgTable('stock_movements', {
  id: id(),
  variantId: bigint('variant_id', { mode: 'number' }).notNull().references(() => productVariants.id),
  orderId: bigint('order_id', { mode: 'number' }).references(() => orders.id),
  reason: pgEnum('stock_reason', ['restock', 'reserve', 'release', 'sale', 'return', 'adjust'])().notNull(),
  quantity: integer().notNull(),
});

export const contactMessages = pgTable('contact_messages', {
  id: id(),
  name: text().notNull(),
  email: text().notNull(),
  body: text().notNull(),
});

export const subscribers = pgTable('subscribers', {
  email: text().primaryKey(),
  unsubscribedAt: timestamp('unsubscribed_at', { withTimezone: true }),
});
