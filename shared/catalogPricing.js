/**
 * Authoritative catalog pricing metadata and formatting shared safely across
 * server pricing engine and client read-only display. Server never trusts
 * prices sent by the client and always recomputes totals from SKU catalog IDs.
 */

export const CURRENCY_CODE = 'INR';
export const CURRENCY_SYMBOL = '₹';
export const MAX_UNIQUE_SLOTS = 3;
export const MIN_BUNDLE_QTY = 1;
export const MAX_BUNDLE_QTY = 10;

export const DEFAULT_PRICING_CONFIG = Object.freeze({
  currency: CURRENCY_CODE,
  currencySymbol: CURRENCY_SYMBOL,
  unitBagPaise: 5000, // ₹50.00 per single curated bag
  pack3PricePaise: 12000, // ₹120.00 per completed 3-pack bundle (save ₹30 vs ₹150)
});

export const CATALOG_SKUS = Object.freeze([
  { id: 'classic', code: '01', name: 'Classic', weightGrams: 52 },
  { id: 'sour-cream-onion', code: '02', name: 'Sour Cream & Onion', weightGrams: 52 },
  { id: 'barbecue', code: '03', name: 'Barbecue', weightGrams: 52 },
  { id: 'salt-vinegar', code: '04', name: 'Salt & Vinegar', weightGrams: 52 },
  { id: 'flamin-hot', code: '05', name: "Flamin' Hot", weightGrams: 52 },
  { id: 'cheddar-sour-cream', code: '06', name: 'Cheddar & Sour Cream', weightGrams: 52 },
  { id: 'all-dressed', code: '07', name: 'All Dressed', weightGrams: 52 },
  { id: 'sweet-southern-heat', code: '08', name: 'Sweet Southern Heat Barbecue', weightGrams: 52 },
  { id: 'bacon-grilled-cheese', code: '09', name: 'Bacon Grilled Cheese', weightGrams: 52 },
]);

export const SKU_BY_ID = new Map(CATALOG_SKUS.map((sku) => [sku.id, sku]));

export const INDIAN_STATES = Object.freeze([
  'Andhra Pradesh',
  'Arunachal Pradesh',
  'Assam',
  'Bihar',
  'Chhattisgarh',
  'Delhi (NCT)',
  'Goa',
  'Gujarat',
  'Haryana',
  'Himachal Pradesh',
  'Jammu & Kashmir',
  'Jharkhand',
  'Karnataka',
  'Kerala',
  'Ladakh',
  'Madhya Pradesh',
  'Maharashtra',
  'Manipur',
  'Meghalaya',
  'Mizoram',
  'Nagaland',
  'Odisha',
  'Puducherry',
  'Punjab',
  'Rajasthan',
  'Sikkim',
  'Tamil Nadu',
  'Telangana',
  'Tripura',
  'Uttar Pradesh',
  'Uttarakhand',
  'West Bengal',
]);

export function formatInrFromPaise(paise, { showZeroDecimals = false } = {}) {
  const safe = Number.isFinite(Number(paise)) ? Math.round(Number(paise)) : 0;
  const rupees = safe / 100;
  const hasFraction = safe % 100 !== 0;
  const formatted = rupees.toLocaleString('en-IN', {
    minimumFractionDigits: hasFraction || showZeroDecimals ? 2 : 0,
    maximumFractionDigits: hasFraction || showZeroDecimals ? 2 : 0,
  });
  return `${CURRENCY_SYMBOL}${formatted}`;
}

