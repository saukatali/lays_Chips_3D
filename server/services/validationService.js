import { INDIAN_STATES } from '../../shared/catalogPricing.js';

const STATE_SET = new Set(INDIAN_STATES);
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const PIN_RE = /^[1-9][0-9]{5}$/;

function cleanText(val, maxLen = 180) {
  if (typeof val !== 'string') return '';
  return val.replace(/[\u0000-\u001F\u007F<>]/g, '').trim().slice(0, maxLen);
}

/**
 * Normalizes Indian phone input (+91 / 0 prefix / spaces / dashes) to 10 digits.
 */
export function normalizeIndianPhone(raw) {
  const digits = String(raw || '').replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('91')) {
    return digits.slice(2);
  }
  if (digits.length === 11 && digits.startsWith('0')) {
    return digits.slice(1);
  }
  return digits;
}

/**
 * Validates Indian e-commerce customer & shipping address details.
 */
export function validateCustomerDetails(raw) {
  const input = raw && typeof raw === 'object' ? raw : {};
  const errors = {};

  const fullName = cleanText(input.fullName, 100);
  if (fullName.length < 2) {
    errors.fullName = 'Please enter the recipient\'s full name (at least 2 characters).';
  }

  const email = cleanText(input.email, 140).toLowerCase();
  if (!EMAIL_RE.test(email)) {
    errors.email = 'Enter a valid email address for order updates.';
  }

  const normalizedPhone = normalizeIndianPhone(input.phone);
  if (!/^[6-9]\d{9}$/.test(normalizedPhone)) {
    errors.phone = 'Enter a valid 10-digit Indian mobile number.';
  }

  const addressLine1 = cleanText(input.addressLine1, 180);
  if (addressLine1.length < 5) {
    errors.addressLine1 = 'Enter street address, building, or locality (at least 5 characters).';
  }

  const addressLine2 = cleanText(input.addressLine2, 120);
  if (addressLine2.length < 2) {
    errors.addressLine2 = 'Enter apartment, house/flat number, or floor details.';
  }

  const city = cleanText(input.city, 80);
  if (city.length < 2) {
    errors.city = 'Enter a valid city or town.';
  }

  const state = cleanText(input.state, 80);
  if (!STATE_SET.has(state)) {
    errors.state = 'Select a valid Indian state or union territory.';
  }

  const postalCode = String(input.postalCode || '').replace(/\D/g, '').slice(0, 6);
  if (!PIN_RE.test(postalCode)) {
    errors.postalCode = 'Enter a valid 6-digit Indian PIN code (e.g. 400001).';
  }

  const deliveryInstructions = cleanText(input.deliveryInstructions || '', 300);

  if (Object.keys(errors).length > 0) {
    return {
      ok: false,
      errors,
      message: 'Please correct the highlighted customer and delivery fields.',
    };
  }

  return {
    ok: true,
    value: {
      fullName,
      email,
      phone: `+91${normalizedPhone}`,
      addressLine1,
      addressLine2,
      city,
      state,
      postalCode,
      deliveryInstructions,
    },
  };
}

