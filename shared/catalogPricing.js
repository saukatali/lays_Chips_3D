/**
 * Authoritative catalog pricing metadata and cart calculation shared safely across
 * server pricing engine and client read-only display. Server never trusts
 * prices sent by the client and always recomputes totals from SKU catalog IDs.
 */

export const CURRENCY_CODE = 'INR';
export const CURRENCY_SYMBOL = '₹';
export const MAX_UNIQUE_SLOTS = 3;
export const MIN_BUNDLE_QTY = 1;
export const MAX_BUNDLE_QTY = 10;
export const MAX_SINGLE_QTY = 25;

export const DEFAULT_PRICING_CONFIG = Object.freeze({
  currency: CURRENCY_CODE,
  currencySymbol: CURRENCY_SYMBOL,
  unitBagPaise: 5000, // ₹50.00 per individual curated bag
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

export function buildPack3Key(flavorIds) {
  return `pack3:${[...flavorIds].sort().join('+')}`;
}

export function buildSingleKey(flavorId) {
  return `single:${flavorId}`;
}

/**
 * Pure shared pricing calculator for unlimited mixed cart items (individual ₹50 bags
 * and ₹120 Custom 3-Pack bundles). Never applies 3-Pack discount to individual bags.
 */
export function computeCartSummary(rawCartItems, pricingOverrides = null) {
  const unitBagPaise = pricingOverrides?.unitBagPaise ?? DEFAULT_PRICING_CONFIG.unitBagPaise;
  const pack3PricePaise = Math.min(
    unitBagPaise * 3,
    pricingOverrides?.pack3PricePaise ?? DEFAULT_PRICING_CONFIG.pack3PricePaise
  );
  const perPackComparePaise = unitBagPaise * 3;
  const perPackDiscountPaise = Math.max(0, perPackComparePaise - pack3PricePaise);

  const list = Array.isArray(rawCartItems) ? rawCartItems : [];
  const pricedLines = [];

  let totalItemCount = 0;
  let totalBagCount = 0;
  let singleItemCount = 0;
  let pack3BundleCount = 0;
  let subtotalPaise = 0;
  let discountPaise = 0;

  for (const entry of list) {
    if (!entry || typeof entry !== 'object') continue;
    const kind = entry.kind === 'pack3' ? 'pack3' : 'single';
    const rawQty = Number(entry.quantity ?? 1);
    const maxQty = kind === 'pack3' ? MAX_BUNDLE_QTY : MAX_SINGLE_QTY;
    const quantity = Number.isInteger(rawQty)
      ? Math.max(1, Math.min(maxQty, rawQty))
      : 1;

    if (kind === 'pack3') {
      const fIds = Array.isArray(entry.flavorIds)
        ? entry.flavorIds.filter((id) => typeof id === 'string' && SKU_BY_ID.has(id))
        : [];
      const uniqueIds = [...new Set(fIds)];
      if (uniqueIds.length !== 3) continue;

      const skus = uniqueIds.map((id) => SKU_BY_ID.get(id));
      const lineSubtotalPaise = perPackComparePaise * quantity;
      const lineDiscountPaise = perPackDiscountPaise * quantity;
      const lineTotalPaise = Math.max(0, lineSubtotalPaise - lineDiscountPaise);

      totalItemCount += quantity;
      pack3BundleCount += quantity;
      totalBagCount += quantity * 3;
      subtotalPaise += lineSubtotalPaise;
      discountPaise += lineDiscountPaise;

      pricedLines.push({
        key: entry.key || buildPack3Key(uniqueIds),
        kind: 'pack3',
        flavorId: uniqueIds[0],
        flavorIds: uniqueIds,
        flavors: skus,
        name: `Custom 3-Pack (${skus.map((s) => s.name).join(' + ')})`,
        shortLabel: skus.map((s) => s.name).join(' · '),
        skuCode: '3PK',
        weightGrams: skus.reduce((sum, s) => sum + s.weightGrams, 0),
        quantity,
        unitPricePaise: pack3PricePaise,
        unitComparePaise: perPackComparePaise,
        lineSubtotalPaise,
        lineDiscountPaise,
        lineTotalPaise,
      });
    } else {
      const flavorId = typeof entry.flavorId === 'string' ? entry.flavorId.trim() : '';
      const sku = SKU_BY_ID.get(flavorId);
      if (!sku) continue;

      const lineSubtotalPaise = unitBagPaise * quantity;
      totalItemCount += quantity;
      singleItemCount += quantity;
      totalBagCount += quantity;
      subtotalPaise += lineSubtotalPaise;

      pricedLines.push({
        key: entry.key || buildSingleKey(sku.id),
        kind: 'single',
        flavorId: sku.id,
        flavorIds: [sku.id],
        flavors: [sku],
        name: sku.name,
        shortLabel: `${sku.weightGrams}g Individual Bag`,
        skuCode: sku.code,
        weightGrams: sku.weightGrams,
        quantity,
        unitPricePaise: unitBagPaise,
        unitComparePaise: unitBagPaise,
        lineSubtotalPaise,
        lineDiscountPaise: 0,
        lineTotalPaise: lineSubtotalPaise,
      });
    }
  }

  const merchandiseTotalPaise = Math.max(0, subtotalPaise - discountPaise);

  return {
    items: pricedLines,
    totalItemCount,
    totalBagCount,
    singleItemCount,
    pack3BundleCount,
    unitBagPaise,
    pack3PricePaise,
    perPackDiscountPaise,
    subtotalPaise,
    discountPaise,
    merchandiseTotalPaise,
  };
}
