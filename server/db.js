import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const dataDir = path.join(__dirname, 'data');
fs.mkdirSync(dataDir, { recursive: true });

const dbPath = path.join(dataDir, 'sari_sari.db');
const db = new DatabaseSync(dbPath);

db.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA foreign_keys = ON;

  CREATE TABLE IF NOT EXISTS products (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    barcode TEXT UNIQUE,
    category TEXT NOT NULL DEFAULT 'Tingi/Misc',
    unit TEXT NOT NULL DEFAULT 'pcs',
    cost_price REAL NOT NULL DEFAULT 0,
    selling_price REAL NOT NULL DEFAULT 0,
    stock_qty INTEGER NOT NULL DEFAULT 0,
    low_stock_threshold INTEGER NOT NULL DEFAULT 5,
    created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
  );

  CREATE TABLE IF NOT EXISTS sales (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    total_amount REAL NOT NULL,
    total_cost REAL NOT NULL DEFAULT 0,
    payment_type TEXT NOT NULL CHECK (payment_type IN ('cash', 'utang')),
    cash_received REAL NOT NULL DEFAULT 0,
    change_amount REAL NOT NULL DEFAULT 0,
    customer_name TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
  );

  CREATE TABLE IF NOT EXISTS sale_items (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    sale_id INTEGER NOT NULL REFERENCES sales(id) ON DELETE CASCADE,
    product_id INTEGER REFERENCES products(id) ON DELETE SET NULL,
    product_name TEXT NOT NULL,
    qty INTEGER NOT NULL,
    unit_price REAL NOT NULL,
    unit_cost REAL NOT NULL DEFAULT 0,
    subtotal REAL NOT NULL
  );

  CREATE TABLE IF NOT EXISTS utang_records (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    customer_name TEXT NOT NULL,
    phone TEXT,
    total_owed REAL NOT NULL,
    paid_amount REAL NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'unpaid' CHECK (status IN ('unpaid', 'partial', 'paid')),
    sale_id INTEGER REFERENCES sales(id) ON DELETE SET NULL,
    notes TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
  );

  CREATE TABLE IF NOT EXISTS utang_payments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    utang_id INTEGER NOT NULL REFERENCES utang_records(id) ON DELETE CASCADE,
    amount REAL NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
  );

  CREATE TABLE IF NOT EXISTS stock_movements (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    type TEXT NOT NULL CHECK (type IN ('in', 'out', 'adjustment', 'sale')),
    qty_change INTEGER NOT NULL,
    note TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
  );
`);

// Safe migration for sales cancellation columns
const salesCols = db.prepare('PRAGMA table_info(sales)').all().map((c) => c.name);
if (!salesCols.includes('status')) {
  db.exec("ALTER TABLE sales ADD COLUMN status TEXT NOT NULL DEFAULT 'completed'");
}
if (!salesCols.includes('cancel_reason')) {
  db.exec('ALTER TABLE sales ADD COLUMN cancel_reason TEXT');
}
if (!salesCols.includes('cancelled_at')) {
  db.exec('ALTER TABLE sales ADD COLUMN cancelled_at TEXT');
}

export function seedIfEmpty() {
  const { count } = db.prepare('SELECT COUNT(*) AS count FROM products').get();
  if (count > 0) return;

  const sampleProducts = [
    { name: 'Lucky Me! Pancit Canton Original', barcode: '4807770270017', category: 'Instant Noodles', unit: 'pack', cost_price: 12.5, selling_price: 16, stock_qty: 24, low_stock_threshold: 6 },
    { name: 'Lucky Me! Pancit Canton Chilimansi', barcode: '4807770270024', category: 'Instant Noodles', unit: 'pack', cost_price: 12.5, selling_price: 16, stock_qty: 18, low_stock_threshold: 6 },
    { name: 'Kopiko Black 3-in-1 Twin Pack', barcode: '8996001600269', category: 'Coffee/Sachet', unit: 'sachet', cost_price: 11, selling_price: 15, stock_qty: 30, low_stock_threshold: 10 },
    { name: 'Nescafe Classic Stick', barcode: '4800361390814', category: 'Coffee/Sachet', unit: 'sachet', cost_price: 3.5, selling_price: 5, stock_qty: 40, low_stock_threshold: 10 },
    { name: 'Coca-Cola Mismo 295ml', barcode: '4801981116010', category: 'Beverages', unit: 'bottle', cost_price: 17, selling_price: 22, stock_qty: 15, low_stock_threshold: 6 },
    { name: 'C2 Apple Green Tea 230ml', barcode: '4800016644801', category: 'Beverages', unit: 'bottle', cost_price: 14, selling_price: 18, stock_qty: 4, low_stock_threshold: 6 },
    { name: 'Argentina Corned Beef 150g', barcode: '4800092110511', category: 'Canned Goods', unit: 'can', cost_price: 33, selling_price: 40, stock_qty: 12, low_stock_threshold: 4 },
    { name: '555 Sardines Tomato Sauce 155g', barcode: '4800092555117', category: 'Canned Goods', unit: 'can', cost_price: 21, selling_price: 26, stock_qty: 3, low_stock_threshold: 5 },
    { name: 'Safeguard Pure White 60g', barcode: '4902430881234', category: 'Toiletries', unit: 'pcs', cost_price: 19, selling_price: 25, stock_qty: 10, low_stock_threshold: 4 },
    { name: 'Piattos Cheese 40g', barcode: '4800016641015', category: 'Snacks', unit: 'pack', cost_price: 14, selling_price: 18, stock_qty: 14, low_stock_threshold: 5 },
    { name: 'Refined Sugar (Tingi 1/4 kg)', barcode: 'SARI-SUGAR-250', category: 'Tingi/Misc', unit: 'pack', cost_price: 18, selling_price: 23, stock_qty: 8, low_stock_threshold: 3 },
    { name: 'Cooking Oil (Tingi Takal)', barcode: 'SARI-OIL-TAKAL', category: 'Tingi/Misc', unit: 'pack', cost_price: 10, selling_price: 15, stock_qty: 10, low_stock_threshold: 4 },
    { name: 'Ice (Yelo)', barcode: 'SARI-ICE-01', category: 'Tingi/Misc', unit: 'pcs', cost_price: 1, selling_price: 3, stock_qty: 25, low_stock_threshold: 5 },
    { name: 'Maxx Menthol Candy', barcode: 'SARI-CANDY-MAXX', category: 'Snacks', unit: 'pcs', cost_price: 0.75, selling_price: 1.5, stock_qty: 0, low_stock_threshold: 10 }
  ];

  const insert = db.prepare(`
    INSERT INTO products (name, barcode, category, unit, cost_price, selling_price, stock_qty, low_stock_threshold)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);

  db.exec('BEGIN');
  try {
    for (const p of sampleProducts) {
      insert.run(p.name, p.barcode, p.category, p.unit, p.cost_price, p.selling_price, p.stock_qty, p.low_stock_threshold);
    }
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

export default db;
