import {
  DEFAULT_PRICING_CONFIG,
  MIN_BUNDLE_QTY,
  MAX_BUNDLE_QTY,
} from '../../shared/catalogPricing.js';

const RAZORPAY_SCRIPT_SRC = 'https://checkout.razorpay.com/v1/checkout.js';

async function apiJson(url, options = {}) {
  const res = await fetch(url, {
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
    ...options,
  });

  let data = null;
  try {
    data = await res.json();
  } catch {
    data = null;
  }

  if (!res.ok) {
    const err = new Error(data?.message || `Request failed (${res.status})`);
    err.status = res.status;
    err.code = data?.code || 'REQUEST_FAILED';
    err.errors = data?.errors || null;
    err.data = data;
    throw err;
  }

  return data;
}

export function fetchCheckoutConfig() {
  return apiJson('/api/checkout/config', { method: 'GET' });
}

export function requestOrderQuote({ selectionSlots, packQuantity }) {
  return apiJson('/api/checkout/quote', {
    method: 'POST',
    body: JSON.stringify({ selectionSlots, packQuantity }),
  });
}

export function createOrUpdateOrder({
  selectionSlots,
  packQuantity,
  customer,
  idempotencyKey,
}) {
  return apiJson('/api/orders', {
    method: 'POST',
    body: JSON.stringify({
      selectionSlots,
      packQuantity,
      customer,
      idempotencyKey,
    }),
  });
}

export function initRazorpayOrder({ orderId }) {
  return apiJson('/api/payments/razorpay/order', {
    method: 'POST',
    body: JSON.stringify({ orderId }),
  });
}

export function verifyRazorpayPayment({
  orderId,
  razorpay_order_id,
  razorpay_payment_id,
  razorpay_signature,
}) {
  return apiJson('/api/payments/razorpay/verify', {
    method: 'POST',
    body: JSON.stringify({
      orderId,
      razorpay_order_id,
      razorpay_payment_id,
      razorpay_signature,
    }),
  });
}

export function reportRazorpayStatus({
  orderId,
  status,
  errorCode,
  reason,
  razorpayOrderId,
  razorpayPaymentId,
}) {
  return apiJson('/api/payments/razorpay/status', {
    method: 'POST',
    body: JSON.stringify({
      orderId,
      status,
      errorCode,
      reason,
      razorpayOrderId,
      razorpayPaymentId,
    }),
  });
}

export function fetchOrderById(orderId) {
  return apiJson(`/api/orders/${encodeURIComponent(orderId)}`, { method: 'GET' });
}

/**
 * Dynamically loads official Razorpay Checkout script only when payment credentials
 * are actively configured on the backend.
 */
export function loadRazorpayCheckoutScript() {
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('Razorpay requires a browser environment.'));
  }
  if (typeof window.Razorpay === 'function') {
    return Promise.resolve(window.Razorpay);
  }

  return new Promise((resolve, reject) => {
    const existing = document.querySelector(`script[src="${RAZORPAY_SCRIPT_SRC}"]`);
    if (existing) {
      existing.addEventListener('load', () => resolve(window.Razorpay), { once: true });
      existing.addEventListener(
        'error',
        () => reject(new Error('Failed to load Razorpay Checkout SDK.')),
        { once: true }
      );
      return;
    }

    const script = document.createElement('script');
    script.src = RAZORPAY_SCRIPT_SRC;
    script.async = true;
    script.onload = () => {
      if (typeof window.Razorpay === 'function') {
        resolve(window.Razorpay);
      } else {
        reject(new Error('Razorpay SDK loaded without initializing window.Razorpay.'));
      }
    };
    script.onerror = () =>
      reject(new Error('Network error while loading Razorpay Checkout SDK.'));
    document.body.appendChild(script);
  });
}

/**
 * Computes client read-only preview figures before backend quote/order recalculates authoritatively.
 */
export function computeClientPreviewPricing(slots, packQuantity = 1, configData = null) {
  const safeSlots = Array.isArray(slots) ? slots.filter(Boolean) : [];
  const safeQty = Math.min(
    MAX_BUNDLE_QTY,
    Math.max(MIN_BUNDLE_QTY, Math.round(Number(packQuantity) || 1))
  );
  const unitBagPaise = configData?.pricing?.unitBagPaise ?? DEFAULT_PRICING_CONFIG.unitBagPaise;
  const pack3PricePaise =
    configData?.pricing?.pack3PricePaise ?? DEFAULT_PRICING_CONFIG.pack3PricePaise;

  const isComplete3Pack = safeSlots.length === 3;
  const singlePackListPaise = unitBagPaise * safeSlots.length;
  const perPackSavingsPaise = isComplete3Pack
    ? Math.max(0, singlePackListPaise - pack3PricePaise)
    : 0;
  const subtotalPaise = singlePackListPaise * safeQty;
  const discountPaise = perPackSavingsPaise * safeQty;
  const merchandiseTotalPaise = Math.max(0, subtotalPaise - discountPaise);

  return {
    bagCount: safeSlots.length,
    packQuantity: safeQty,
    isComplete3Pack,
    unitBagPaise,
    pack3PricePaise,
    perPackSavingsPaise,
    subtotalPaise,
    discountPaise,
    merchandiseTotalPaise,
  };
}

