import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, before, test } from 'node:test';
import { createApp } from '../app.js';

function signCheckout({ orderId, paymentId, secret }) {
  return crypto
    .createHmac('sha256', secret)
    .update(`${orderId}|${paymentId}`)
    .digest('hex');
}

function signWebhook({ rawBody, secret }) {
  return crypto.createHmac('sha256', secret).update(rawBody).digest('hex');
}

async function startTestServer(envOverrides = {}, options = {}) {
  let orderCounter = 0;
  const mockGatewayFactory =
    options.useMockGateway === false
      ? undefined
      : () => ({
          orders: {
            async create(payload) {
              orderCounter += 1;
              return {
                id: `order_test_mock_${orderCounter}_${Date.now()}`,
                amount: payload.amount,
                currency: payload.currency,
                receipt: payload.receipt,
                status: 'created',
              };
            },
          },
        });

  const instance = createApp({
    envOverrides,
    razorpayClientFactory: mockGatewayFactory,
  });

  const server = await new Promise((resolve) => {
    const s = instance.app.listen(0, '127.0.0.1', () => resolve(s));
  });
  const addr = server.address();
  const baseUrl = `http://127.0.0.1:${addr.port}`;

  return {
    baseUrl,
    db: instance.db,
    close: () =>
      new Promise((resolve) => {
        server.close(() => {
          try {
            instance.db.close();
          } catch {
            // ignore
          }
          resolve();
        });
      }),
  };
}

const VALID_CUSTOMER = {
  fullName: 'Aarav Sharma',
  email: 'aarav.sharma@example.in',
  phone: '+91 98765 43210',
  addressLine1: '14 Marine Drive, Churchgate',
  addressLine2: 'Flat 6B, Sea View Residency',
  city: 'Mumbai',
  state: 'Maharashtra',
  postalCode: '400020',
  deliveryInstructions: 'Leave with building concierge.',
};

const VALID_3_SLOTS = ['flamin-hot', 'classic', 'barbecue'];

const TEST_SECRET = 'test_secret_not_real_123456';
const TEST_WEBHOOK_SECRET = 'test_webhook_secret_123456';

let tmpDir;
let dbFile;
let ctx;

before(async () => {
  tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'crunchlab-checkout-test-'));
  dbFile = path.join(tmpDir, 'orders.sqlite');
  ctx = await startTestServer({
    dbPath: dbFile,
    NODE_ENV: 'test',
    PAYMENT_MODE: 'test',
    RAZORPAY_KEY_ID: 'rzp_test_syntheticOnly00',
    RAZORPAY_KEY_SECRET: TEST_SECRET,
    RAZORPAY_WEBHOOK_SECRET: TEST_WEBHOOK_SECRET,
    PRICE_UNIT_BAG_PAISE: '5000',
    PRICE_PACK_3_PAISE: '12000',
    CHECKOUT_SHIPPING_FEE_PAISE: '',
    CHECKOUT_TAX_RATE_BPS: '',
  });
});

after(async () => {
  await ctx?.close();
  if (tmpDir) {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('1 & 4. Empty cart, duplicate flavor, bad SKU, and invalid quantity rejection', async () => {
  const emptyQuote = await fetch(`${ctx.baseUrl}/api/checkout/quote`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ selectionSlots: [null, null, null], packQuantity: 1 }),
  });
  assert.equal(emptyQuote.status, 400);
  const emptyJson = await emptyQuote.json();
  assert.equal(emptyJson.code, 'EMPTY_CART');

  const emptyOrder = await fetch(`${ctx.baseUrl}/api/orders`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      selectionSlots: [],
      packQuantity: 1,
      customer: VALID_CUSTOMER,
      idempotencyKey: `idem_empty_${Date.now()}`,
    }),
  });
  assert.equal(emptyOrder.status, 400);

  const badQty = await fetch(`${ctx.baseUrl}/api/checkout/quote`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ selectionSlots: VALID_3_SLOTS, packQuantity: 99 }),
  });
  assert.equal(badQty.status, 400);
  assert.equal((await badQty.json()).code, 'INVALID_QUANTITY');

  const dupFlavor = await fetch(`${ctx.baseUrl}/api/checkout/quote`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ selectionSlots: ['classic', 'classic', null], packQuantity: 1 }),
  });
  assert.equal(dupFlavor.status, 400);
  assert.equal((await dupFlavor.json()).code, 'DUPLICATE_FLAVOR');
});

test('2, 3 & 5. Customer validation, server-side total recalculation, and unconfigured shipping/tax clarity', async () => {
  const invalidRes = await fetch(`${ctx.baseUrl}/api/orders`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      selectionSlots: VALID_3_SLOTS,
      packQuantity: 1,
      customer: {
        fullName: 'A',
        email: 'bad-email',
        phone: '12345',
        addressLine1: 'ab',
        addressLine2: '',
        city: 'M',
        state: 'InvalidState',
        postalCode: '0001',
      },
      idempotencyKey: `idem_invalid_${Date.now()}`,
    }),
  });
  assert.equal(invalidRes.status, 400);
  const invalidJson = await invalidRes.json();
  assert.equal(invalidJson.code, 'INVALID_CUSTOMER_DETAILS');
  assert.ok(invalidJson.errors.email);
  assert.ok(invalidJson.errors.phone);
  assert.ok(invalidJson.errors.postalCode);
  assert.ok(invalidJson.errors.state);

  // Tamper client price & total — server MUST ignore and calculate 2 * ₹120 = 24000 paise
  const forgedRes = await fetch(`${ctx.baseUrl}/api/orders`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      selectionSlots: VALID_3_SLOTS,
      packQuantity: 2,
      totalPaise: 1,
      discountPaise: 999999,
      shippingPaise: 0,
      customer: VALID_CUSTOMER,
      idempotencyKey: `idem_tamper_${Date.now()}`,
    }),
  });
  assert.equal(forgedRes.status, 201);
  const { order } = await forgedRes.json();
  assert.equal(order.subtotalPaise, 30000);
  assert.equal(order.discountPaise, 6000);
  assert.equal(order.shippingPaise, 0);
  assert.equal(order.taxPaise, 0);
  assert.equal(order.shippingConfigured, false);
  assert.equal(order.taxConfigured, false);
  assert.equal(order.totalPaise, 24000);
});

test('5b. Configurable shipping & GST tax rules calculate accurately when enabled', async () => {
  const taxTmp = fs.mkdtempSync(path.join(os.tmpdir(), 'crunchlab-tax-test-'));
  const taxSrv = await startTestServer({
    dbPath: path.join(taxTmp, 'tax.sqlite'),
    NODE_ENV: 'test',
    PRICE_UNIT_BAG_PAISE: '5000',
    PRICE_PACK_3_PAISE: '12000',
    CHECKOUT_SHIPPING_FEE_PAISE: '4000',
    CHECKOUT_FREE_SHIPPING_THRESHOLD_PAISE: '50000',
    CHECKOUT_TAX_RATE_BPS: '500',
    CHECKOUT_TAX_LABEL: 'GST (5%)',
  });
  try {
    const res = await fetch(`${taxSrv.baseUrl}/api/checkout/quote`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ selectionSlots: VALID_3_SLOTS, packQuantity: 1 }),
    });
    assert.equal(res.status, 200);
    const q = await res.json();
    assert.equal(q.pricing.merchandiseTotalPaise, 12000);
    assert.equal(q.pricing.shipping.configured, true);
    assert.equal(q.pricing.shipping.amountPaise, 4000);
    assert.equal(q.pricing.tax.configured, true);
    assert.equal(q.pricing.tax.amountPaise, 600); // 5% of ₹120 = ₹6 = 600 paise
    assert.equal(q.pricing.totalPaise, 16600);
  } finally {
    await taxSrv.close();
    fs.rmSync(taxTmp, { recursive: true, force: true });
  }
});

test('6, 9, 11 & 12. Payment order creation, invalid signature rejection, valid HMAC verification, idempotency, and DB persistence', async () => {
  const idem = `idem_flow_${Date.now()}`;
  const createRes = await fetch(`${ctx.baseUrl}/api/orders`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      selectionSlots: VALID_3_SLOTS,
      packQuantity: 1,
      customer: VALID_CUSTOMER,
      idempotencyKey: idem,
    }),
  });
  assert.equal(createRes.status, 201);
  const { order } = await createRes.json();

  const payInitRes = await fetch(`${ctx.baseUrl}/api/payments/razorpay/order`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ orderId: order.id }),
  });
  assert.equal(payInitRes.status, 200);
  const payInit = await payInitRes.json();
  assert.equal(payInit.configured, true);
  assert.equal(payInit.amountPaise, 12000);

  // Invalid signature must fail & NOT confirm order
  const badVerify = await fetch(`${ctx.baseUrl}/api/payments/razorpay/verify`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      orderId: order.id,
      razorpay_order_id: payInit.razorpayOrderId,
      razorpay_payment_id: 'pay_test_fake_1',
      razorpay_signature: '0'.repeat(64),
    }),
  });
  assert.equal(badVerify.status, 400);
  const badJson = await badVerify.json();
  assert.equal(badJson.code, 'INVALID_SIGNATURE');
  assert.equal(badJson.order.paymentStatus, 'FAILED');

  // Re-initialize after failed signature (retry flow on same orderId!) -> Scenario 13
  const retryInit = await fetch(`${ctx.baseUrl}/api/payments/razorpay/order`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ orderId: order.id }),
  });
  assert.equal(retryInit.status, 200);
  const retryPay = await retryInit.json();
  assert.notEqual(retryPay.razorpayOrderId, payInit.razorpayOrderId);

  // Valid HMAC signature confirms order atomically
  const rzpPaymentId = 'pay_test_verified_001';
  const validSig = signCheckout({
    orderId: retryPay.razorpayOrderId,
    paymentId: rzpPaymentId,
    secret: TEST_SECRET,
  });

  const okVerify = await fetch(`${ctx.baseUrl}/api/payments/razorpay/verify`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      orderId: order.id,
      razorpay_order_id: retryPay.razorpayOrderId,
      razorpay_payment_id: rzpPaymentId,
      razorpay_signature: validSig,
    }),
  });
  assert.equal(okVerify.status, 200);
  const okJson = await okVerify.json();
  assert.equal(okJson.verified, true);
  assert.equal(okJson.order.paymentStatus, 'PAID');
  assert.equal(okJson.order.orderStatus, 'CONFIRMED');
  assert.equal(okJson.order.razorpaySignatureVerified, true);

  // Duplicate verification idempotency + duplicate payment order block
  const dupVerify = await fetch(`${ctx.baseUrl}/api/payments/razorpay/verify`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      orderId: order.id,
      razorpay_order_id: retryPay.razorpayOrderId,
      razorpay_payment_id: rzpPaymentId,
      razorpay_signature: validSig,
    }),
  });
  assert.equal(dupVerify.status, 200);
  assert.equal((await dupVerify.json()).duplicate, true);

  const blockedRePay = await fetch(`${ctx.baseUrl}/api/payments/razorpay/order`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ orderId: order.id }),
  });
  assert.equal(blockedRePay.status, 409);

  // Confirm DB persistence on fresh GET query
  const fetchOrder = await fetch(`${ctx.baseUrl}/api/orders/${order.orderNumber}`);
  assert.equal(fetchOrder.status, 200);
  const fetchedJson = await fetchOrder.json();
  assert.equal(fetchedJson.order.id, order.id);
  assert.equal(fetchedJson.order.paymentStatus, 'PAID');
});

test('7, 8 & 10. Cancelled payment, failed payment, webhook HMAC verification, and duplicate webhook idempotency', async () => {
  const createRes = await fetch(`${ctx.baseUrl}/api/orders`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      selectionSlots: ['sour-cream-onion', 'salt-vinegar', 'all-dressed'],
      packQuantity: 1,
      customer: VALID_CUSTOMER,
      idempotencyKey: `idem_webhook_${Date.now()}`,
    }),
  });
  const { order } = await createRes.json();

  const initRes = await fetch(`${ctx.baseUrl}/api/payments/razorpay/order`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ orderId: order.id }),
  });
  const initData = await initRes.json();

  // Cancelled modal status keeps order unpaid
  const cancelRes = await fetch(`${ctx.baseUrl}/api/payments/razorpay/status`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      orderId: order.id,
      status: 'CANCELLED',
      reason: 'User closed Razorpay modal.',
    }),
  });
  assert.equal(cancelRes.status, 200);
  assert.equal((await cancelRes.json()).order.paymentStatus, 'CANCELLED');

  // Re-initialize for webhook payment.captured test
  const retryInit = await (
    await fetch(`${ctx.baseUrl}/api/payments/razorpay/order`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ orderId: order.id }),
    })
  ).json();

  const webhookPayload = JSON.stringify({
    event: 'payment.captured',
    payload: {
      payment: {
        entity: {
          id: 'pay_webhook_cap_77',
          order_id: retryInit.razorpayOrderId,
          amount: 12000,
          currency: 'INR',
          status: 'captured',
        },
      },
    },
  });

  // Invalid webhook signature rejected
  const badWh = await fetch(`${ctx.baseUrl}/api/webhooks/razorpay`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-razorpay-signature': 'deadbeef',
      'x-razorpay-event-id': 'evt_bad_1',
    },
    body: webhookPayload,
  });
  assert.equal(badWh.status, 400);

  // Valid webhook processed once
  const validWhSig = signWebhook({
    rawBody: Buffer.from(webhookPayload, 'utf8'),
    secret: TEST_WEBHOOK_SECRET,
  });
  const goodWh1 = await fetch(`${ctx.baseUrl}/api/webhooks/razorpay`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-razorpay-signature': validWhSig,
      'x-razorpay-event-id': 'evt_good_cap_77',
    },
    body: webhookPayload,
  });
  assert.equal(goodWh1.status, 200);
  const wh1Json = await goodWh1.json();
  assert.equal(wh1Json.duplicate, false);

  // Duplicate webhook idempotency returns duplicate: true and does not alter state twice
  const goodWh2 = await fetch(`${ctx.baseUrl}/api/webhooks/razorpay`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-razorpay-signature': validWhSig,
      'x-razorpay-event-id': 'evt_good_cap_77',
    },
    body: webhookPayload,
  });
  assert.equal(goodWh2.status, 200);
  assert.equal((await goodWh2.json()).duplicate, true);

  const afterWhOrder = await (await fetch(`${ctx.baseUrl}/api/orders/${order.id}`)).json();
  assert.equal(afterWhOrder.order.paymentStatus, 'PAID');
  assert.equal(afterWhOrder.order.orderStatus, 'CONFIRMED');
});

test('14. Unconfigured merchant credentials never simulate a paid transaction', async () => {
  const uncfgTmp = fs.mkdtempSync(path.join(os.tmpdir(), 'crunchlab-uncfg-test-'));
  const uncfgSrv = await startTestServer(
    {
      dbPath: path.join(uncfgTmp, 'uncfg.sqlite'),
      NODE_ENV: 'test',
      PAYMENT_MODE: 'test',
      RAZORPAY_KEY_ID: '',
      RAZORPAY_KEY_SECRET: '',
      RAZORPAY_WEBHOOK_SECRET: '',
    },
    { useMockGateway: false }
  );

  try {
    const createRes = await fetch(`${uncfgSrv.baseUrl}/api/orders`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        selectionSlots: VALID_3_SLOTS,
        packQuantity: 1,
        customer: VALID_CUSTOMER,
        idempotencyKey: `idem_uncfg_${Date.now()}`,
      }),
    });
    assert.equal(createRes.status, 201);
    const { order } = await createRes.json();

    const initRes = await fetch(`${uncfgSrv.baseUrl}/api/payments/razorpay/order`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ orderId: order.id }),
    });
    assert.equal(initRes.status, 200);
    const initJson = await initRes.json();
    assert.equal(initJson.configured, false);
    assert.equal(initJson.order.paymentStatus, 'CREDENTIALS_REQUIRED');
    assert.equal(initJson.order.orderStatus, 'AWAITING_PAYMENT');
    assert.ok(initJson.setupRequired.includes('RAZORPAY_KEY_ID'));

    // Verify endpoint MUST refuse to validate payments when unconfigured
    const verifyRes = await fetch(`${uncfgSrv.baseUrl}/api/payments/razorpay/verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        orderId: order.id,
        razorpay_order_id: 'fake',
        razorpay_payment_id: 'fake',
        razorpay_signature: 'fake',
      }),
    });
    assert.equal(verifyRes.status, 503);
    assert.equal((await verifyRes.json()).code, 'GATEWAY_UNCONFIGURED');
  } finally {
    await uncfgSrv.close();
    fs.rmSync(uncfgTmp, { recursive: true, force: true });
  }
});

test('15. Unlimited cart supports >3 singles with no fake bundle discount and mixed 3-Pack bundles', async () => {
  // 6 individual Shop bags (1 each) -> ₹50 * 6 = ₹300, ₹0 bundle discount
  const sixSinglesRes = await fetch(`${ctx.baseUrl}/api/checkout/quote`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      cartItems: [
        { kind: 'single', flavorId: 'classic', quantity: 1 },
        { kind: 'single', flavorId: 'sour-cream-onion', quantity: 1 },
        { kind: 'single', flavorId: 'barbecue', quantity: 1 },
        { kind: 'single', flavorId: 'salt-vinegar', quantity: 1 },
        { kind: 'single', flavorId: 'flamin-hot', quantity: 1 },
        { kind: 'single', flavorId: 'cheddar-sour-cream', quantity: 1 },
      ],
    }),
  });
  assert.equal(sixSinglesRes.status, 200);
  const sixQuote = await sixSinglesRes.json();
  assert.equal(sixQuote.items.length, 6);
  assert.equal(sixQuote.bundleSummary.totalItemCount, 6);
  assert.equal(sixQuote.pricing.subtotalPaise, 30000);
  assert.equal(sixQuote.pricing.discountPaise, 0);
  assert.equal(sixQuote.pricing.totalPaise, 30000);

  // Mixed cart: 2x classic single (₹100) + 1x bbq single (₹50) + 2x custom 3-Pack bundle (₹240, ₹60 off ₹300)
  // Subtotal = ₹100 + ₹50 + ₹300 = ₹450 | Discount = ₹60 | Total = ₹390
  const mixedRes = await fetch(`${ctx.baseUrl}/api/orders`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      cartItems: [
        { kind: 'single', flavorId: 'classic', quantity: 2 },
        { kind: 'single', flavorId: 'barbecue', quantity: 1 },
        {
          kind: 'pack3',
          flavorIds: ['flamin-hot', 'salt-vinegar', 'all-dressed'],
          quantity: 2,
        },
      ],
      customer: VALID_CUSTOMER,
      idempotencyKey: `idem_mixed_cart_${Date.now()}`,
    }),
  });
  assert.equal(mixedRes.status, 201);
  const mixedOrder = (await mixedRes.json()).order;
  assert.equal(mixedOrder.items.length, 3);
  assert.equal(mixedOrder.subtotalPaise, 45000);
  assert.equal(mixedOrder.discountPaise, 6000);
  assert.equal(mixedOrder.totalPaise, 39000);

  // Reject duplicate flavor inside a pack3 entry
  const badPackRes = await fetch(`${ctx.baseUrl}/api/checkout/quote`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      cartItems: [
        { kind: 'pack3', flavorIds: ['classic', 'classic', 'barbecue'], quantity: 1 },
      ],
    }),
  });
  assert.equal(badPackRes.status, 400);

  // Reject oversized single bag quantity (> 25)
  const badQtyRes = await fetch(`${ctx.baseUrl}/api/checkout/quote`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      cartItems: [{ kind: 'single', flavorId: 'classic', quantity: 99 }],
    }),
  });
  assert.equal(badQtyRes.status, 400);
});

test('16. Production Express 5 startup, SPA fallback, security headers, and zero secret exposure', async () => {
  // Verify public config & health responses never expose secret credentials
  const healthRes = await fetch(`${ctx.baseUrl}/api/health`);
  assert.equal(healthRes.status, 200);
  assert.equal(healthRes.headers.get('x-content-type-options'), 'nosniff');
  const healthText = await healthRes.text();
  assert.ok(!healthText.includes(TEST_SECRET), 'Health must never expose keySecret');
  assert.ok(!healthText.includes(TEST_WEBHOOK_SECRET), 'Health must never expose webhookSecret');

  const cfgRes = await fetch(`${ctx.baseUrl}/api/checkout/config`);
  assert.equal(cfgRes.status, 200);
  const cfgText = await cfgRes.text();
  assert.ok(!cfgText.includes(TEST_SECRET), 'Config must never expose keySecret');
  assert.ok(!cfgText.includes(TEST_WEBHOOK_SECRET), 'Config must never expose webhookSecret');

  // Boot Express app cleanly in NODE_ENV=production (verifies Express 5 SPA route syntax)
  const prodTmp = fs.mkdtempSync(path.join(os.tmpdir(), 'crunchlab-prod-test-'));
  const prodSrv = await startTestServer(
    {
      dbPath: path.join(prodTmp, 'prod.sqlite'),
      NODE_ENV: 'production',
      PAYMENT_MODE: 'test',
      RAZORPAY_KEY_ID: '',
      RAZORPAY_KEY_SECRET: '',
      RAZORPAY_WEBHOOK_SECRET: '',
    },
    { useMockGateway: false }
  );

  try {
    const prodHealth = await fetch(`${prodSrv.baseUrl}/api/health`);
    assert.equal(prodHealth.status, 200);
    const spaFallback = await fetch(`${prodSrv.baseUrl}/some-client-route`);
    if (fs.existsSync(path.resolve(process.cwd(), 'dist', 'index.html'))) {
      assert.equal(spaFallback.status, 200);
      assert.ok((await spaFallback.text()).includes('<div id="root">'));
    }
  } finally {
    await prodSrv.close();
    fs.rmSync(prodTmp, { recursive: true, force: true });
  }
});



