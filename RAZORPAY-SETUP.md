# Lay's Crunch Lab — Razorpay & Checkout Setup Guide (Phase 4B.4)

## 1. Architecture Overview
- **Frontend (`src/`)**: React 18 + Vite 7 SPA preserving the single persistent Three.js canvas (`Experience.js`). Checkout opens inside `CheckoutModal.jsx` while pausing Lenis cleanly behind it.
- **Backend (`server/`)**: Express REST API (`127.0.0.1:8787` by default, proxied by Vite via `/api`) using Node 24's built-in `node:sqlite` (`WAL` mode + `BEGIN IMMEDIATE` write transactions) and native `node:crypto` HMAC-SHA256 (`timingSafeEqual`).
- **Authoritative Pricing (`shared/catalogPricing.js`)**: All product SKUs, unit prices (`PRICE_UNIT_BAG_PAISE`), 3-Pack bundle pricing (`PRICE_PACK_3_PAISE`), optional shipping, and optional GST taxes are recalculated exclusively on the server in integer paise (`INR`). Any client-submitted totals are ignored.

---

## 2. Environment Variables (`.env`)
Copy `.env.example` to `.env` before configuring credentials:

| Variable | Description | Default / Example |
|---|---|---|
| `PORT` | Express backend port | `8787` |
| `SQLITE_DB_PATH` | SQLite database file path | `server/data/crunchlab.sqlite` |
| `PAYMENT_MODE` | Strict mode guard (`test` or `live`) | `test` |
| `RAZORPAY_KEY_ID` | Razorpay Key ID (`rzp_test_*` in test, `rzp_live_*` in live) | Blank (unconfigured) |
| `RAZORPAY_KEY_SECRET` | **Server-only** Razorpay Key Secret | Blank (never expose in Vite!) |
| `RAZORPAY_WEBHOOK_SECRET` | **Server-only** Webhook HMAC Secret | Blank |
| `PRICE_UNIT_BAG_PAISE` | Single curated bag price in paise | `5000` (₹50) |
| `PRICE_PACK_3_PAISE` | 3-Pack bundle price in paise | `12000` (₹120, saves ₹30) |
| `CHECKOUT_SHIPPING_FEE_PAISE` | Flat delivery fee in paise (optional) | Blank (`Unconfigured / ₹0`) |
| `CHECKOUT_FREE_SHIPPING_THRESHOLD_PAISE` | Merchandise subtotal threshold for free shipping (optional) | Blank |
| `CHECKOUT_TAX_RATE_BPS` | Tax rate in basis points (e.g. `500` = 5.00%, `1200` = 12.00%) | Blank (`Unconfigured / ₹0`) |
| `CHECKOUT_TAX_LABEL` | Display label for tax row | `GST` |

> **Security Guard**: `server/config/env.js` rejects mismatched mode/key combinations (for example `PAYMENT_MODE=live` with an `rzp_test_` key or vice versa) and never exposes `RAZORPAY_KEY_SECRET` or `RAZORPAY_WEBHOOK_SECRET` to any client response.

---

## 3. Razorpay Dashboard Configuration (Required Steps for Live/Test Credentials)
1. **Generate API Keys**:
   - Open **Razorpay Dashboard -> Account & Settings -> API Keys**.
   - Generate **Test Mode** keys (`rzp_test_...`) first and place them in `.env` with `PAYMENT_MODE=test`.
   - When ready for production, generate **Live Mode** keys (`rzp_live_...`) only after merchant KYC verification and update `PAYMENT_MODE=live`.
2. **Configure Webhooks**:
   - Go to **Razorpay Dashboard -> Account & Settings -> Webhooks -> Add New Webhook**.
   - Target URL: `https://<your-domain>/api/webhooks/razorpay` (use a tunnel like ngrok during local webhook testing).
   - Secret: Set a strong webhook secret matching `RAZORPAY_WEBHOOK_SECRET` in `.env`.
   - Active Events to subscribe:
     - `payment.authorized`
     - `payment.captured`
     - `payment.failed`
     - `order.paid`
3. **Shipping & Taxes**:
   - Until `CHECKOUT_SHIPPING_FEE_PAISE` and `CHECKOUT_TAX_RATE_BPS` are defined in `.env`, the backend and Order Review UI transparently show `Not configured (₹0 applied)`.

---

## 4. Database Schema (`server/data/crunchlab.sqlite`)
1. **`orders`**: Stores unique internal `id`, human `order_number` (`CL-YYYYMMDD-XXXXXX`), `idempotency_key`, `cart_hash`, validated customer & address fields, serialized `items_json` & `bundle_summary_json`, server-computed paise totals (`subtotal_paise`, `discount_paise`, `shipping_paise`, `tax_paise`, `total_paise`), gateway reference (`razorpay_order_id`, `razorpay_payment_id`, `razorpay_signature_verified`), `payment_status`, `order_status`, and ISO timestamps.
2. **`payment_attempts`**: Append-only audit log of gateway initialization, verification results, failures (`error_code` / `error_description`), modal cancellations, and webhook confirmations. Zero card numbers, CVVs, or credentials are stored.
3. **`webhook_events`**: Idempotency deduplication table keyed by `x-razorpay-event-id` (or raw payload SHA-256) preventing duplicate state changes on webhook retries.

---

## 5. API Endpoints
- `GET /api/health` — Database & safe gateway readiness check.
- `GET /api/checkout/config` — Public catalog pricing, Indian states list, shipping/tax configuration flags, and safe gateway mode/public `keyId`.
- `POST /api/checkout/quote` — Server-side cart validation (`EMPTY_CART`, `DUPLICATE_FLAVOR`, `UNKNOWN_SKU`, `INVALID_QUANTITY`) and authoritative quote calculation.
- `POST /api/orders` — Transactional order creation/update keyed by `idempotencyKey`.
- `POST /api/payments/razorpay/order` — Creates a Razorpay order (reusing active pending order or creating a new one after retry), or returns explicit `configured: false` status when credentials are missing.
- `POST /api/payments/razorpay/verify` — Verifies HMAC-SHA256 `razorpay_order_id|razorpay_payment_id` via `crypto.timingSafeEqual` and updates order atomically (`PAID` / `CONFIRMED`).
- `POST /api/payments/razorpay/status` — Records failed, dismissed/cancelled, or pending bank authorizations cleanly while preserving order & cart for retry.
- `GET /api/orders/:orderId` — Fetches persisted order details & payment attempts by internal ID or `orderNumber`.
- `POST /api/webhooks/razorpay` — Raw-body HMAC-verified webhook handler with idempotent event deduplication.

---

## 6. Running & Testing
```bash
# Run frontend (Vite :5173) + backend (Express :8787) together
npm run dev

# Run backend API & SQLite security/HMAC/webhook integration suite
npm run test:checkout

# Build frontend production bundle
npm run build
```

