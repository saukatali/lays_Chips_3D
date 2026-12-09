import crypto from 'node:crypto';
import express from 'express';
import {
  CATALOG_SKUS,
  CURRENCY_CODE,
  INDIAN_STATES,
} from '../../shared/catalogPricing.js';
import {
  findOrderByRazorpayOrderId,
  getOrderWithAttempts,
  withTransaction,
} from '../db/database.js';
import { getSafeGatewaySummary } from '../config/env.js';
import { validateAndPriceCart } from '../services/pricingService.js';
import { validateCustomerDetails } from '../services/validationService.js';

function createOrderNumber() {
  const datePart = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  const randPart = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `CL-${datePart}-${randPart}`;
}

function createId(prefix) {
  return `${prefix}_${crypto.randomUUID()}`;
}

export function createCheckoutRouter({ db, config, razorpayService }) {
  const router = express.Router();
  const jsonParser = express.json({ limit: '64kb' });

  router.get('/health', (req, res) => {
    try {
      db.prepare('SELECT 1 AS ok').get();
      res.json({
        status: 'ok',
        db: 'connected',
        gateway: getSafeGatewaySummary(config),
        timestamp: new Date().toISOString(),
      });
    } catch (err) {
      res.status(500).json({ status: 'error', message: 'Database health check failed.' });
    }
  });

  router.get('/checkout/config', (req, res) => {
    res.json({
      currency: CURRENCY_CODE,
      skus: CATALOG_SKUS,
      pricing: {
        unitBagPaise: config.pricing.unitBagPaise,
        pack3PricePaise: config.pricing.pack3PricePaise,
        pack3ComparePaise: config.pricing.unitBagPaise * 3,
        pack3SavingsPaise: Math.max(0, config.pricing.unitBagPaise * 3 - config.pricing.pack3PricePaise),
      },
      shipping: {
        configured: config.shipping.configured,
        feePaise: config.shipping.feePaise,
        freeThresholdPaise: config.shipping.freeThresholdPaise,
      },
      tax: {
        configured: config.tax.configured,
        rateBps: config.tax.rateBps,
        label: config.tax.label,
      },
      states: INDIAN_STATES,
      gateway: getSafeGatewaySummary(config),
    });
  });

  router.post('/checkout/quote', jsonParser, (req, res) => {
    const priced = validateAndPriceCart(req.body, config);
    if (!priced.ok) {
      return res.status(400).json({
        ok: false,
        code: priced.code,
        message: priced.message,
      });
    }

    return res.json({
      ok: true,
      currency: priced.currency,
      items: priced.items,
      bundleSummary: priced.bundleSummary,
      pricing: priced.pricing,
      cartHash: priced.cartHash,
    });
  });

  router.post('/orders', jsonParser, (req, res) => {
    const priced = validateAndPriceCart(req.body, config);
    if (!priced.ok) {
      return res.status(400).json({
        ok: false,
        code: priced.code,
        message: priced.message,
      });
    }

    const customerResult = validateCustomerDetails(req.body?.customer);
    if (!customerResult.ok) {
      return res.status(400).json({
        ok: false,
        code: 'INVALID_CUSTOMER_DETAILS',
        message: customerResult.message,
        errors: customerResult.errors,
      });
    }

    const rawIdemKey =
      typeof req.body?.idempotencyKey === 'string' ? req.body.idempotencyKey.trim() : '';
    const idempotencyKey =
      rawIdemKey.length >= 8 && rawIdemKey.length <= 120
        ? rawIdemKey
        : `idem_${crypto.randomUUID()}`;

    const c = customerResult.value;
    const now = new Date().toISOString();

    try {
      const outcome = withTransaction(db, () => {
        const existing = db
          .prepare('SELECT * FROM orders WHERE idempotency_key = ?')
          .get(idempotencyKey);

        if (existing) {
          if (existing.payment_status === 'PAID') {
            return { status: 409, error: { ok: false, code: 'ORDER_ALREADY_PAID', message: 'This checkout session has already been paid and confirmed.' } };
          }

          // Update unpaid existing session cleanly in place without creating duplicates
          db.prepare(`
            UPDATE orders SET
              cart_hash = ?,
              customer_name = ?,
              customer_email = ?,
              customer_phone = ?,
              address_line1 = ?,
              address_line2 = ?,
              city = ?,
              state = ?,
              postal_code = ?,
              delivery_instructions = ?,
              items_json = ?,
              bundle_summary_json = ?,
              subtotal_paise = ?,
              discount_paise = ?,
              shipping_paise = ?,
              tax_paise = ?,
              total_paise = ?,
              shipping_configured = ?,
              tax_configured = ?,
              razorpay_order_id = CASE WHEN total_paise = ? THEN razorpay_order_id ELSE NULL END,
              payment_mode = ?,
              updated_at = ?
            WHERE id = ?
          `).run(
            priced.cartHash,
            c.fullName,
            c.email,
            c.phone,
            c.addressLine1,
            c.addressLine2,
            c.city,
            c.state,
            c.postalCode,
            c.deliveryInstructions,
            JSON.stringify(priced.items),
            JSON.stringify(priced.bundleSummary),
            priced.pricing.subtotalPaise,
            priced.pricing.discountPaise,
            priced.pricing.shipping.amountPaise,
            priced.pricing.tax.amountPaise,
            priced.pricing.totalPaise,
            config.shipping.configured ? 1 : 0,
            config.tax.configured ? 1 : 0,
            priced.pricing.totalPaise,
            config.razorpay.configured ? config.paymentMode : 'unconfigured',
            now,
            existing.id
          );

          return {
            status: 200,
            body: { ok: true, reused: true, order: getOrderWithAttempts(db, existing.id) },
          };
        }

        const orderId = createId('cl_ord');
        const orderNumber = createOrderNumber();
        const initialPaymentStatus = config.razorpay.configured
          ? 'PENDING'
          : 'CREDENTIALS_REQUIRED';

        db.prepare(`
          INSERT INTO orders (
            id, order_number, idempotency_key, cart_hash,
            customer_name, customer_email, customer_phone,
            address_line1, address_line2, city, state, postal_code, delivery_instructions,
            items_json, bundle_summary_json,
            currency, subtotal_paise, discount_paise, shipping_paise, tax_paise, total_paise,
            shipping_configured, tax_configured,
            payment_provider, payment_mode, payment_status, order_status,
            created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `).run(
          orderId,
          orderNumber,
          idempotencyKey,
          priced.cartHash,
          c.fullName,
          c.email,
          c.phone,
          c.addressLine1,
          c.addressLine2,
          c.city,
          c.state,
          c.postalCode,
          c.deliveryInstructions,
          JSON.stringify(priced.items),
          JSON.stringify(priced.bundleSummary),
          priced.currency,
          priced.pricing.subtotalPaise,
          priced.pricing.discountPaise,
          priced.pricing.shipping.amountPaise,
          priced.pricing.tax.amountPaise,
          priced.pricing.totalPaise,
          config.shipping.configured ? 1 : 0,
          config.tax.configured ? 1 : 0,
          'razorpay',
          config.razorpay.configured ? config.paymentMode : 'unconfigured',
          initialPaymentStatus,
          'AWAITING_PAYMENT',
          now,
          now
        );

        return {
          status: 201,
          body: { ok: true, reused: false, order: getOrderWithAttempts(db, orderId) },
        };
      });

      if (outcome.error) {
        return res.status(outcome.status).json(outcome.error);
      }
      return res.status(outcome.status).json(outcome.body);
    } catch (err) {
      console.error('[CHECKOUT] Failed to persist order:', err.message);
      return res.status(500).json({
        ok: false,
        code: 'ORDER_CREATION_FAILED',
        message: 'Could not create your order right now. Please try again.',
      });
    }
  });

  router.get('/orders/:orderId', (req, res) => {
    const idParam = String(req.params.orderId || '').trim();
    if (!idParam || idParam.length > 100) {
      return res.status(400).json({ ok: false, code: 'INVALID_ORDER_ID', message: 'Invalid order reference.' });
    }

    const row =
      db.prepare('SELECT id FROM orders WHERE id = ?').get(idParam) ||
      db.prepare('SELECT id FROM orders WHERE order_number = ?').get(idParam);

    if (!row) {
      return res.status(404).json({ ok: false, code: 'ORDER_NOT_FOUND', message: 'Order not found.' });
    }

    return res.json({ ok: true, order: getOrderWithAttempts(db, row.id) });
  });

  router.post('/payments/razorpay/order', jsonParser, async (req, res) => {
    const orderId = typeof req.body?.orderId === 'string' ? req.body.orderId.trim() : '';
    if (!orderId) {
      return res.status(400).json({ ok: false, code: 'MISSING_ORDER_ID', message: 'Internal orderId is required.' });
    }

    const order = getOrderWithAttempts(db, orderId);
    if (!order) {
      return res.status(404).json({ ok: false, code: 'ORDER_NOT_FOUND', message: 'Order not found.' });
    }

    if (order.paymentStatus === 'PAID') {
      return res.status(409).json({
        ok: false,
        code: 'ORDER_ALREADY_PAID',
        message: 'This order is already paid and confirmed.',
        order,
      });
    }

    if (config.razorpay.modeMismatch) {
      return res.status(500).json({
        ok: false,
        code: 'PAYMENT_MODE_KEY_MISMATCH',
        message: `RAZORPAY_KEY_ID prefix does not match configured PAYMENT_MODE="${config.paymentMode}".`,
      });
    }

    if (!config.razorpay.configured) {
      const now = new Date().toISOString();
      const updated = withTransaction(db, () => {
        db.prepare(`
          UPDATE orders SET
            payment_status = 'CREDENTIALS_REQUIRED',
            payment_mode = 'unconfigured',
            updated_at = ?
          WHERE id = ? AND payment_status != 'PAID'
        `).run(now, order.id);

        db.prepare(`
          INSERT INTO payment_attempts (
            id, order_id, status, error_code, error_description, source, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?)
        `).run(
          createId('cl_att'),
          order.id,
          'CREDENTIALS_REQUIRED',
          'GATEWAY_UNCONFIGURED',
          `Missing server credentials: ${config.razorpay.missingKeys.join(', ')}`,
          'server_init',
          now
        );
        return getOrderWithAttempts(db, order.id);
      });

      return res.json({
        ok: true,
        configured: false,
        mode: config.paymentMode,
        setupRequired: [...config.razorpay.missingKeys],
        message:
          'Razorpay merchant credentials are not configured on the server yet. Your order has been saved safely as Awaiting Payment without simulating a fake transaction.',
        order: updated,
      });
    }

    // Reuse active unpaid Razorpay order if already created for an immediate unchanged session
    if (order.razorpayOrderId && order.paymentStatus === 'PENDING') {
      return res.json({
        ok: true,
        configured: true,
        reused: true,
        mode: config.paymentMode,
        keyId: config.razorpay.keyId,
        razorpayOrderId: order.razorpayOrderId,
        amountPaise: order.totalPaise,
        currency: order.currency,
        order,
      });
    }

    try {
      const gatewayOrder = await razorpayService.createGatewayOrder({
        amountPaise: order.totalPaise,
        currency: order.currency,
        receipt: order.orderNumber,
        notes: {
          internalOrderId: order.id,
          bundleType: order.bundleSummary.bundleType,
          paymentMode: config.paymentMode,
        },
      });

      const now = new Date().toISOString();
      const updated = withTransaction(db, () => {
        const latest = db.prepare('SELECT payment_status FROM orders WHERE id = ?').get(order.id);
        if (latest?.payment_status === 'PAID') {
          return getOrderWithAttempts(db, order.id);
        }

        db.prepare(`
          UPDATE orders SET
            razorpay_order_id = ?,
            payment_mode = ?,
            payment_status = 'PENDING',
            order_status = 'AWAITING_PAYMENT',
            failure_reason = NULL,
            updated_at = ?
          WHERE id = ?
        `).run(gatewayOrder.id, config.paymentMode, now, order.id);

        db.prepare(`
          INSERT INTO payment_attempts (
            id, order_id, razorpay_order_id, status, source, created_at
          ) VALUES (?, ?, ?, ?, ?, ?)
        `).run(createId('cl_att'), order.id, gatewayOrder.id, 'ORDER_CREATED', 'server_init', now);

        return getOrderWithAttempts(db, order.id);
      });

      if (updated.paymentStatus === 'PAID') {
        return res.status(409).json({
          ok: false,
          code: 'ORDER_ALREADY_PAID',
          message: 'Order was paid concurrently.',
          order: updated,
        });
      }

      return res.json({
        ok: true,
        configured: true,
        reused: false,
        mode: config.paymentMode,
        keyId: config.razorpay.keyId,
        razorpayOrderId: gatewayOrder.id,
        amountPaise: updated.totalPaise,
        currency: updated.currency,
        order: updated,
      });
    } catch (err) {
      console.error('[CHECKOUT] Razorpay order creation failed:', err.message);
      return res.status(502).json({
        ok: false,
        code: 'RAZORPAY_ORDER_FAILED',
        message: 'Unable to initialize Razorpay payment order right now. Please try again.',
      });
    }
  });

  router.post('/payments/razorpay/verify', jsonParser, (req, res) => {
    if (!config.razorpay.configured) {
      return res.status(503).json({
        ok: false,
        code: 'GATEWAY_UNCONFIGURED',
        message: 'Razorpay credentials are not configured on the server; cannot verify signatures.',
      });
    }

    const { orderId, razorpay_order_id, razorpay_payment_id, razorpay_signature } = req.body || {};
    if (!orderId || !razorpay_order_id || !razorpay_payment_id || !razorpay_signature) {
      return res.status(400).json({
        ok: false,
        verified: false,
        code: 'MISSING_PAYMENT_PROOF',
        message: 'Missing required Razorpay verification fields.',
      });
    }

    const now = new Date().toISOString();

    const outcome = withTransaction(db, () => {
      const order = getOrderWithAttempts(db, String(orderId).trim());
      if (!order) {
        return {
          status: 404,
          body: { ok: false, verified: false, code: 'ORDER_NOT_FOUND', message: 'Order not found.' },
        };
      }

      if (order.razorpayOrderId !== String(razorpay_order_id).trim()) {
        return {
          status: 400,
          body: {
            ok: false,
            verified: false,
            code: 'ORDER_MISMATCH',
            message: 'Razorpay order ID does not match the persisted server order.',
            order,
          },
        };
      }

      if (order.paymentStatus === 'PAID') {
        if (order.razorpayPaymentId === String(razorpay_payment_id).trim()) {
          return {
            status: 200,
            body: { ok: true, verified: true, duplicate: true, order },
          };
        }
        return {
          status: 409,
          body: {
            ok: false,
            verified: false,
            code: 'ORDER_ALREADY_PAID',
            message: 'This order has already been paid with another transaction.',
            order,
          },
        };
      }

      const valid = razorpayService.verifyCheckoutSignature({
        razorpayOrderId: String(razorpay_order_id).trim(),
        razorpayPaymentId: String(razorpay_payment_id).trim(),
        razorpaySignature: String(razorpay_signature).trim(),
      });

      if (!valid) {
        db.prepare(`
          UPDATE orders SET
            payment_status = 'FAILED',
            order_status = 'PAYMENT_FAILED',
            failure_reason = 'Invalid Razorpay signature.',
            updated_at = ?
          WHERE id = ? AND payment_status != 'PAID'
        `).run(now, order.id);

        db.prepare(`
          INSERT INTO payment_attempts (
            id, order_id, razorpay_order_id, razorpay_payment_id,
            status, error_code, error_description, source, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        `).run(
          createId('cl_att'),
          order.id,
          String(razorpay_order_id).trim(),
          String(razorpay_payment_id).trim(),
          'FAILED',
          'INVALID_SIGNATURE',
          'Cryptographic HMAC signature verification failed.',
          'client_verify',
          now
        );

        return {
          status: 400,
          body: {
            ok: false,
            verified: false,
            code: 'INVALID_SIGNATURE',
            message: 'Payment signature could not be verified. Order was not marked paid.',
            order: getOrderWithAttempts(db, order.id),
          },
        };
      }

      db.prepare(`
        UPDATE orders SET
          razorpay_payment_id = ?,
          razorpay_signature_verified = 1,
          payment_status = 'PAID',
          order_status = 'CONFIRMED',
          failure_reason = NULL,
          updated_at = ?
        WHERE id = ?
      `).run(String(razorpay_payment_id).trim(), now, order.id);

      db.prepare(`
        INSERT INTO payment_attempts (
          id, order_id, razorpay_order_id, razorpay_payment_id,
          status, source, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?)
      `).run(
        createId('cl_att'),
        order.id,
        String(razorpay_order_id).trim(),
        String(razorpay_payment_id).trim(),
        'PAID',
        'client_verify',
        now
      );

      return {
        status: 200,
        body: {
          ok: true,
          verified: true,
          duplicate: false,
          order: getOrderWithAttempts(db, order.id),
        },
      };
    });

    return res.status(outcome.status).json(outcome.body);
  });

  router.post('/payments/razorpay/status', jsonParser, (req, res) => {
    const orderId = typeof req.body?.orderId === 'string' ? req.body.orderId.trim() : '';
    const requestedStatus = String(req.body?.status || '').toUpperCase();
    const errorCode =
      typeof req.body?.errorCode === 'string' ? req.body.errorCode.slice(0, 80) : null;
    const reason =
      typeof req.body?.reason === 'string'
        ? req.body.reason.slice(0, 240)
        : requestedStatus === 'CANCELLED'
          ? 'Payment window closed by user before completing payment.'
          : requestedStatus === 'PENDING_CONFIRMATION'
            ? 'Payment authorization is awaiting confirmation from bank.'
            : 'Payment did not complete.';

    if (!orderId || !['FAILED', 'CANCELLED', 'PENDING_CONFIRMATION'].includes(requestedStatus)) {
      return res.status(400).json({
        ok: false,
        code: 'INVALID_STATUS_UPDATE',
        message: 'Valid orderId and failure/cancelled/pending status are required.',
      });
    }

    const now = new Date().toISOString();
    const outcome = withTransaction(db, () => {
      const order = getOrderWithAttempts(db, orderId);
      if (!order) {
        return {
          status: 404,
          body: { ok: false, code: 'ORDER_NOT_FOUND', message: 'Order not found.' },
        };
      }

      if (order.paymentStatus === 'PAID') {
        return {
          status: 200,
          body: { ok: true, ignored: true, order },
        };
      }

      const nextOrderStatus =
        requestedStatus === 'CANCELLED'
          ? 'CANCELLED'
          : requestedStatus === 'FAILED'
            ? 'PAYMENT_FAILED'
            : 'AWAITING_PAYMENT';

      db.prepare(`
        UPDATE orders SET
          payment_status = ?,
          order_status = ?,
          failure_reason = ?,
          updated_at = ?
        WHERE id = ? AND payment_status != 'PAID'
      `).run(requestedStatus, nextOrderStatus, reason, now, order.id);

      db.prepare(`
        INSERT INTO payment_attempts (
          id, order_id, razorpay_order_id, razorpay_payment_id,
          status, error_code, error_description, source, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        createId('cl_att'),
        order.id,
        req.body?.razorpayOrderId || order.razorpayOrderId || null,
        req.body?.razorpayPaymentId || null,
        requestedStatus,
        errorCode,
        reason,
        requestedStatus === 'CANCELLED' ? 'checkout_dismissed' : 'checkout_failed',
        now
      );

      return {
        status: 200,
        body: { ok: true, order: getOrderWithAttempts(db, order.id) },
      };
    });

    return res.status(outcome.status).json(outcome.body);
  });

  // Webhook endpoint expects express.raw({ type: 'application/json' }) mounted before express.json()
  router.post('/webhooks/razorpay', (req, res) => {
    if (!config.razorpay.webhookConfigured) {
      return res.status(503).json({
        ok: false,
        code: 'WEBHOOK_SECRET_UNCONFIGURED',
        message: 'RAZORPAY_WEBHOOK_SECRET is not configured on this server.',
      });
    }

    const rawBodyBuffer = Buffer.isBuffer(req.body) ? req.body : Buffer.from(req.body || '');
    const sigHeader = req.get('x-razorpay-signature');

    const signatureValid = razorpayService.verifyWebhookSignature({
      rawBodyBuffer,
      signatureHeader: sigHeader,
    });

    if (!signatureValid) {
      return res.status(400).json({
        ok: false,
        code: 'INVALID_WEBHOOK_SIGNATURE',
        message: 'Invalid webhook HMAC signature.',
      });
    }

    let eventPayload;
    try {
      eventPayload = JSON.parse(rawBodyBuffer.toString('utf8'));
    } catch {
      return res.status(400).json({ ok: false, code: 'INVALID_JSON', message: 'Invalid webhook JSON.' });
    }

    const eventType = String(eventPayload?.event || 'unknown');
    const paymentEntity = eventPayload?.payload?.payment?.entity || {};
    const orderEntity = eventPayload?.payload?.order?.entity || {};
    const rzpOrderId = paymentEntity.order_id || orderEntity.id || null;
    const rzpPaymentId = paymentEntity.id || null;
    const eventId =
      req.get('x-razorpay-event-id') ||
      crypto.createHash('sha256').update(rawBodyBuffer).digest('hex');

    const now = new Date().toISOString();

    const result = withTransaction(db, () => {
      const existingEvt = db
        .prepare('SELECT event_id, processed FROM webhook_events WHERE event_id = ?')
        .get(eventId);

      if (existingEvt && existingEvt.processed === 1) {
        return { duplicate: true, eventId };
      }

      db.prepare(`
        INSERT OR IGNORE INTO webhook_events (
          event_id, event_type, razorpay_order_id, razorpay_payment_id,
          signature_verified, processed, received_at
        ) VALUES (?, ?, ?, ?, 1, 0, ?)
      `).run(eventId, eventType, rzpOrderId, rzpPaymentId, now);

      const order = findOrderByRazorpayOrderId(db, rzpOrderId);
      if (order) {
        if (eventType === 'payment.captured' || eventType === 'order.paid') {
          const paidAmount = paymentEntity.amount ?? orderEntity.amount_paid ?? order.totalPaise;
          if (paidAmount >= order.totalPaise && order.paymentStatus !== 'PAID') {
            db.prepare(`
              UPDATE orders SET
                razorpay_payment_id = COALESCE(?, razorpay_payment_id),
                razorpay_signature_verified = 1,
                payment_status = 'PAID',
                order_status = 'CONFIRMED',
                failure_reason = NULL,
                updated_at = ?
              WHERE id = ?
            `).run(rzpPaymentId, now, order.id);

            db.prepare(`
              INSERT INTO payment_attempts (
                id, order_id, razorpay_order_id, razorpay_payment_id,
                status, source, created_at
              ) VALUES (?, ?, ?, ?, 'PAID', 'webhook', ?)
            `).run(createId('cl_att'), order.id, rzpOrderId, rzpPaymentId, now);
          }
        } else if (eventType === 'payment.authorized') {
          if (order.paymentStatus === 'PENDING') {
            db.prepare(`
              UPDATE orders SET
                razorpay_payment_id = COALESCE(?, razorpay_payment_id),
                payment_status = 'PENDING_CONFIRMATION',
                updated_at = ?
              WHERE id = ? AND payment_status = 'PENDING'
            `).run(rzpPaymentId, now, order.id);
          }
        } else if (eventType === 'payment.failed') {
          if (order.paymentStatus !== 'PAID') {
            const desc = paymentEntity.error_description || 'Payment failed at gateway webhook.';
            db.prepare(`
              UPDATE orders SET
                payment_status = 'FAILED',
                order_status = 'PAYMENT_FAILED',
                failure_reason = ?,
                updated_at = ?
              WHERE id = ? AND payment_status != 'PAID'
            `).run(desc, now, order.id);

            db.prepare(`
              INSERT INTO payment_attempts (
                id, order_id, razorpay_order_id, razorpay_payment_id,
                status, error_code, error_description, source, created_at
              ) VALUES (?, ?, ?, ?, 'FAILED', ?, ?, 'webhook', ?)
            `).run(
              createId('cl_att'),
              order.id,
              rzpOrderId,
              rzpPaymentId,
              paymentEntity.error_code || 'PAYMENT_FAILED',
              desc,
              now
            );
          }
        }
      }

      db.prepare('UPDATE webhook_events SET processed = 1 WHERE event_id = ?').run(eventId);
      return { duplicate: false, eventId, matchedOrderId: order?.id || null };
    });

    return res.json({ ok: true, received: true, ...result });
  });

  return router;
}

