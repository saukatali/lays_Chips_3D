import crypto from 'node:crypto';
import {
  CURRENCY_CODE,
  MAX_BUNDLE_QTY,
  MAX_UNIQUE_SLOTS,
  MIN_BUNDLE_QTY,
  SKU_BY_ID,
} from '../../shared/catalogPricing.js';

/**
 * Validates incoming cart slots and bundle quantities strictly against the
 * server SKU catalog, ignoring any client-supplied price or total values.
 */
export function validateAndPriceCart(payload, config) {
  if (!payload || typeof payload !== 'object') {
    return {
      ok: false,
      code: 'INVALID_CART_PAYLOAD',
      message: 'Cart payload must be a JSON object.',
    };
  }

  const rawSlots = Array.isArray(payload.selectionSlots) ? payload.selectionSlots : [];
  if (rawSlots.length > MAX_UNIQUE_SLOTS) {
    return {
      ok: false,
      code: 'TOO_MANY_SLOTS',
      message: `A 3-Pack allows at most ${MAX_UNIQUE_SLOTS} unique flavor slots.`,
    };
  }

  // Validate pack quantity strictly as finite positive integer within bounds
  const rawQty = payload.packQuantity ?? 1;
  if (
    typeof rawQty !== 'number' ||
    !Number.isInteger(rawQty) ||
    rawQty < MIN_BUNDLE_QTY ||
    rawQty > MAX_BUNDLE_QTY
  ) {
    return {
      ok: false,
      code: 'INVALID_QUANTITY',
      message: `Pack quantity must be a whole number between ${MIN_BUNDLE_QTY} and ${MAX_BUNDLE_QTY}.`,
    };
  }

  const seenIds = new Set();
  const selectedItems = [];

  for (let idx = 0; idx < rawSlots.length; idx += 1) {
    const flavorId = rawSlots[idx];
    if (flavorId === null || flavorId === undefined || flavorId === '') continue;
    if (typeof flavorId !== 'string') {
      return {
        ok: false,
        code: 'INVALID_SKU',
        message: `Slot ${idx + 1} contains an invalid product identifier.`,
      };
    }

    const cleanId = flavorId.trim();
    const sku = SKU_BY_ID.get(cleanId);
    if (!sku) {
      return {
        ok: false,
        code: 'UNKNOWN_SKU',
        message: `Unknown flavor product "${cleanId}" is not available in catalog.`,
      };
    }

    if (seenIds.has(cleanId)) {
      return {
        ok: false,
        code: 'DUPLICATE_FLAVOR',
        message: `Flavor "${sku.name}" is duplicated in pack slots. Unique flavors are required.`,
      };
    }

    seenIds.add(cleanId);
    selectedItems.push({
      slotIndex: idx,
      slotNumber: `0${idx + 1}`,
      flavorId: sku.id,
      skuCode: sku.code,
      name: sku.name,
      weightGrams: sku.weightGrams,
      quantity: rawQty,
      unitPricePaise: config.pricing.unitBagPaise,
      lineSubtotalPaise: config.pricing.unitBagPaise * rawQty,
    });
  }

  if (selectedItems.length === 0) {
    return {
      ok: false,
      code: 'EMPTY_CART',
      message: 'Your selection is empty. Pick at least one Lay\'s flavor before checking out.',
    };
  }

  const isComplete3Pack = selectedItems.length === MAX_UNIQUE_SLOTS;
  const singlePackListPaise = config.pricing.unitBagPaise * selectedItems.length;
  const bundleUnitPricePaise = isComplete3Pack
    ? config.pricing.pack3PricePaise
    : singlePackListPaise;
  const perPackDiscountPaise = isComplete3Pack
    ? Math.max(0, singlePackListPaise - config.pricing.pack3PricePaise)
    : 0;

  const subtotalPaise = singlePackListPaise * rawQty;
  const discountPaise = perPackDiscountPaise * rawQty;
  const merchandiseTotalPaise = Math.max(0, subtotalPaise - discountPaise);

  // Configurable shipping rule — never invent an arbitrary fee when unconfigured
  let shippingPaise = 0;
  let shippingStatus = 'UNCONFIGURED';
  if (config.shipping.configured) {
    if (
      config.shipping.freeThresholdPaise !== null &&
      merchandiseTotalPaise >= config.shipping.freeThresholdPaise
    ) {
      shippingPaise = 0;
      shippingStatus = 'FREE_THRESHOLD';
    } else {
      shippingPaise = config.shipping.feePaise;
      shippingStatus = shippingPaise === 0 ? 'FREE_CONFIGURED' : 'APPLIED';
    }
  }

  // Configurable tax rule (e.g. GST basis points) — ₹0 & explicit status when unconfigured
  let taxPaise = 0;
  let taxStatus = 'UNCONFIGURED';
  if (config.tax.configured) {
    taxPaise = Math.round((merchandiseTotalPaise * config.tax.rateBps) / 10000);
    taxStatus = 'APPLIED';
  }

  const totalPaise = merchandiseTotalPaise + shippingPaise + taxPaise;

  const bundleSummary = {
    bundleType: isComplete3Pack ? 'CUSTOM_3_PACK' : 'CURATED_SELECTION',
    bundleName: isComplete3Pack
      ? `Custom 3-Pack (${selectedItems.map((i) => i.name).join(' + ')})`
      : `Selected Flavor Bags (${selectedItems.length}/3)`,
    uniqueFlavorCount: selectedItems.length,
    isComplete3Pack,
    packQuantity: rawQty,
    totalBagCount: selectedItems.length * rawQty,
    unitBagPricePaise: config.pricing.unitBagPaise,
    bundleUnitPricePaise,
    perPackDiscountPaise,
  };

  const cartHash = crypto
    .createHash('sha256')
    .update(
      JSON.stringify({
        items: selectedItems.map((i) => ({ s: i.slotIndex, id: i.flavorId })),
        packQuantity: rawQty,
        totalPaise,
      })
    )
    .digest('hex');

  return {
    ok: true,
    currency: CURRENCY_CODE,
    items: selectedItems,
    bundleSummary,
    pricing: {
      subtotalPaise,
      discountPaise,
      merchandiseTotalPaise,
      shipping: {
        configured: config.shipping.configured,
        status: shippingStatus,
        amountPaise: shippingPaise,
        freeThresholdPaise: config.shipping.freeThresholdPaise,
      },
      tax: {
        configured: config.tax.configured,
        status: taxStatus,
        label: config.tax.label,
        rateBps: config.tax.rateBps,
        amountPaise: taxPaise,
      },
      totalPaise,
    },
    cartHash,
  };
}

