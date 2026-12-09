import crypto from 'node:crypto';
import {
  buildPack3Key,
  buildSingleKey,
  computeCartSummary,
  CURRENCY_CODE,
  MAX_BUNDLE_QTY,
  MAX_SINGLE_QTY,
  MAX_UNIQUE_SLOTS,
  MIN_BUNDLE_QTY,
  SKU_BY_ID,
} from '../../shared/catalogPricing.js';

/**
 * Validates incoming cart payloads (either unlimited mixed `cartItems` OR legacy
 * `selectionSlots` + `packQuantity`) strictly against the server SKU catalog.
 * Ignores any client-submitted prices, discounts, shipping, or totals.
 */
export function validateAndPriceCart(payload, config) {
  if (!payload || typeof payload !== 'object') {
    return {
      ok: false,
      code: 'INVALID_CART_PAYLOAD',
      message: 'Cart payload must be a JSON object.',
    };
  }

  const normalizedEntries = [];

  if (Array.isArray(payload.cartItems)) {
    const mergedByKey = new Map();

    for (let idx = 0; idx < payload.cartItems.length; idx += 1) {
      const entry = payload.cartItems[idx];
      if (!entry || typeof entry !== 'object') {
        return {
          ok: false,
          code: 'INVALID_CART_ITEM',
          message: `Cart item #${idx + 1} is malformed.`,
        };
      }

      const kind = entry.kind === 'pack3' ? 'pack3' : 'single';
      const rawQty = entry.quantity ?? 1;
      const maxAllowedQty = kind === 'pack3' ? MAX_BUNDLE_QTY : MAX_SINGLE_QTY;

      if (
        typeof rawQty !== 'number' ||
        !Number.isInteger(rawQty) ||
        rawQty < MIN_BUNDLE_QTY ||
        rawQty > maxAllowedQty
      ) {
        return {
          ok: false,
          code: 'INVALID_QUANTITY',
          message: `Item quantity must be a whole number between ${MIN_BUNDLE_QTY} and ${maxAllowedQty}.`,
        };
      }

      if (kind === 'pack3') {
        const rawIds = Array.isArray(entry.flavorIds) ? entry.flavorIds : [];
        if (rawIds.length !== MAX_UNIQUE_SLOTS) {
          return {
            ok: false,
            code: 'INVALID_BUNDLE',
            message: 'Each Custom 3-Pack bundle must contain exactly 3 flavors.',
          };
        }

        const uniqueSet = new Set();
        const cleanIds = [];
        for (const id of rawIds) {
          if (typeof id !== 'string' || !SKU_BY_ID.has(id.trim())) {
            return {
              ok: false,
              code: 'UNKNOWN_SKU',
              message: `Unknown flavor "${id}" inside 3-Pack bundle.`,
            };
          }
          const clean = id.trim();
          if (uniqueSet.has(clean)) {
            return {
              ok: false,
              code: 'DUPLICATE_FLAVOR',
              message: `Duplicate flavor "${SKU_BY_ID.get(clean).name}" is not allowed inside one 3-Pack bundle.`,
            };
          }
          uniqueSet.add(clean);
          cleanIds.push(clean);
        }

        const key = buildPack3Key(cleanIds);
        const prev = mergedByKey.get(key);
        const totalQty = (prev ? prev.quantity : 0) + rawQty;
        if (totalQty > MAX_BUNDLE_QTY) {
          return {
            ok: false,
            code: 'INVALID_QUANTITY',
            message: `Bundle quantity cannot exceed ${MAX_BUNDLE_QTY}.`,
          };
        }
        mergedByKey.set(key, { key, kind: 'pack3', flavorIds: cleanIds, quantity: totalQty });
      } else {
        const rawId = typeof entry.flavorId === 'string' ? entry.flavorId.trim() : '';
        if (!rawId || !SKU_BY_ID.has(rawId)) {
          return {
            ok: false,
            code: 'UNKNOWN_SKU',
            message: `Unknown flavor product "${rawId}" is not available in catalog.`,
          };
        }

        const key = buildSingleKey(rawId);
        const prev = mergedByKey.get(key);
        const totalQty = (prev ? prev.quantity : 0) + rawQty;
        if (totalQty > MAX_SINGLE_QTY) {
          return {
            ok: false,
            code: 'INVALID_QUANTITY',
            message: `Quantity for ${SKU_BY_ID.get(rawId).name} cannot exceed ${MAX_SINGLE_QTY}.`,
          };
        }
        mergedByKey.set(key, { key, kind: 'single', flavorId: rawId, quantity: totalQty });
      }
    }

    normalizedEntries.push(...mergedByKey.values());
  } else {
    // Backward-compatible legacy 3-slot payload handling
    const rawSlots = Array.isArray(payload.selectionSlots) ? payload.selectionSlots : [];
    if (rawSlots.length > MAX_UNIQUE_SLOTS) {
      return {
        ok: false,
        code: 'TOO_MANY_SLOTS',
        message: `A 3-Pack allows at most ${MAX_UNIQUE_SLOTS} unique flavor slots.`,
      };
    }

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
    const chosenIds = [];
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
      chosenIds.push(cleanId);
    }

    if (chosenIds.length === MAX_UNIQUE_SLOTS) {
      normalizedEntries.push({
        key: buildPack3Key(chosenIds),
        kind: 'pack3',
        flavorIds: chosenIds,
        quantity: rawQty,
      });
    } else {
      chosenIds.forEach((id) => {
        normalizedEntries.push({
          key: buildSingleKey(id),
          kind: 'single',
          flavorId: id,
          quantity: rawQty,
        });
      });
    }
  }

  if (normalizedEntries.length === 0) {
    return {
      ok: false,
      code: 'EMPTY_CART',
      message: 'Your cart is empty. Pick at least one Lay\'s flavor before checking out.',
    };
  }

  const summary = computeCartSummary(normalizedEntries, config.pricing);

  // Format persisted order line items cleanly for Review, SQLite, and Confirmation views
  const orderItems = summary.items.map((line, index) => ({
    key: line.key,
    kind: line.kind,
    slotIndex: index,
    slotNumber: line.kind === 'pack3' ? '3PK' : `0${index + 1}`,
    flavorId: line.flavorId,
    flavorIds: line.flavorIds,
    skuCode: line.skuCode,
    name: line.name,
    shortLabel: line.shortLabel,
    weightGrams: line.weightGrams,
    quantity: line.quantity,
    unitPricePaise: line.unitPricePaise,
    unitComparePaise: line.unitComparePaise,
    lineSubtotalPaise: line.lineSubtotalPaise,
    lineDiscountPaise: line.lineDiscountPaise,
    lineTotalPaise: line.lineTotalPaise,
  }));

  let shippingPaise = 0;
  let shippingStatus = 'UNCONFIGURED';
  if (config.shipping.configured) {
    if (
      config.shipping.freeThresholdPaise !== null &&
      summary.merchandiseTotalPaise >= config.shipping.freeThresholdPaise
    ) {
      shippingPaise = 0;
      shippingStatus = 'FREE_THRESHOLD';
    } else {
      shippingPaise = config.shipping.feePaise;
      shippingStatus = shippingPaise === 0 ? 'FREE_CONFIGURED' : 'APPLIED';
    }
  }

  let taxPaise = 0;
  let taxStatus = 'UNCONFIGURED';
  if (config.tax.configured) {
    taxPaise = Math.round((summary.merchandiseTotalPaise * config.tax.rateBps) / 10000);
    taxStatus = 'APPLIED';
  }

  const totalPaise = summary.merchandiseTotalPaise + shippingPaise + taxPaise;

  const bundleSummary = {
    bundleType:
      summary.pack3BundleCount > 0 && summary.singleItemCount > 0
        ? 'MIXED_CART'
        : summary.pack3BundleCount > 0
          ? 'CUSTOM_3_PACK'
          : 'INDIVIDUAL_BAGS',
    bundleName:
      summary.pack3BundleCount > 0 && summary.singleItemCount === 0 && summary.items.length === 1
        ? summary.items[0].name
        : `Crunch Lab Order (${summary.totalItemCount} item${summary.totalItemCount === 1 ? '' : 's'} · ${summary.totalBagCount} bags)`,
    totalItemCount: summary.totalItemCount,
    totalBagCount: summary.totalBagCount,
    singleItemCount: summary.singleItemCount,
    pack3BundleCount: summary.pack3BundleCount,
    uniqueFlavorCount: summary.items.length,
    isComplete3Pack: summary.pack3BundleCount > 0,
    packQuantity: summary.totalItemCount,
    unitBagPricePaise: config.pricing.unitBagPaise,
    bundleUnitPricePaise: config.pricing.pack3PricePaise,
    perPackDiscountPaise: summary.perPackDiscountPaise,
  };

  const cartHash = crypto
    .createHash('sha256')
    .update(
      JSON.stringify({
        items: orderItems.map((i) => ({ k: i.key, q: i.quantity })),
        totalPaise,
      })
    )
    .digest('hex');

  return {
    ok: true,
    currency: CURRENCY_CODE,
    items: orderItems,
    bundleSummary,
    pricing: {
      subtotalPaise: summary.subtotalPaise,
      discountPaise: summary.discountPaise,
      merchandiseTotalPaise: summary.merchandiseTotalPaise,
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
