-- Rosas Eternas: esquema inicial para Cloudflare D1
-- Base creada: rosas-eternas-db
-- Esta migracion NO elimina ni modifica Supabase.

CREATE TABLE IF NOT EXISTS store_products (
  id TEXT PRIMARY KEY,
  product_code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  price INTEGER NOT NULL DEFAULT 0,
  description TEXT NOT NULL DEFAULT '',
  is_available INTEGER NOT NULL DEFAULT 1,
  sort_order INTEGER NOT NULL DEFAULT 0,
  category TEXT NOT NULL DEFAULT '',
  category_slug TEXT NOT NULL DEFAULT '',
  allow_customization INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS store_categories (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  sort_order INTEGER NOT NULL DEFAULT 0,
  is_active INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS product_category_assignments (
  id TEXT PRIMARY KEY,
  product_code TEXT NOT NULL,
  category_id TEXT NOT NULL,
  UNIQUE(product_code, category_id)
);

CREATE TABLE IF NOT EXISTS product_media (
  id TEXT PRIMARY KEY,
  product_code TEXT NOT NULL,
  storage_path TEXT NOT NULL,
  media_type TEXT NOT NULL DEFAULT 'image',
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS store_addons (
  id TEXT PRIMARY KEY,
  addon_code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  price INTEGER NOT NULL DEFAULT 0,
  description TEXT NOT NULL DEFAULT '',
  is_available INTEGER NOT NULL DEFAULT 1,
  min_quantity INTEGER DEFAULT 1,
  max_quantity INTEGER DEFAULT 50,
  requires_file INTEGER NOT NULL DEFAULT 0,
  allows_file INTEGER NOT NULL DEFAULT 0,
  allows_custom_text INTEGER NOT NULL DEFAULT 0,
  sort_order INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS addon_media (
  id TEXT PRIMARY KEY,
  addon_code TEXT NOT NULL,
  storage_path TEXT NOT NULL,
  media_type TEXT NOT NULL DEFAULT 'image',
  sort_order INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS store_delivery_rates (
  id TEXT PRIMARY KEY,
  neighborhood TEXT NOT NULL UNIQUE,
  delivery_fee INTEGER NOT NULL DEFAULT 0,
  requires_quote INTEGER NOT NULL DEFAULT 0,
  is_active INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS store_delivery_trip_costs (
  id TEXT PRIMARY KEY,
  neighborhood TEXT,
  trip_cost INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS store_orders (
  id TEXT PRIMARY KEY,
  order_number INTEGER NOT NULL UNIQUE,
  customer_name TEXT NOT NULL,
  customer_phone TEXT NOT NULL,
  delivery_method TEXT NOT NULL,
  delivery_address TEXT,
  delivery_neighborhood TEXT,
  requested_delivery_date TEXT,
  customer_notes TEXT,
  subtotal INTEGER NOT NULL DEFAULT 0,
  delivery_fee INTEGER NOT NULL DEFAULT 0,
  total INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'received',
  payment_status TEXT NOT NULL DEFAULT 'proof_received',
  is_deleted INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS store_order_items (
  id TEXT PRIMARY KEY,
  order_id TEXT NOT NULL,
  item_type TEXT NOT NULL,
  item_code TEXT NOT NULL,
  item_name TEXT NOT NULL,
  unit_price INTEGER NOT NULL,
  quantity INTEGER NOT NULL,
  line_total INTEGER NOT NULL,
  custom_text TEXT,
  metadata TEXT NOT NULL DEFAULT '{}'
);

CREATE TABLE IF NOT EXISTS store_order_files (
  id TEXT PRIMARY KEY,
  order_id TEXT NOT NULL,
  order_item_id TEXT,
  file_type TEXT NOT NULL,
  original_name TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  file_size INTEGER NOT NULL,
  file_data BLOB NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS store_admin_activity_log (
  id TEXT PRIMARY KEY,
  actor_user_id TEXT,
  order_id TEXT,
  order_number INTEGER,
  action TEXT NOT NULL,
  details TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS store_admins (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_products_available_sort ON store_products(is_available, sort_order);
CREATE INDEX IF NOT EXISTS idx_product_media_code_sort ON product_media(product_code, sort_order);
CREATE INDEX IF NOT EXISTS idx_addons_available_sort ON store_addons(is_available, sort_order);
CREATE INDEX IF NOT EXISTS idx_orders_created ON store_orders(created_at);
CREATE INDEX IF NOT EXISTS idx_orders_status ON store_orders(status);
CREATE INDEX IF NOT EXISTS idx_order_items_order ON store_order_items(order_id);
