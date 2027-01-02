-- Compatibilidad con el flujo de pedido de la tienda.
-- Mantiene el total, anticipo y saldo por separado y prepara numeracion segura.
ALTER TABLE store_orders ADD COLUMN total_amount INTEGER NOT NULL DEFAULT 0;
ALTER TABLE store_orders ADD COLUMN deposit_amount INTEGER NOT NULL DEFAULT 0;
ALTER TABLE store_orders ADD COLUMN balance_amount INTEGER NOT NULL DEFAULT 0;

CREATE TABLE IF NOT EXISTS store_order_sequence (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  next_number INTEGER NOT NULL
);
INSERT OR IGNORE INTO store_order_sequence (id, next_number) VALUES (1, 1);

-- Referencias de archivos independientes del proveedor de almacenamiento.
-- No se habilitan cargas hasta definir un almacenamiento duradero y probado.
CREATE TABLE IF NOT EXISTS store_order_file_refs (
  id TEXT PRIMARY KEY,
  order_id TEXT NOT NULL,
  order_item_id TEXT,
  file_type TEXT NOT NULL,
  original_name TEXT NOT NULL,
  content_type TEXT NOT NULL,
  size_bytes INTEGER NOT NULL,
  storage_path TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
