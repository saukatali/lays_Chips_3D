import path from 'node:path';
import dotenv from 'dotenv';
import { CURRENCY_CODE, DEFAULT_PRICING_CONFIG } from '../../shared/catalogPricing.js';

dotenv.config({ quiet: true });

function parseOptionalNonNegInt(rawValue, { max = 10_000_000 } = {}) {
  if (rawValue === undefined || rawValue === null) return null;
  const trimmed = String(rawValue).trim();
  if (!trimmed) return null;
  const parsed = Number(trimmed);
  if (!Number.isInteger(parsed) || parsed < 0 || parsed > max) return null;
  return parsed;
}

function isPlaceholderCredential(val) {
  if (!val) return true;
  const lower = val.trim().toLowerCase();
  return (
    !lower ||
    lower.includes('placeholder') ||
    lower.includes('your_') ||
    lower.includes('changeme') ||
    lower.includes('xxxx')
  );
}

/**
 * Loads server environment configuration safely with explicit separation between
 * Test Mode and Live Mode, plus non-invented optional shipping & tax configuration.
 */
export function loadServerConfig(overrides = {}) {
  const env = { ...process.env, ...overrides };

  const nodeEnv = (env.NODE_ENV || 'development').trim();
  const port = parseOptionalNonNegInt(env.PORT, { max: 65535 }) ?? 8787;
  const host = (env.HOST || (nodeEnv === 'production' ? '0.0.0.0' : '127.0.0.1')).trim();
  const clientOrigin = (env.CLIENT_ORIGIN || 'http://localhost:5173').trim();
  const dbPath =
    overrides.dbPath ||
    (env.SQLITE_DB_PATH
      ? path.resolve(process.cwd(), env.SQLITE_DB_PATH)
      : path.resolve(process.cwd(), 'server/data/crunchlab.sqlite'));

  const paymentMode =
    String(env.PAYMENT_MODE || 'test').trim().toLowerCase() === 'live' ? 'live' : 'test';

  const keyId = String(env.RAZORPAY_KEY_ID || '').trim();
  const keySecret = String(env.RAZORPAY_KEY_SECRET || '').trim();
  const webhookSecret = String(env.RAZORPAY_WEBHOOK_SECRET || '').trim();

  const hasKeyId = !isPlaceholderCredential(keyId);
  const hasKeySecret = !isPlaceholderCredential(keySecret);
  const hasWebhookSecret = !isPlaceholderCredential(webhookSecret);

  const keyPrefixValid =
    !hasKeyId ||
    (paymentMode === 'test' && keyId.startsWith('rzp_test_')) ||
    (paymentMode === 'live' && keyId.startsWith('rzp_live_'));

  const modeMismatch = hasKeyId && !keyPrefixValid;
  const razorpayConfigured = hasKeyId && hasKeySecret && keyPrefixValid;

  const missingKeys = [];
  if (!hasKeyId) missingKeys.push('RAZORPAY_KEY_ID');
  if (!hasKeySecret) missingKeys.push('RAZORPAY_KEY_SECRET');
  if (!hasWebhookSecret) missingKeys.push('RAZORPAY_WEBHOOK_SECRET');

  const unitBagPaise =
    parseOptionalNonNegInt(env.PRICE_UNIT_BAG_PAISE, { max: 500_000 }) ??
    DEFAULT_PRICING_CONFIG.unitBagPaise;
  const pack3PricePaise =
    parseOptionalNonNegInt(env.PRICE_PACK_3_PAISE, { max: 1_500_000 }) ??
    DEFAULT_PRICING_CONFIG.pack3PricePaise;

  const shippingFeePaise = parseOptionalNonNegInt(env.CHECKOUT_SHIPPING_FEE_PAISE, {
    max: 500_000,
  });
  const freeShippingThresholdPaise = parseOptionalNonNegInt(
    env.CHECKOUT_FREE_SHIPPING_THRESHOLD_PAISE,
    { max: 2_000_000 }
  );

  const taxRateBps = parseOptionalNonNegInt(env.CHECKOUT_TAX_RATE_BPS, { max: 5000 });
  const taxLabel = String(env.CHECKOUT_TAX_LABEL || '').trim() || 'GST';

  return Object.freeze({
    nodeEnv,
    port,
    host,
    clientOrigin,
    dbPath,
    paymentMode,
    razorpay: Object.freeze({
      keyId,
      keySecret,
      webhookSecret,
      configured: razorpayConfigured,
      webhookConfigured: hasWebhookSecret,
      modeMismatch,
      missingKeys: Object.freeze(missingKeys),
    }),
    pricing: Object.freeze({
      currency: CURRENCY_CODE,
      unitBagPaise,
      pack3PricePaise: Math.min(pack3PricePaise, unitBagPaise * 3),
    }),
    shipping: Object.freeze({
      configured: shippingFeePaise !== null,
      feePaise: shippingFeePaise ?? 0,
      freeThresholdPaise: freeShippingThresholdPaise,
    }),
    tax: Object.freeze({
      configured: taxRateBps !== null,
      rateBps: taxRateBps ?? 0,
      label: taxLabel,
    }),
  });
}

/**
 * Redacts credentials completely so logs never leak API keys or webhook secrets.
 */
export function getSafeGatewaySummary(config) {
  return {
    provider: 'razorpay',
    mode: config.paymentMode,
    configured: config.razorpay.configured,
    webhookConfigured: config.razorpay.webhookConfigured,
    modeMismatch: config.razorpay.modeMismatch,
    keyId: config.razorpay.configured ? config.razorpay.keyId : null,
    missingKeys: [...config.razorpay.missingKeys],
  };
}

