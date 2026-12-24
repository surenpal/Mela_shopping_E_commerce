-- What the shop pages show besides the title, description and price.
ALTER TABLE products
  ADD COLUMN tint    text  NOT NULL DEFAULT '#F1F4F1' CHECK (tint ~ '^#[0-9A-Fa-f]{6}$'),  -- color behind the picture
  ADD COLUMN details jsonb NOT NULL DEFAULT '[]' CHECK (jsonb_typeof(details) = 'array');  -- [{"label":"Weight","value":"31 kg"}]
