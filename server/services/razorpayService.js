import crypto from 'node:crypto';
import Razorpay from 'razorpay';

function timingSafeEqualHex(expectedHex, receivedHex) {
  if (typeof expectedHex !== 'string' || typeof receivedHex !== 'string') return false;
  const cleanExpected = expectedHex.trim().toLowerCase();
  const cleanReceived = receivedHex.trim().toLowerCase();
  if (!cleanExpected || cleanExpected.length !== cleanReceived.length) return false;
  const bufA = Buffer.from(cleanExpected, 'utf8');
  const bufB = Buffer.from(cleanReceived, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

/**
 * Razorpay payment & cryptographic signature service.
 * Never fabricates paid transactions when merchant credentials are unconfigured.
 */
export function createRazorpayService(config, { razorpayClientFactory } = {}) {
  let cachedClient = null;

  function getClient() {
    if (!config.razorpay.configured) return null;
    if (!cachedClient) {
      cachedClient = razorpayClientFactory
        ? razorpayClientFactory(config.razorpay)
        : new Razorpay({
            key_id: config.razorpay.keyId,
            key_secret: config.razorpay.keySecret,
          });
    }
    return cachedClient;
  }

  async function createGatewayOrder({ amountPaise, currency, receipt, notes }) {
    const client = getClient();
    if (!client) {
      throw new Error('RAZORPAY_CREDENTIALS_UNCONFIGURED');
    }
    return client.orders.create({
      amount: amountPaise,
      currency,
      receipt,
      payment_capture: 1,
      notes,
    });
  }

  function verifyCheckoutSignature({ razorpayOrderId, razorpayPaymentId, razorpaySignature }) {
    if (!config.razorpay.keySecret) return false;
    if (!razorpayOrderId || !razorpayPaymentId || !razorpaySignature) return false;
    const expected = crypto
      .createHmac('sha256', config.razorpay.keySecret)
      .update(`${razorpayOrderId}|${razorpayPaymentId}`)
      .digest('hex');
    return timingSafeEqualHex(expected, razorpaySignature);
  }

  function verifyWebhookSignature({ rawBodyBuffer, signatureHeader }) {
    if (!config.razorpay.webhookSecret) return false;
    if (!rawBodyBuffer || !signatureHeader) return false;
    const expected = crypto
      .createHmac('sha256', config.razorpay.webhookSecret)
      .update(rawBodyBuffer)
      .digest('hex');
    return timingSafeEqualHex(expected, String(signatureHeader));
  }

  return {
    createGatewayOrder,
    verifyCheckoutSignature,
    verifyWebhookSignature,
  };
}

