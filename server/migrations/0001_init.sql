-- MELA store: first version of the database.
-- Money is stored as whole minor units (cents), never as decimals.
-- Applied by `npm run db:migrate`. Never edit a migration that has run: add a new file.

CREATE EXTENSION IF NOT EXISTS citext;
CREATE EXTENSION IF NOT EXISTS pg_trgm;

CREATE TYPE user_role      AS ENUM ('customer', 'staff', 'admin');
CREATE TYPE order_status   AS ENUM ('pending', 'paid', 'packed', 'shipped', 'delivered', 'cancelled', 'refunded');
CREATE TYPE payment_status AS ENUM ('pending', 'succeeded', 'failed', 'refunded');
CREATE TYPE stock_reason   AS ENUM ('restock', 'reserve', 'release', 'sale', 'return', 'adjust');

-- People ---------------------------------------------------------------
CREATE TABLE users (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  auth_id     text   NOT NULL UNIQUE,           -- id from the sign-in service
  email       citext NOT NULL UNIQUE,
  name        text   NOT NULL DEFAULT '',
  role        user_role NOT NULL DEFAULT 'customer',
  created_at  timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE addresses (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id     bigint NOT NULL REFERENCES users ON DELETE CASCADE,
  full_name   text NOT NULL,
  line1       text NOT NULL,
  city        text NOT NULL,
  postal_code text NOT NULL,
  country     char(2) NOT NULL,
  phone       text
);
CREATE INDEX addresses_user_idx ON addresses (user_id);

-- Catalog --------------------------------------------------------------
CREATE TABLE categories (
  id        bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  parent_id bigint REFERENCES categories,
  slug      text NOT NULL UNIQUE,
  name      text NOT NULL
);
CREATE INDEX categories_parent_idx ON categories (parent_id);

CREATE TABLE products (
  id           bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  category_id  bigint NOT NULL REFERENCES categories,
  slug         text NOT NULL UNIQUE,
  title        text NOT NULL,
  description  text NOT NULL DEFAULT '',
  is_published boolean NOT NULL DEFAULT false,
  created_at   timestamptz NOT NULL DEFAULT now(),
  search       tsvector GENERATED ALWAYS AS (
                 setweight(to_tsvector('english', title), 'A') ||
                 setweight(to_tsvector('english', description), 'B')) STORED
);
CREATE INDEX products_search_idx   ON products USING gin (search);                  -- word search
CREATE INDEX products_title_trgm   ON products USING gin (title gin_trgm_ops);      -- typo-tolerant search
CREATE INDEX products_category_idx ON products (category_id, id) WHERE is_published;

CREATE TABLE product_images (
  id         bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  product_id bigint NOT NULL REFERENCES products ON DELETE CASCADE,
  url        text NOT NULL,
  alt        text NOT NULL,
  position   int  NOT NULL DEFAULT 0,
  UNIQUE (product_id, position)
);

-- A variant is the thing people actually buy: "Court sneaker, EU 42".
CREATE TABLE product_variants (
  id         bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  product_id bigint NOT NULL REFERENCES products ON DELETE CASCADE,
  sku        text NOT NULL UNIQUE,
  options    jsonb NOT NULL DEFAULT '{}',       -- {"size":"EU 42"}
  price      bigint NOT NULL CHECK (price >= 0),
  currency   char(3) NOT NULL DEFAULT 'USD'
);
CREATE INDEX variants_product_idx ON product_variants (product_id);

-- Stock ----------------------------------------------------------------
CREATE TABLE inventory (
  variant_id bigint PRIMARY KEY REFERENCES product_variants ON DELETE CASCADE,
  on_hand    int NOT NULL DEFAULT 0 CHECK (on_hand >= 0),
  reserved   int NOT NULL DEFAULT 0 CHECK (reserved >= 0),
  CONSTRAINT never_oversell CHECK (reserved <= on_hand)
);

-- Cart -----------------------------------------------------------------
CREATE TABLE carts (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),   -- guests hold this id in a cookie
  user_id    bigint UNIQUE REFERENCES users ON DELETE CASCADE,
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE cart_items (
  cart_id    uuid   NOT NULL REFERENCES carts ON DELETE CASCADE,
  variant_id bigint NOT NULL REFERENCES product_variants ON DELETE CASCADE,
  quantity   int    NOT NULL CHECK (quantity BETWEEN 1 AND 99),
  PRIMARY KEY (cart_id, variant_id)
);

-- Orders ---------------------------------------------------------------
CREATE TABLE coupons (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  code        citext NOT NULL UNIQUE,
  percent_off int NOT NULL CHECK (percent_off BETWEEN 1 AND 100),
  max_uses    int CHECK (max_uses > 0),
  used        int NOT NULL DEFAULT 0,
  expires_at  timestamptz,
  CHECK (max_uses IS NULL OR used <= max_uses)
);

CREATE TABLE orders (
  id              bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  public_id       uuid NOT NULL UNIQUE DEFAULT gen_random_uuid(),  -- shown in links, cannot be guessed
  user_id         bigint REFERENCES users,                          -- empty for guests
  email           citext NOT NULL,
  status          order_status NOT NULL DEFAULT 'pending',
  currency        char(3) NOT NULL,
  subtotal        bigint NOT NULL CHECK (subtotal >= 0),
  discount        bigint NOT NULL DEFAULT 0 CHECK (discount >= 0),
  shipping        bigint NOT NULL DEFAULT 0 CHECK (shipping >= 0),
  total           bigint NOT NULL,
  coupon_id       bigint REFERENCES coupons,
  ship_to         jsonb NOT NULL,                                   -- a copy, so later address edits change nothing
  idempotency_key uuid NOT NULL UNIQUE,                             -- a double click makes one order
  reserved_until  timestamptz,
  created_at      timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT total_adds_up CHECK (total = subtotal - discount + shipping AND total >= 0)
);
CREATE INDEX orders_user_idx    ON orders (user_id, id DESC);
CREATE INDEX orders_status_idx  ON orders (status, id DESC);
CREATE INDEX orders_expired_idx ON orders (reserved_until) WHERE status = 'pending';

CREATE TABLE order_items (
  id         bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  order_id   bigint NOT NULL REFERENCES orders ON DELETE CASCADE,
  variant_id bigint REFERENCES product_variants ON DELETE SET NULL,
  title      text   NOT NULL,                                       -- copied at purchase time
  unit_price bigint NOT NULL CHECK (unit_price >= 0),               -- copied at purchase time
  quantity   int    NOT NULL CHECK (quantity > 0)
);
CREATE INDEX order_items_order_idx   ON order_items (order_id);
CREATE INDEX order_items_variant_idx ON order_items (variant_id);

CREATE TABLE order_events (
  id         bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  order_id   bigint NOT NULL REFERENCES orders ON DELETE CASCADE,
  from_status order_status,
  to_status   order_status NOT NULL,
  actor_id   bigint REFERENCES users,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX order_events_order_idx ON order_events (order_id, id);

CREATE TABLE stock_movements (
  id         bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  variant_id bigint NOT NULL REFERENCES product_variants,
  order_id   bigint REFERENCES orders,
  reason     stock_reason NOT NULL,
  quantity   int NOT NULL CHECK (quantity <> 0),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX stock_movements_variant_idx ON stock_movements (variant_id, id);

-- Payments -------------------------------------------------------------
CREATE TABLE payments (
  id           bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  order_id     bigint NOT NULL REFERENCES orders,
  provider_ref text NOT NULL UNIQUE,                                -- Stripe's id
  status       payment_status NOT NULL DEFAULT 'pending',
  amount       bigint NOT NULL CHECK (amount > 0),
  currency     char(3) NOT NULL,
  created_at   timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX payments_order_idx ON payments (order_id);

CREATE TABLE webhook_events (
  id          text PRIMARY KEY,                                     -- Stripe's event id: the second copy is refused
  type        text NOT NULL,
  received_at timestamptz NOT NULL DEFAULT now()
);

-- Work to do after a change is saved (emails, search refresh). Written in the same transaction.
CREATE TABLE outbox (
  id           bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  topic        text  NOT NULL,
  payload      jsonb NOT NULL,
  created_at   timestamptz NOT NULL DEFAULT now(),
  processed_at timestamptz
);
CREATE INDEX outbox_todo_idx ON outbox (id) WHERE processed_at IS NULL;

-- Reviews: one per person per product, and only for something they bought.
CREATE TABLE reviews (
  id            bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  product_id    bigint NOT NULL REFERENCES products ON DELETE CASCADE,
  user_id       bigint NOT NULL REFERENCES users ON DELETE CASCADE,
  order_item_id bigint NOT NULL REFERENCES order_items,
  rating        int  NOT NULL CHECK (rating BETWEEN 1 AND 5),
  body          text NOT NULL DEFAULT '',
  created_at    timestamptz NOT NULL DEFAULT now(),
  UNIQUE (product_id, user_id)
);

-- Small lists -----------------------------------------------------------
CREATE TABLE wishlist_items (
  user_id    bigint NOT NULL REFERENCES users ON DELETE CASCADE,
  product_id bigint NOT NULL REFERENCES products ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, product_id)
);
CREATE TABLE subscribers (
  email           citext PRIMARY KEY,
  created_at      timestamptz NOT NULL DEFAULT now(),
  unsubscribed_at timestamptz
);
CREATE TABLE contact_messages (
  id         bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name       text   NOT NULL,
  email      citext NOT NULL,
  body       text   NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  handled_at timestamptz
);

-- An order may only move along these arrows. Anything else is refused.
CREATE FUNCTION check_order_step() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.status = OLD.status THEN RETURN NEW; END IF;
  IF (OLD.status, NEW.status) NOT IN (
    ('pending','paid'), ('pending','cancelled'),
    ('paid','packed'), ('paid','refunded'),
    ('packed','shipped'), ('packed','refunded'),
    ('shipped','delivered'), ('delivered','refunded')) THEN
    RAISE EXCEPTION 'order % cannot go from % to %', OLD.id, OLD.status, NEW.status;
  END IF;
  INSERT INTO order_events (order_id, from_status, to_status) VALUES (OLD.id, OLD.status, NEW.status);
  RETURN NEW;
END $$;
CREATE TRIGGER order_step BEFORE UPDATE OF status ON orders FOR EACH ROW EXECUTE FUNCTION check_order_step();
