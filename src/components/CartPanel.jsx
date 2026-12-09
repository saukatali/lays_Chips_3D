import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import gsap from 'gsap';
import { FLAVORS } from '../data/flavors.js';
import { formatInrFromPaise } from '../../shared/catalogPricing.js';
import { useSceneState } from '../hooks/useSceneState.js';
import { sceneState, updateDiscreteState } from '../three/sceneState.js';
import {
  clearCartItems,
  removeCartItem,
  setCartOpen,
  updateCartItemQuantity,
} from '../services/cartActions.js';
import { computeClientCartPreview } from '../services/checkoutApi.js';

const selectCartSlice = (s) => ({
  cartItems: s.cartItems,
  cartOpen: s.cartOpen,
  lastCartEvent: s.lastCartEvent,
  checkoutConfig: s.checkoutConfig,
  shopBagUrls: s.shopBagUrls,
  activeSection: s.activeSection,
});

function CartBagThumb({ flavor, bagUrl }) {
  return (
    <span
      className="cl-cart-item__thumb"
      style={{ '--item-accent': flavor?.color || '#f2b705' }}
    >
      {bagUrl ? (
        <img src={bagUrl} alt={flavor?.name || ''} draggable="false" />
      ) : (
        <span className="cl-cart-item__thumb-code">{flavor?.code || '01'}</span>
      )}
    </span>
  );
}

export function CartPanel({ reducedMotion = false, isCompactViewport = false, onNavigate }) {
  const {
    cartItems,
    cartOpen,
    lastCartEvent,
    checkoutConfig,
    shopBagUrls,
    activeSection,
  } = useSceneState(selectCartSlice);

  const [removingKey, setRemovingKey] = useState(null);
  const [pulsingKey, setPulsingKey] = useState(null);

  const panelRef = useRef(null);
  const scrollListRef = useRef(null);
  const prevKeysRef = useRef(new Set());

  const flavorMetaById = useMemo(() => {
    const map = new Map();
    FLAVORS.forEach((f, idx) => map.set(f.id, { flavor: f, flavorIdx: idx }));
    return map;
  }, []);

  const summary = useMemo(
    () => computeClientCartPreview(cartItems, checkoutConfig),
    [cartItems, checkoutConfig]
  );

  // Subtle entrance animation only on newly added cards inside the open Cart panel
  useEffect(() => {
    const currentKeys = new Set(summary.items.map((item) => item.key));
    const addedKeys = [];
    currentKeys.forEach((k) => {
      if (!prevKeysRef.current.has(k)) addedKeys.push(k);
    });
    prevKeysRef.current = currentKeys;

    if (!cartOpen || reducedMotion || addedKeys.length === 0 || !panelRef.current) {
      return;
    }

    addedKeys.forEach((key) => {
      const card = panelRef.current?.querySelector(
        `.cl-cart-item[data-cart-key="${CSS.escape(key)}"]`
      );
      if (card) {
        gsap.fromTo(
          card,
          { opacity: 0, y: 14, scale: 0.96 },
          {
            opacity: 1,
            y: 0,
            scale: 1,
            duration: 0.34,
            ease: 'power3.out',
            clearProps: 'transform,opacity',
          }
        );
      }
    });
  }, [summary.items, cartOpen, reducedMotion]);

  // Brief pulse highlight + scroll ONLY the Cart internal list container cleanly (never page scrollIntoView)
  useEffect(() => {
    if (!lastCartEvent?.key || !cartOpen) return undefined;
    if (lastCartEvent.type === 'qty' || lastCartEvent.type === 'add' || lastCartEvent.type === 'pack3') {
      setPulsingKey(lastCartEvent.key);
      const container = scrollListRef.current;
      const itemEl = container?.querySelector(
        `.cl-cart-item[data-cart-key="${CSS.escape(lastCartEvent.key)}"]`
      );
      if (container && itemEl && (lastCartEvent.type === 'add' || lastCartEvent.type === 'pack3')) {
        window.requestAnimationFrame(() => {
          const viewTop = container.scrollTop;
          const viewHeight = container.clientHeight;
          const elTop = itemEl.offsetTop;
          const elBottom = elTop + itemEl.offsetHeight;
          const pad = 10;

          if (elBottom > viewTop + viewHeight - pad) {
            container.scrollTo({
              top: Math.max(0, elBottom - viewHeight + pad),
              behavior: reducedMotion ? 'auto' : 'smooth',
            });
          } else if (elTop < viewTop + pad) {
            container.scrollTo({
              top: Math.max(0, elTop - pad),
              behavior: reducedMotion ? 'auto' : 'smooth',
            });
          }
        });
      }
      const id = window.setTimeout(() => setPulsingKey(null), 360);
      return () => window.clearTimeout(id);
    }
    return undefined;
  }, [lastCartEvent, cartOpen, reducedMotion]);

  // Escape key collapses cart panel gracefully
  useEffect(() => {
    if (!cartOpen) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape' && !sceneState.checkoutOpen) {
        setCartOpen(false, { fromUserClose: true });
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [cartOpen]);

  const handleCloseCart = useCallback(() => {
    setCartOpen(false, { fromUserClose: true });
  }, []);

  const handleAnimatedRemove = useCallback(
    (key) => {
      if (reducedMotion || !panelRef.current) {
        removeCartItem(key);
        return;
      }
      const el = panelRef.current.querySelector(
        `.cl-cart-item[data-cart-key="${CSS.escape(key)}"]`
      );
      if (!el) {
        removeCartItem(key);
        return;
      }
      setRemovingKey(key);
      gsap.to(el, {
        opacity: 0,
        x: 24,
        scale: 0.94,
        duration: 0.22,
        ease: 'power2.in',
        onComplete: () => {
          setRemovingKey(null);
          removeCartItem(key);
        },
      });
    },
    [reducedMotion]
  );

  const handleOpenCheckout = useCallback(() => {
    if (summary.items.length === 0) return;
    const activeOrderAlreadyPaid = sceneState.activeOrder?.paymentStatus === 'PAID';
    const nextIdemKey =
      !activeOrderAlreadyPaid && sceneState.checkoutIdempotencyKey
        ? sceneState.checkoutIdempotencyKey
        : `idem_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;

    updateDiscreteState({
      checkoutIdempotencyKey: nextIdemKey,
      checkoutOpen: true,
      checkoutStep: 'customer',
      checkoutQuote: null,
      activeOrder: activeOrderAlreadyPaid ? null : sceneState.activeOrder,
    });
  }, [summary.items.length]);

  const handleBrowseAction = useCallback(
    (sectionId) => {
      setCartOpen(false, { fromUserClose: true });
      onNavigate?.(sectionId);
    },
    [onNavigate]
  );

  if (!cartOpen) return null;

  // On Desktop while inside Shop, keep Shop cards side-by-side & unblocked with zero backdrop scrim.
  // On Mobile/Tablet (<1024px) or outside Shop, show backdrop scrim & prevent background page interaction.
  const showBackdrop = isCompactViewport || activeSection !== 'shop';

  return (
    <div
      className={`cl-cart-shell ${showBackdrop ? 'has-backdrop' : 'is-docked-shop'}`}
      role="region"
      aria-label="Shopping Cart Panel"
    >
      {showBackdrop && (
        <div
          className="cl-cart-scrim"
          aria-hidden="true"
          onClick={handleCloseCart}
        />
      )}

      <aside
        ref={panelRef}
        className="cl-cart-panel"
        data-lenis-prevent
        aria-labelledby="cl-cart-heading"
      >
        {/* Sticky Cart Header */}
        <header className="cl-cart-head">
          <div className="cl-cart-head__titles">
            <span className="tech-label cl-cart-head__eyebrow">CRUNCH LAB — BASKET</span>
            <div className="cl-cart-head__row">
              <h2 id="cl-cart-heading" className="cl-cart-head__title">
                YOUR CART
              </h2>
              <span className="tech-label cl-cart-head__count" data-cart-total-count={summary.totalItemCount}>
                {summary.totalItemCount} {summary.totalItemCount === 1 ? 'ITEM' : 'ITEMS'}
              </span>
            </div>
          </div>

          <div className="cl-cart-head__actions">
            {summary.items.length > 0 && (
              <button
                type="button"
                className="cl-cart-clear-btn"
                onClick={clearCartItems}
                aria-label="Clear all items from cart"
              >
                Clear
              </button>
            )}
            <button
              type="button"
              className="cl-cart-close-btn"
              onClick={handleCloseCart}
              aria-label="Collapse cart panel"
              title="Collapse Cart"
            >
              ×
            </button>
          </div>
        </header>

        {/* Internal Scrollable Items Container (unlimited items) */}
        <div ref={scrollListRef} className="cl-cart-scroll" data-lenis-prevent>
          {summary.items.length === 0 ? (
            <div className="cl-cart-empty">
              <div className="cl-cart-empty__icon" aria-hidden="true">
                <svg
                  width="26"
                  height="26"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M5 10h14l-1.4 9H6.4L5 10Z" />
                  <path d="M9 10V6a3 3 0 0 1 6 0v4" />
                </svg>
              </div>
              <h3>YOUR CART IS EMPTY</h3>
              <p>
                Add unlimited individual flavors from <strong>Shop</strong> ({formatInrFromPaise(summary.unitBagPaise)} each) or craft a{' '}
                <strong>Custom 3-Pack Bundle</strong> ({formatInrFromPaise(summary.pack3PricePaise)} · Save{' '}
                {formatInrFromPaise(summary.perPackDiscountPaise)}).
              </p>
              <div className="cl-cart-empty__ctas">
                <button
                  type="button"
                  className="cl-cart-empty__btn is-primary"
                  onClick={() => handleBrowseAction('shop')}
                >
                  Browse Shop Bags
                </button>
                <button
                  type="button"
                  className="cl-cart-empty__btn"
                  onClick={() => handleBrowseAction('build')}
                >
                  Build a 3-Pack
                </button>
              </div>
            </div>
          ) : (
            <ul className="cl-cart-list" role="list" aria-label="Cart items">
              {summary.items.map((item) => {
                const isPack3 = item.kind === 'pack3';
                const leadMeta = flavorMetaById.get(item.flavorId);
                const leadColor = leadMeta?.flavor?.color || '#f2b705';
                const isPulsing = pulsingKey === item.key;

                return (
                  <li
                    key={item.key}
                    data-cart-key={item.key}
                    data-cart-kind={item.kind}
                    className={`cl-cart-item ${isPack3 ? 'is-pack3' : 'is-single'} ${
                      isPulsing ? 'is-updating' : ''
                    } ${removingKey === item.key ? 'is-removing' : ''}`}
                    style={{ '--item-accent': leadColor }}
                  >
                    <div className="cl-cart-item__media">
                      {isPack3 ? (
                        <div className="cl-cart-pack-thumbs" aria-hidden="true">
                          {item.flavors.map((fl) => {
                            const fMeta = flavorMetaById.get(fl.id);
                            return (
                              <CartBagThumb
                                key={fl.id}
                                flavor={fl}
                                bagUrl={fMeta ? shopBagUrls?.[fMeta.flavorIdx] : null}
                              />
                            );
                          })}
                        </div>
                      ) : (
                        <CartBagThumb
                          flavor={leadMeta?.flavor || item.flavors[0]}
                          bagUrl={leadMeta ? shopBagUrls?.[leadMeta.flavorIdx] : null}
                        />
                      )}
                    </div>

                    <div className="cl-cart-item__body">
                      <div className="cl-cart-item__top">
                        <div className="cl-cart-item__title-group">
                          <span className="cl-cart-item__name">
                            {isPack3 ? 'Custom 3-Pack Bundle' : item.name}
                          </span>
                          {isPack3 ? (
                            <span className="tech-label cl-cart-item__sub">
                              {item.shortLabel}
                            </span>
                          ) : (
                            <span className="tech-label cl-cart-item__sub">
                              {formatInrFromPaise(item.unitPricePaise)} / bag · {item.weightGrams}g
                            </span>
                          )}
                        </div>

                        <button
                          type="button"
                          className="cl-cart-item__remove"
                          onClick={() => handleAnimatedRemove(item.key)}
                          aria-label={`Remove ${item.name} from cart`}
                          title="Remove item"
                        >
                          ×
                        </button>
                      </div>

                      <div className="cl-cart-item__bottom">
                        <div className="cl-cart-qty" role="group" aria-label={`Quantity for ${item.name}`}>
                          <button
                            type="button"
                            className="cl-cart-qty__btn"
                            onClick={() =>
                              item.quantity <= 1
                                ? handleAnimatedRemove(item.key)
                                : updateCartItemQuantity(item.key, -1)
                            }
                            aria-label={`Decrease ${item.name} quantity`}
                          >
                            −
                          </button>
                          <span className="cl-cart-qty__val" data-item-qty={item.quantity}>
                            {item.quantity}
                          </span>
                          <button
                            type="button"
                            className="cl-cart-qty__btn"
                            onClick={() => updateCartItemQuantity(item.key, 1)}
                            aria-label={`Increase ${item.name} quantity`}
                          >
                            +
                          </button>
                        </div>

                        <div className="cl-cart-item__price-col">
                          {isPack3 && (
                            <span className="cl-cart-item__save-pill">
                              SAVE {formatInrFromPaise(item.lineDiscountPaise)}
                            </span>
                          )}
                          <span className="cl-cart-item__line-total">
                            {formatInrFromPaise(item.lineTotalPaise)}
                          </span>
                        </div>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {/* Sticky Cart Summary & Checkout Footer */}
        {summary.items.length > 0 && (
          <footer className="cl-cart-footer">
            <div className="cl-cart-breakdown">
              <div className="cl-cart-row">
                <span>
                  Subtotal ({summary.totalBagCount} bag{summary.totalBagCount === 1 ? '' : 's'})
                </span>
                <span data-cart-subtotal={summary.subtotalPaise}>
                  {formatInrFromPaise(summary.subtotalPaise)}
                </span>
              </div>

              <div className={`cl-cart-row ${summary.discountPaise > 0 ? 'is-discount' : 'is-muted'}`}>
                <span>
                  {summary.pack3BundleCount > 0
                    ? `3-Pack Bundle Discount (${summary.pack3BundleCount}×)`
                    : 'Bundle Discount'}
                </span>
                <span data-cart-discount={summary.discountPaise}>
                  {summary.discountPaise > 0
                    ? `−${formatInrFromPaise(summary.discountPaise)}`
                    : '₹0 (Build 3-Pack to save ₹30)'}
                </span>
              </div>

              <div className="cl-cart-row is-total">
                <span>Grand Total</span>
                <strong data-cart-grand-total={summary.merchandiseTotalPaise}>
                  {formatInrFromPaise(summary.merchandiseTotalPaise)}
                </strong>
              </div>
            </div>

            <button
              type="button"
              className="cl-cart-checkout-btn"
              onClick={handleOpenCheckout}
            >
              <span>PROCEED TO CHECKOUT</span>
              <span className="cl-cart-checkout-btn__price">
                {formatInrFromPaise(summary.merchandiseTotalPaise)}
              </span>
            </button>

            <p className="tech-label cl-cart-footer__note">
              SHIPPING &amp; TAXES VERIFIED BY SERVER AT REVIEW
            </p>
          </footer>
        )}
      </aside>
    </div>
  );
}

