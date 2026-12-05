import express from 'express';
import cors from 'cors';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import db, { seedIfEmpty } from './db.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
const PORT = Number(process.env.PORT) || 3001;

seedIfEmpty();

app.use(cors());
app.use(express.json());

// Health check
app.get('/api/health', (_req, res) => {
  res.json({ ok: true, timestamp: new Date().toISOString() });
});

// Dashboard summary with Month & Year filtering
app.get('/api/dashboard', (req, res) => {
  try {
    const now = new Date();
    const currentYear = String(now.getFullYear());
    const yearParam = req.query.year ? String(req.query.year) : currentYear;
    const monthParam = req.query.month ? String(req.query.month) : 'all';

    const conditions = ["s.status = 'completed'"];
    const params = [];

    if (yearParam !== 'all') {
      conditions.push("strftime('%Y', s.created_at) = ?");
      params.push(yearParam.padStart(4, '0'));
    }
    if (monthParam !== 'all') {
      conditions.push("strftime('%m', s.created_at) = ?");
      params.push(monthParam.padStart(2, '0'));
    }

    const whereClause = `WHERE ${conditions.join(' AND ')}`;

    const periodStats = db.prepare(`
      SELECT
        COALESCE(SUM(s.total_amount), 0) AS revenue,
        COALESCE(SUM(s.total_amount - s.total_cost), 0) AS profit,
        COALESCE(SUM(s.total_cost), 0) AS cost,
        COUNT(*) AS transaction_count,
        COALESCE(SUM(CASE WHEN s.payment_type = 'cash' THEN s.total_amount ELSE 0 END), 0) AS cash_total,
        COALESCE(SUM(CASE WHEN s.payment_type = 'utang' THEN s.total_amount ELSE 0 END), 0) AS utang_total,
        SUM(CASE WHEN s.payment_type = 'cash' THEN 1 ELSE 0 END) AS cash_count,
        SUM(CASE WHEN s.payment_type = 'utang' THEN 1 ELSE 0 END) AS utang_count
      FROM sales s
      ${whereClause}
    `).get(...params);

    const itemsSoldRow = db.prepare(`
      SELECT COALESCE(SUM(si.qty), 0) AS items_sold
      FROM sale_items si
      JOIN sales s ON s.id = si.sale_id
      ${whereClause}
    `).get(...params);

    const todayStats = db.prepare(`
      SELECT
        COALESCE(SUM(total_amount), 0) AS today_sales,
        COALESCE(SUM(total_amount - total_cost), 0) AS today_profit,
        COUNT(*) AS today_transactions
      FROM sales
      WHERE status = 'completed' AND date(created_at) = date('now', 'localtime')
    `).get();

    // Chart series: daily if month selected, monthly if year selected, yearly if all years
    let chartMode = 'monthly';
    let chartData = [];
    if (yearParam !== 'all' && monthParam !== 'all') {
      chartMode = 'daily';
      chartData = db.prepare(`
        SELECT
          CAST(strftime('%d', s.created_at) AS INTEGER) AS label_num,
          strftime('%d', s.created_at) AS label,
          COALESCE(SUM(s.total_amount), 0) AS revenue,
          COALESCE(SUM(s.total_amount - s.total_cost), 0) AS profit,
          COUNT(*) AS count
        FROM sales s
        ${whereClause}
        GROUP BY label_num
        ORDER BY label_num ASC
      `).all(...params);
    } else if (yearParam !== 'all') {
      chartMode = 'monthly';
      chartData = db.prepare(`
        SELECT
          CAST(strftime('%m', s.created_at) AS INTEGER) AS label_num,
          strftime('%m', s.created_at) AS label,
          COALESCE(SUM(s.total_amount), 0) AS revenue,
          COALESCE(SUM(s.total_amount - s.total_cost), 0) AS profit,
          COUNT(*) AS count
        FROM sales s
        ${whereClause}
        GROUP BY label_num
        ORDER BY label_num ASC
      `).all(...params);
    } else {
      chartMode = 'yearly';
      chartData = db.prepare(`
        SELECT
          CAST(strftime('%Y', s.created_at) AS INTEGER) AS label_num,
          strftime('%Y', s.created_at) AS label,
          COALESCE(SUM(s.total_amount), 0) AS revenue,
          COALESCE(SUM(s.total_amount - s.total_cost), 0) AS profit,
          COUNT(*) AS count
        FROM sales s
        GROUP BY label_num
        ORDER BY label_num ASC
      `).all();
    }

    const topProducts = db.prepare(`
      SELECT
        si.product_id,
        si.product_name,
        SUM(si.qty) AS units_sold,
        SUM(si.subtotal) AS revenue,
        SUM(si.subtotal - (si.unit_cost * si.qty)) AS profit
      FROM sale_items si
      JOIN sales s ON s.id = si.sale_id
      ${whereClause}
      GROUP BY si.product_id, si.product_name
      ORDER BY revenue DESC, units_sold DESC
      LIMIT 6
    `).all(...params);

    const categoryBreakdown = db.prepare(`
      SELECT
        COALESCE(p.category, 'Tingi/Misc') AS category,
        SUM(si.qty) AS units_sold,
        SUM(si.subtotal) AS revenue
      FROM sale_items si
      JOIN sales s ON s.id = si.sale_id
      LEFT JOIN products p ON p.id = si.product_id
      ${whereClause}
      GROUP BY COALESCE(p.category, 'Tingi/Misc')
      ORDER BY revenue DESC
    `).all(...params);

    const yearsRows = db.prepare(`
      SELECT DISTINCT strftime('%Y', created_at) AS y
      FROM sales
      ORDER BY y DESC
    `).all();
    const availableYears = Array.from(new Set([currentYear, ...yearsRows.map((r) => r.y).filter(Boolean)])).sort(
      (a, b) => Number(b) - Number(a)
    );

    const utangSummary = db.prepare(`
      SELECT
        COALESCE(SUM(total_owed - paid_amount), 0) AS total_unpaid_utang,
        COUNT(*) AS active_utang_count
      FROM utang_records
      WHERE status != 'paid'
    `).get();

    const inventoryStats = db.prepare(`
      SELECT
        COUNT(*) AS total_products,
        COALESCE(SUM(stock_qty), 0) AS total_units,
        COALESCE(SUM(stock_qty * cost_price), 0) AS total_cost_value,
        COALESCE(SUM(stock_qty * selling_price), 0) AS total_retail_value,
        SUM(CASE WHEN stock_qty <= 0 THEN 1 ELSE 0 END) AS out_of_stock_count,
        SUM(CASE WHEN stock_qty > 0 AND stock_qty <= low_stock_threshold THEN 1 ELSE 0 END) AS low_stock_count
      FROM products
    `).get();

    const lowStockItems = db.prepare(`
      SELECT *
      FROM products
      WHERE stock_qty <= low_stock_threshold
      ORDER BY stock_qty ASC, name ASC
      LIMIT 15
    `).all();

    const recentSales = db.prepare(`
      SELECT s.*,
        (SELECT COUNT(*) FROM sale_items si WHERE si.sale_id = s.id) AS item_count
      FROM sales s
      ${whereClause}
      ORDER BY s.id DESC
      LIMIT 8
    `).all(...params);

    const marginPct = periodStats.revenue > 0
      ? Number(((periodStats.profit / periodStats.revenue) * 100).toFixed(1))
      : 0;

    res.json({
      filter: { year: yearParam, month: monthParam },
      availableYears,
      period: {
        ...periodStats,
        items_sold: itemsSoldRow.items_sold,
        margin_pct: marginPct,
      },
      today: todayStats,
      chartMode,
      chartData,
      topProducts,
      categoryBreakdown,
      ...utangSummary,
      ...inventoryStats,
      lowStockItems,
      recentSales,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Products list
app.get('/api/products', (req, res) => {
  try {
    const { search = '', category = '', lowStock = '' } = req.query;
    const conditions = [];
    const params = [];

    if (search) {
      conditions.push('(name LIKE ? OR barcode LIKE ?)');
      params.push(`%${search}%`, `%${search}%`);
    }
    if (category && category !== 'All') {
      conditions.push('category = ?');
      params.push(category);
    }
    if (lowStock === 'true') {
      conditions.push('stock_qty <= low_stock_threshold');
    }

    const whereClause = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
    const products = db.prepare(`
      SELECT * FROM products
      ${whereClause}
      ORDER BY name ASC
    `).all(...params);

    res.json(products);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Lookup product by exact barcode/QR
app.get('/api/products/barcode/:code', (req, res) => {
  try {
    const code = req.params.code.trim();
    const product = db.prepare('SELECT * FROM products WHERE barcode = ?').get(code);
    if (!product) {
      return res.status(404).json({ error: 'Product not found for this barcode/QR code' });
    }
    res.json(product);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Create product
app.post('/api/products', (req, res) => {
  try {
    const {
      name,
      barcode,
      category = 'Tingi/Misc',
      unit = 'pcs',
      cost_price = 0,
      selling_price = 0,
      stock_qty = 0,
      low_stock_threshold = 5,
    } = req.body;

    if (!name || !String(name).trim()) {
      return res.status(400).json({ error: 'Product name is required' });
    }
    const cleanBarcode = barcode && String(barcode).trim() ? String(barcode).trim() : null;

    const result = db.prepare(`
      INSERT INTO products (name, barcode, category, unit, cost_price, selling_price, stock_qty, low_stock_threshold)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      String(name).trim(),
      cleanBarcode,
      String(category),
      String(unit),
      Number(cost_price) || 0,
      Number(selling_price) || 0,
      Math.max(0, Math.floor(Number(stock_qty) || 0)),
      Math.max(0, Math.floor(Number(low_stock_threshold) || 5))
    );

    const created = db.prepare('SELECT * FROM products WHERE id = ?').get(result.lastInsertRowid);
    if (created.stock_qty > 0) {
      db.prepare(`
        INSERT INTO stock_movements (product_id, type, qty_change, note)
        VALUES (?, 'in', ?, 'Initial stock')
      `).run(created.id, created.stock_qty);
    }

    res.status(201).json(created);
  } catch (err) {
    if (String(err.message).includes('UNIQUE constraint failed')) {
      return res.status(409).json({ error: 'A product with this barcode/QR code already exists' });
    }
    res.status(500).json({ error: err.message });
  }
});

// Update product
app.put('/api/products/:id', (req, res) => {
  try {
    const id = Number(req.params.id);
    const existing = db.prepare('SELECT * FROM products WHERE id = ?').get(id);
    if (!existing) {
      return res.status(404).json({ error: 'Product not found' });
    }

    const {
      name = existing.name,
      barcode = existing.barcode,
      category = existing.category,
      unit = existing.unit,
      cost_price = existing.cost_price,
      selling_price = existing.selling_price,
      stock_qty = existing.stock_qty,
      low_stock_threshold = existing.low_stock_threshold,
    } = req.body;

    if (!String(name).trim()) {
      return res.status(400).json({ error: 'Product name is required' });
    }
    const cleanBarcode = barcode && String(barcode).trim() ? String(barcode).trim() : null;
    const newStock = Math.max(0, Math.floor(Number(stock_qty)));

    db.prepare(`
      UPDATE products
      SET name = ?, barcode = ?, category = ?, unit = ?, cost_price = ?, selling_price = ?,
          stock_qty = ?, low_stock_threshold = ?, updated_at = datetime('now', 'localtime')
      WHERE id = ?
    `).run(
      String(name).trim(),
      cleanBarcode,
      String(category),
      String(unit),
      Number(cost_price) || 0,
      Number(selling_price) || 0,
      newStock,
      Math.max(0, Math.floor(Number(low_stock_threshold) || 0)),
      id
    );

    if (newStock !== existing.stock_qty) {
      db.prepare(`
        INSERT INTO stock_movements (product_id, type, qty_change, note)
        VALUES (?, 'adjustment', ?, 'Edited product stock')
      `).run(id, newStock - existing.stock_qty);
    }

    const updated = db.prepare('SELECT * FROM products WHERE id = ?').get(id);
    res.json(updated);
  } catch (err) {
    if (String(err.message).includes('UNIQUE constraint failed')) {
      return res.status(409).json({ error: 'A product with this barcode/QR code already exists' });
    }
    res.status(500).json({ error: err.message });
  }
});

// Delete product
app.delete('/api/products/:id', (req, res) => {
  try {
    const id = Number(req.params.id);
    const result = db.prepare('DELETE FROM products WHERE id = ?').run(id);
    if (result.changes === 0) {
      return res.status(404).json({ error: 'Product not found' });
    }
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Quick stock-in / adjustment
app.post('/api/products/:id/stock', (req, res) => {
  try {
    const id = Number(req.params.id);
    const { type = 'in', qty, note = '' } = req.body;
    const parsedQty = Math.floor(Number(qty));

    if (!Number.isFinite(parsedQty) || parsedQty <= 0) {
      return res.status(400).json({ error: 'Quantity must be a positive integer' });
    }

    const existing = db.prepare('SELECT * FROM products WHERE id = ?').get(id);
    if (!existing) {
      return res.status(404).json({ error: 'Product not found' });
    }

    let delta = parsedQty;
    let newStock = existing.stock_qty + parsedQty;
    if (type === 'out') {
      delta = -parsedQty;
      newStock = Math.max(0, existing.stock_qty - parsedQty);
    } else if (type === 'adjustment') {
      delta = parsedQty - existing.stock_qty;
      newStock = parsedQty;
    }

    db.exec('BEGIN');
    try {
      db.prepare(`
        UPDATE products
        SET stock_qty = ?, updated_at = datetime('now', 'localtime')
        WHERE id = ?
      `).run(newStock, id);

      db.prepare(`
        INSERT INTO stock_movements (product_id, type, qty_change, note)
        VALUES (?, ?, ?, ?)
      `).run(id, type, delta, note || (type === 'in' ? 'Restock' : 'Stock adjustment'));

      db.exec('COMMIT');
    } catch (e) {
      db.exec('ROLLBACK');
      throw e;
    }

    const updated = db.prepare('SELECT * FROM products WHERE id = ?').get(id);
    res.json(updated);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Sales list
app.get('/api/sales', (req, res) => {
  try {
    const { paymentType = '', status = '', year = '', month = '', limit = 50 } = req.query;
    const conditions = [];
    const params = [];

    if (paymentType && paymentType !== 'all') {
      conditions.push('s.payment_type = ?');
      params.push(paymentType);
    }
    if (status && status !== 'all') {
      conditions.push('s.status = ?');
      params.push(status);
    }
    if (year && year !== 'all') {
      conditions.push("strftime('%Y', s.created_at) = ?");
      params.push(String(year).padStart(4, '0'));
    }
    if (month && month !== 'all') {
      conditions.push("strftime('%m', s.created_at) = ?");
      params.push(String(month).padStart(2, '0'));
    }

    const whereClause = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
    const sales = db.prepare(`
      SELECT s.*,
        (SELECT COUNT(*) FROM sale_items si WHERE si.sale_id = s.id) AS item_count
      FROM sales s
      ${whereClause}
      ORDER BY s.id DESC
      LIMIT ?
    `).all(...params, Math.min(200, Number(limit) || 50));

    const itemsStmt = db.prepare('SELECT * FROM sale_items WHERE sale_id = ?');
    const enriched = sales.map((s) => ({
      ...s,
      items: itemsStmt.all(s.id),
    }));

    res.json(enriched);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Cancel / Void a transaction and restore inventory stock
app.post('/api/sales/:id/cancel', (req, res) => {
  try {
    const id = Number(req.params.id);
    const reason = req.body?.reason ? String(req.body.reason).trim() : 'Cancelled by user';

    const sale = db.prepare('SELECT * FROM sales WHERE id = ?').get(id);
    if (!sale) {
      return res.status(404).json({ error: 'Transaction not found' });
    }
    if (sale.status === 'cancelled') {
      return res.status(400).json({ error: 'Transaction is already cancelled' });
    }

    const items = db.prepare('SELECT * FROM sale_items WHERE sale_id = ?').all(id);

    db.exec('BEGIN');
    try {
      const restoreStock = db.prepare(`
        UPDATE products SET stock_qty = stock_qty + ?, updated_at = datetime('now', 'localtime') WHERE id = ?
      `);
      const insertMovement = db.prepare(`
        INSERT INTO stock_movements (product_id, type, qty_change, note)
        VALUES (?, 'in', ?, ?)
      `);

      for (const item of items) {
        if (item.product_id) {
          restoreStock.run(item.qty, item.product_id);
          insertMovement.run(item.product_id, item.qty, `Cancelled Sale #${id}: ${reason}`);
        }
      }

      if (sale.payment_type === 'utang') {
        db.prepare('DELETE FROM utang_records WHERE sale_id = ?').run(id);
      }

      db.prepare(`
        UPDATE sales
        SET status = 'cancelled', cancel_reason = ?, cancelled_at = datetime('now', 'localtime')
        WHERE id = ?
      `).run(reason, id);

      db.exec('COMMIT');
    } catch (e) {
      db.exec('ROLLBACK');
      throw e;
    }

    const updated = db.prepare('SELECT * FROM sales WHERE id = ?').get(id);
    res.json({ ...updated, items });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Create sale (Cash or Utang)
app.post('/api/sales', (req, res) => {
  try {
    const {
      items = [],
      payment_type = 'cash',
      cash_received = 0,
      customer_name = '',
      customer_phone = '',
      notes = '',
    } = req.body;

    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ error: 'Cart cannot be empty' });
    }
    if (!['cash', 'utang'].includes(payment_type)) {
      return res.status(400).json({ error: 'Invalid payment type' });
    }
    if (payment_type === 'utang' && !String(customer_name).trim()) {
      return res.status(400).json({ error: 'Customer name is required for Utang' });
    }

    db.exec('BEGIN');
    try {
      let totalAmount = 0;
      let totalCost = 0;
      const preparedItems = [];

      const findProduct = db.prepare('SELECT * FROM products WHERE id = ?');
      for (const item of items) {
        const qty = Math.floor(Number(item.qty));
        if (!Number.isFinite(qty) || qty <= 0) {
          throw new Error('Item quantity must be at least 1');
        }
        const product = findProduct.get(Number(item.product_id));
        if (!product) {
          throw new Error(`Product #${item.product_id} not found`);
        }
        if (product.stock_qty < qty) {
          throw new Error(`Insufficient stock for ${product.name} (available: ${product.stock_qty})`);
        }

        const subtotal = Number((product.selling_price * qty).toFixed(2));
        const itemCost = Number((product.cost_price * qty).toFixed(2));
        totalAmount += subtotal;
        totalCost += itemCost;
        preparedItems.push({
          product_id: product.id,
          product_name: product.name,
          qty,
          unit_price: product.selling_price,
          unit_cost: product.cost_price,
          subtotal,
        });
      }

      totalAmount = Number(totalAmount.toFixed(2));
      totalCost = Number(totalCost.toFixed(2));

      let cashReceivedNum = Number(cash_received) || 0;
      let changeAmount = 0;
      if (payment_type === 'cash') {
        if (cashReceivedNum < totalAmount) {
          throw new Error(`Cash received (₱${cashReceivedNum.toFixed(2)}) is less than total (₱${totalAmount.toFixed(2)})`);
        }
        changeAmount = Number((cashReceivedNum - totalAmount).toFixed(2));
      } else {
        cashReceivedNum = 0;
      }

      const saleRes = db.prepare(`
        INSERT INTO sales (total_amount, total_cost, payment_type, cash_received, change_amount, customer_name)
        VALUES (?, ?, ?, ?, ?, ?)
      `).run(
        totalAmount,
        totalCost,
        payment_type,
        cashReceivedNum,
        changeAmount,
        customer_name ? String(customer_name).trim() : null
      );

      const saleId = saleRes.lastInsertRowid;

      const insertItem = db.prepare(`
        INSERT INTO sale_items (sale_id, product_id, product_name, qty, unit_price, unit_cost, subtotal)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `);
      const deductStock = db.prepare(`
        UPDATE products SET stock_qty = stock_qty - ?, updated_at = datetime('now', 'localtime') WHERE id = ?
      `);
      const insertMovement = db.prepare(`
        INSERT INTO stock_movements (product_id, type, qty_change, note)
        VALUES (?, 'sale', ?, ?)
      `);

      for (const pi of preparedItems) {
        insertItem.run(saleId, pi.product_id, pi.product_name, pi.qty, pi.unit_price, pi.unit_cost, pi.subtotal);
        deductStock.run(pi.qty, pi.product_id);
        insertMovement.run(pi.product_id, -pi.qty, `Sale #${saleId}`);
      }

      if (payment_type === 'utang') {
        db.prepare(`
          INSERT INTO utang_records (customer_name, phone, total_owed, paid_amount, status, sale_id, notes)
          VALUES (?, ?, ?, 0, 'unpaid', ?, ?)
        `).run(
          String(customer_name).trim(),
          customer_phone ? String(customer_phone).trim() : null,
          totalAmount,
          saleId,
          notes ? String(notes).trim() : preparedItems.map((i) => `${i.qty}x ${i.product_name}`).join(', ')
        );
      }

      db.exec('COMMIT');

      const sale = db.prepare('SELECT * FROM sales WHERE id = ?').get(saleId);
      const saleItems = db.prepare('SELECT * FROM sale_items WHERE sale_id = ?').all(saleId);
      res.status(201).json({ ...sale, items: saleItems });
    } catch (e) {
      db.exec('ROLLBACK');
      return res.status(400).json({ error: e.message });
    }
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Utang list
app.get('/api/utang', (req, res) => {
  try {
    const { status = '', search = '' } = req.query;
    const conditions = [];
    const params = [];

    if (status && status !== 'all') {
      conditions.push('status = ?');
      params.push(status);
    }
    if (search) {
      conditions.push('(customer_name LIKE ? OR notes LIKE ?)');
      params.push(`%${search}%`, `%${search}%`);
    }

    const whereClause = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
    const records = db.prepare(`
      SELECT * FROM utang_records
      ${whereClause}
      ORDER BY CASE status WHEN 'unpaid' THEN 0 WHEN 'partial' THEN 1 ELSE 2 END, id DESC
    `).all(...params);

    const paymentsStmt = db.prepare('SELECT * FROM utang_payments WHERE utang_id = ? ORDER BY id DESC');
    const enriched = records.map((r) => ({
      ...r,
      balance: Number((r.total_owed - r.paid_amount).toFixed(2)),
      payments: paymentsStmt.all(r.id),
    }));

    res.json(enriched);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Manual utang creation
app.post('/api/utang', (req, res) => {
  try {
    const { customer_name, phone = '', total_owed, notes = '' } = req.body;
    const amount = Number(total_owed);

    if (!customer_name || !String(customer_name).trim()) {
      return res.status(400).json({ error: 'Customer name is required' });
    }
    if (!Number.isFinite(amount) || amount <= 0) {
      return res.status(400).json({ error: 'Amount owed must be greater than 0' });
    }

    const result = db.prepare(`
      INSERT INTO utang_records (customer_name, phone, total_owed, paid_amount, status, notes)
      VALUES (?, ?, ?, 0, 'unpaid', ?)
    `).run(
      String(customer_name).trim(),
      phone ? String(phone).trim() : null,
      Number(amount.toFixed(2)),
      notes ? String(notes).trim() : null
    );

    const created = db.prepare('SELECT * FROM utang_records WHERE id = ?').get(result.lastInsertRowid);
    res.status(201).json({ ...created, balance: created.total_owed, payments: [] });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Record Utang payment
app.post('/api/utang/:id/payments', (req, res) => {
  try {
    const id = Number(req.params.id);
    const amount = Number(req.body.amount);
    if (!Number.isFinite(amount) || amount <= 0) {
      return res.status(400).json({ error: 'Payment amount must be greater than 0' });
    }

    const record = db.prepare('SELECT * FROM utang_records WHERE id = ?').get(id);
    if (!record) {
      return res.status(404).json({ error: 'Utang record not found' });
    }

    const remaining = Number((record.total_owed - record.paid_amount).toFixed(2));
    if (remaining <= 0) {
      return res.status(400).json({ error: 'This utang is already fully paid' });
    }

    const applied = Math.min(amount, remaining);
    const newPaid = Number((record.paid_amount + applied).toFixed(2));
    const newStatus = newPaid >= record.total_owed ? 'paid' : 'partial';

    db.exec('BEGIN');
    try {
      db.prepare('INSERT INTO utang_payments (utang_id, amount) VALUES (?, ?)').run(id, applied);
      db.prepare(`
        UPDATE utang_records
        SET paid_amount = ?, status = ?, updated_at = datetime('now', 'localtime')
        WHERE id = ?
      `).run(newPaid, newStatus, id);
      db.exec('COMMIT');
    } catch (e) {
      db.exec('ROLLBACK');
      throw e;
    }

    const updated = db.prepare('SELECT * FROM utang_records WHERE id = ?').get(id);
    const payments = db.prepare('SELECT * FROM utang_payments WHERE utang_id = ? ORDER BY id DESC').all(id);
    res.json({
      ...updated,
      balance: Number((updated.total_owed - updated.paid_amount).toFixed(2)),
      payments,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Delete utang record
app.delete('/api/utang/:id', (req, res) => {
  try {
    const id = Number(req.params.id);
    const result = db.prepare('DELETE FROM utang_records WHERE id = ?').run(id);
    if (result.changes === 0) {
      return res.status(404).json({ error: 'Utang record not found' });
    }
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Serve built frontend in production
const clientDist = path.join(__dirname, '..', 'client', 'dist');
if (fs.existsSync(clientDist)) {
  app.use(express.static(clientDist));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api/')) return next();
    res.sendFile(path.join(clientDist, 'index.html'));
  });
}

app.listen(PORT, '0.0.0.0', () => {
  console.log(`Sari-Sari POS server running on http://0.0.0.0:${PORT}`);
});
