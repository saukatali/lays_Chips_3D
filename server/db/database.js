import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

/**
 * Initializes persistent SQLite database using Node 24's native node:sqlite
 * with WAL journaling, foreign keys, and ACID immediate write transactions.
 */
export function openDatabase(dbPath) {
  if (dbPath !== ':memory:') {
    fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  }

  const db = new DatabaseSync(dbPath);
  db.exec('PRAGMA journal_mode = WAL;');
  db.exec('PRAGMA foreign_keys = ON;');
  db.exec('PRAGMA busy_timeout = 5000;');

  db.exec(`
    CREATE TABLE IF NOT EXISTS orders (
      id TEXT PRIMARY KEY,
      order_number TEXT UNIQUE NOT NULL,
      idempotency_key TEXT UNIQUE NOT NULL,
      cart_hash TEXT NOT NULL,

      customer_name TEXT NOT NULL,
      customer_email TEXT NOT NULL,
      customer_phone TEXT NOT NULL,
      address_line1 TEXT NOT NULL,
      address_line2 TEXT NOT NULL,
      city TEXT NOT NULL,
      state TEXT NOT NULL,
      postal_code TEXT NOT NULL,
      delivery_instructions TEXT NOT NULL DEFAULT '',

      items_json TEXT NOT NULL,
      bundle_summary_json TEXT NOT NULL,

      currency TEXT NOT NULL DEFAULT 'INR',
      subtotal_paise INTEGER NOT NULL,
      discount_paise INTEGER NOT NULL,
      shipping_paise INTEGER NOT NULL,
      tax_paise INTEGER NOT NULL,
      total_paise INTEGER NOT NULL,
      shipping_configured INTEGER NOT NULL DEFAULT 0,
      tax_configured INTEGER NOT NULL DEFAULT 0,

      payment_provider TEXT NOT NULL DEFAULT 'razorpay',
      payment_mode TEXT NOT NULL,
      razorpay_order_id TEXT UNIQUE,
      razorpay_payment_id TEXT,
      razorpay_signature_verified INTEGER NOT NULL DEFAULT 0,

      payment_status TEXT NOT NULL DEFAULT 'PENDING',
      order_status TEXT NOT NULL DEFAULT 'AWAITING_PAYMENT',
      failure_reason TEXT,

      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_orders_rzp_order
      ON orders (razorpay_order_id);

    CREATE INDEX IF NOT EXISTS idx_orders_created_at
      ON orders (created_at);

    CREATE TABLE IF NOT EXISTS payment_attempts (
      id TEXT PRIMARY KEY,
      order_id TEXT NOT NULL,
      razorpay_order_id TEXT,
      razorpay_payment_id TEXT,
      status TEXT NOT NULL,
      error_code TEXT,
      error_description TEXT,
      source TEXT NOT NULL,
      created_at TEXT NOT NULL,
      FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_attempts_order_id
      ON payment_attempts (order_id);

    CREATE TABLE IF NOT EXISTS webhook_events (
      event_id TEXT PRIMARY KEY,
      event_type TEXT NOT NULL,
      razorpay_order_id TEXT,
      razorpay_payment_id TEXT,
      signature_verified INTEGER NOT NULL DEFAULT 0,
      processed INTEGER NOT NULL DEFAULT 0,
      received_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_webhooks_order_id
      ON webhook_events (razorpay_order_id);
  `);

  return db;
}

/**
 * Executes `fn` inside an atomic SQLite IMMEDIATE write transaction so concurrent
 * payment verification callbacks or duplicate webhooks cannot race.
 */
export function withTransaction(db, fn) {
  db.exec('BEGIN IMMEDIATE;');
  try {
    const result = fn();
    db.exec('COMMIT;');
    return result;
  } catch (err) {
    try {
      db.exec('ROLLBACK;');
    } catch {
      // ignore rollback error after primary failure
    }
    throw err;
  }
}

export function hydrateOrderRow(row, attempts = []) {
  if (!row) return null;
  return {
    id: row.id,
    orderNumber: row.order_number,
    idempotencyKey: row.idempotency_key,
    cartHash: row.cart_hash,
    customer: {
      fullName: row.customer_name,
      email: row.customer_email,
      phone: row.customer_phone,
      addressLine1: row.address_line1,
      addressLine2: row.address_line2,
      city: row.city,
      state: row.state,
      postalCode: row.postal_code,
      deliveryInstructions: row.delivery_instructions || '',
    },
    items: JSON.parse(row.items_json),
    bundleSummary: JSON.parse(row.bundle_summary_json),
    currency: row.currency,
    subtotalPaise: row.subtotal_paise,
    discountPaise: row.discount_paise,
    shippingPaise: row.shipping_paise,
    taxPaise: row.tax_paise,
    totalPaise: row.total_paise,
    shippingConfigured: Boolean(row.shipping_configured),
    taxConfigured: Boolean(row.tax_configured),
    paymentProvider: row.payment_provider,
    paymentMode: row.payment_mode,
    razorpayOrderId: row.razorpay_order_id || null,
    razorpayPaymentId: row.razorpay_payment_id || null,
    razorpaySignatureVerified: Boolean(row.razorpay_signature_verified),
    paymentStatus: row.payment_status,
    orderStatus: row.order_status,
    failureReason: row.failure_reason || null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    paymentAttempts: attempts.map((a) => ({
      id: a.id,
      razorpayOrderId: a.razorpay_order_id || null,
      razorpayPaymentId: a.razorpay_payment_id || null,
      status: a.status,
      errorCode: a.error_code || null,
      errorDescription: a.error_description || null,
      source: a.source,
      createdAt: a.created_at,
    })),
  };
}

export function getOrderWithAttempts(db, orderId) {
  const row = db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId);
  if (!row) return null;
  const attempts = db
    .prepare('SELECT * FROM payment_attempts WHERE order_id = ? ORDER BY created_at DESC')
    .all(orderId);
  return hydrateOrderRow(row, attempts);
}

export function findOrderByRazorpayOrderId(db, rzpOrderId) {
  if (!rzpOrderId) return null;
  const row = db.prepare('SELECT * FROM orders WHERE razorpay_order_id = ?').get(rzpOrderId);
  return row ? getOrderWithAttempts(db, row.id) : null;
}

