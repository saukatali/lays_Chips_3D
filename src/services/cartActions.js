import {
  buildPack3Key,
  buildSingleKey,
  MAX_BUNDLE_QTY,
  MAX_SINGLE_QTY,
  SKU_BY_ID,
} from '../../shared/catalogPricing.js';
import { sceneState, updateDiscreteState } from '../three/sceneState.js';

function cloneCartItems(items) {
  return Array.isArray(items)
    ? items.map((item) => ({
        ...item,
        flavorIds: Array.isArray(item.flavorIds) ? [...item.flavorIds] : undefined,
      }))
    : [];
}

/**
 * Adds or increments an individual flavor bag in the unified unlimited cart.
 */
export function addSingleBagToCart(flavorId, quantityDelta = 1, { openCart = false } = {}) {
  const sku = typeof flavorId === 'string' ? SKU_BY_ID.get(flavorId.trim()) : null;
  if (!sku) return false;

  const delta = Math.max(1, Math.round(Number(quantityDelta) || 1));
  const key = buildSingleKey(sku.id);
  const next = cloneCartItems(sceneState.cartItems);
  const existingIdx = next.findIndex((i) => i.key === key && i.kind === 'single');

  if (existingIdx !== -1) {
    next[existingIdx].quantity = Math.min(
      MAX_SINGLE_QTY,
      next[existingIdx].quantity + delta
    );
  } else {
    next.push({
      key,
      kind: 'single',
      flavorId: sku.id,
      flavorIds: [sku.id],
      quantity: Math.min(MAX_SINGLE_QTY, delta),
    });
  }

  const patch = {
    cartItems: next,
    lastCartEvent: {
      type: 'add',
      key,
      flavorId: sku.id,
      name: sku.name,
      seq: Date.now(),
    },
  };
  if (openCart) {
    patch.cartOpen = true;
    patch.cartDismissedOnShop = false;
  }
  updateDiscreteState(patch);
  return true;
}

/**
 * Adds a validated 3-unique-flavor Custom 3-Pack Bundle to the unified cart.
 */
export function addPack3BundleToCart(flavorIds, quantityDelta = 1, { openCart = true } = {}) {
  const cleanIds = Array.isArray(flavorIds)
    ? flavorIds.filter((id) => typeof id === 'string' && SKU_BY_ID.has(id.trim())).map((id) => id.trim())
    : [];
  const uniqueIds = [...new Set(cleanIds)];
  if (uniqueIds.length !== 3) return false;

  const delta = Math.max(1, Math.round(Number(quantityDelta) || 1));
  const key = buildPack3Key(uniqueIds);
  const next = cloneCartItems(sceneState.cartItems);
  const existingIdx = next.findIndex((i) => i.key === key && i.kind === 'pack3');

  if (existingIdx !== -1) {
    next[existingIdx].quantity = Math.min(
      MAX_BUNDLE_QTY,
      next[existingIdx].quantity + delta
    );
  } else {
    next.push({
      key,
      kind: 'pack3',
      flavorId: uniqueIds[0],
      flavorIds: uniqueIds,
      quantity: Math.min(MAX_BUNDLE_QTY, delta),
    });
  }

  updateDiscreteState({
    cartItems: next,
    cartOpen: openCart ? true : sceneState.cartOpen,
    cartDismissedOnShop: openCart ? false : sceneState.cartDismissedOnShop,
    lastCartEvent: {
      type: 'pack3',
      key,
      flavorId: uniqueIds[0],
      name: 'Custom 3-Pack Bundle',
      seq: Date.now(),
    },
  });
  return true;
}

export function updateCartItemQuantity(itemKey, delta) {
  if (!itemKey) return false;
  const next = cloneCartItems(sceneState.cartItems);
  const idx = next.findIndex((i) => i.key === itemKey);
  if (idx === -1) return false;

  const item = next[idx];
  const maxQty = item.kind === 'pack3' ? MAX_BUNDLE_QTY : MAX_SINGLE_QTY;
  const nextQty = item.quantity + Math.round(Number(delta) || 0);

  if (nextQty <= 0) {
    next.splice(idx, 1);
    updateDiscreteState({
      cartItems: next,
      lastCartEvent: { type: 'remove', key: itemKey, seq: Date.now() },
    });
    return true;
  }

  item.quantity = Math.min(maxQty, nextQty);
  updateDiscreteState({
    cartItems: next,
    lastCartEvent: { type: 'qty', key: itemKey, seq: Date.now() },
  });
  return true;
}

export function removeCartItem(itemKey) {
  if (!itemKey) return false;
  const next = cloneCartItems(sceneState.cartItems).filter((i) => i.key !== itemKey);
  updateDiscreteState({
    cartItems: next,
    lastCartEvent: { type: 'remove', key: itemKey, seq: Date.now() },
  });
  return true;
}

export function clearCartItems() {
  updateDiscreteState({
    cartItems: [],
    lastCartEvent: { type: 'clear', key: 'all', seq: Date.now() },
  });
}

export function setCartOpen(isOpen, { fromUserClose = false } = {}) {
  const nextOpen = Boolean(isOpen);
  updateDiscreteState({
    cartOpen: nextOpen,
    cartDismissedOnShop: !nextOpen && fromUserClose ? true : nextOpen ? false : sceneState.cartDismissedOnShop,
  });
}

