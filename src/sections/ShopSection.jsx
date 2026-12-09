import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { FLAVORS, getOrderedFlavors } from '../data/flavors.js';
import { formatInrFromPaise } from '../../shared/catalogPricing.js';
import { ShopFlavorGarnish } from '../components/ShopFlavorGarnish.jsx';
import { useSceneState } from '../hooks/useSceneState.js';
import { computeClientCartPreview } from '../services/checkoutApi.js';
import { removeCartItem, setCartOpen } from '../services/cartActions.js';
import { sceneState, updateDiscreteState } from '../three/sceneState.js';
import { triggerSharedPackSelection } from '../utils/productFlightAnimation.js';

gsap.registerPlugin(ScrollTrigger);

const selectShopSlice = (s) => ({
  preloaderDone: s.preloaderPhase === 'done' || s.introCompleted,
  shopBagUrls: s.shopBagUrls,
  cartItems: s.cartItems,
  cartOpen: s.cartOpen,
  lastCartEvent: s.lastCartEvent,
  checkoutConfig: s.checkoutConfig,
  spotlightFlavorId: s.spotlightFlavorId,
  activeSection: s.activeSection,
  headerLight: s.headerLight,
});

function FallbackBagVector({ flavor }) {
  return (
    <div
      className="shop-bag-fallback"
      style={{
        '--fb-color': flavor.color,
        '--fb-deep': flavor.deep,
        '--fb-glow': flavor.glow,
      }}
    >
      <div className="shop-bag-fallback__seal" />
      <div className="shop-bag-fallback__sun">Lay&apos;s</div>
      <div className="shop-bag-fallback__label">{flavor.name}</div>
    </div>
  );
}

export function ShopSection({ reducedMotion = false }) {
  const {
    preloaderDone,
    shopBagUrls,
    cartItems,
    cartOpen,
    lastCartEvent,
    checkoutConfig,
    spotlightFlavorId,
    activeSection,
    headerLight,
  } = useSceneState(selectShopSlice);

  const [hoveredId, setHoveredId] = useState(null);
  const [dismissedToastSeq, setDismissedToastSeq] = useState(0);

  const sectionRef = useRef(null);
  const headerRef = useRef(null);
  const gridRef = useRef(null);
  const bagFloatRefs = useRef([]);

  const shopItems = useMemo(() => getOrderedFlavors(), []);

  const cartSummary = useMemo(
    () => computeClientCartPreview(cartItems, checkoutConfig),
    [cartItems, checkoutConfig]
  );

  const qtyByFlavorInCart = useMemo(() => {
    const map = new Map();
    cartSummary.items.forEach((line) => {
      if (line.kind === 'single') {
        map.set(line.flavorId, (map.get(line.flavorId) || 0) + line.quantity);
      } else if (Array.isArray(line.flavorIds)) {
        line.flavorIds.forEach((id) => {
          map.set(id, (map.get(id) || 0) + line.quantity);
        });
      }
    });
    return map;
  }, [cartSummary.items]);

  const meterDotColors = useMemo(() => {
    const dots = [];
    for (const line of cartSummary.items) {
      for (const fl of line.flavors) {
        if (!dots.some((d) => d.id === fl.id)) {
          dots.push({ id: fl.id, color: fl.color });
        }
        if (dots.length >= 3) break;
      }
      if (dots.length >= 3) break;
    }
    return dots;
  }, [cartSummary.items]);

  useEffect(() => {
    const el = sectionRef.current;
    if (!el || !preloaderDone) return undefined;

    const ctx = gsap.context(() => {
      // Coordinate smooth cream backdrop & Header activation without dead scroll zones
      ScrollTrigger.create({
        trigger: el,
        start: 'top 46%',
        end: 'bottom 45%',
        refreshPriority: -1,
        invalidateOnRefresh: true,
        onEnter: () => {
          sceneState.creamMix = 1;
          sceneState.stormWeight = 0;
          sceneState.insideWeight = 0;
          sceneState.heroWeight = 0;
          updateDiscreteState({ activeSection: 'shop', headerLight: true });
        },
        onEnterBack: () => {
          sceneState.creamMix = 1;
          sceneState.stormWeight = 0;
          sceneState.insideWeight = 0;
          sceneState.heroWeight = 0;
          updateDiscreteState({ activeSection: 'shop', headerLight: true });
        },
        onLeaveBack: () => {
          updateDiscreteState({ activeSection: 'inside' });
        },
      });

      const headerEls = headerRef.current?.querySelectorAll('.shop-anim-head');
      const cards = gridRef.current?.querySelectorAll('.shop-card');
      const bags = gridRef.current?.querySelectorAll('.shop-card__bag-float');

      if (reducedMotion) {
        if (headerEls?.length) gsap.set(headerEls, { opacity: 1, y: 0 });
        if (cards?.length) gsap.set(cards, { opacity: 1, y: 0, scale: 1 });
        if (bags?.length) gsap.set(bags, { y: 0, rotation: 0 });
        return;
      }

      if (headerEls?.length) {
        gsap.fromTo(
          headerEls,
          { opacity: 0, y: 20 },
          {
            opacity: 1,
            y: 0,
            duration: 0.62,
            stagger: 0.07,
            ease: 'power3.out',
            scrollTrigger: {
              trigger: el,
              start: 'top 92%',
              end: 'top 55%',
              toggleActions: 'play none none reverse',
              invalidateOnRefresh: true,
            },
          }
        );
      }

      if (cards?.length) {
        gsap.fromTo(
          cards,
          { opacity: 0, y: 34, scale: 0.95 },
          {
            opacity: 1,
            y: 0,
            scale: 1,
            duration: 0.58,
            stagger: { amount: 0.36, from: 'start' },
            ease: 'power3.out',
            scrollTrigger: {
              trigger: gridRef.current,
              start: 'top 94%',
              end: 'top 60%',
              toggleActions: 'play none none reverse',
              invalidateOnRefresh: true,
            },
          }
        );
      }

      if (bags?.length) {
        gsap.fromTo(
          bags,
          { y: 18, rotation: -3 },
          {
            y: 0,
            rotation: 0,
            duration: 0.7,
            stagger: { amount: 0.38, from: 'start' },
            ease: 'power3.out',
            scrollTrigger: {
              trigger: gridRef.current,
              start: 'top 94%',
              end: 'top 60%',
              toggleActions: 'play none none reverse',
              invalidateOnRefresh: true,
            },
          }
        );
      }
    }, el);

    ScrollTrigger.refresh();
    return () => ctx.revert();
  }, [preloaderDone, reducedMotion]);

  const handlePackSelect = useCallback(
    (flavorId, displayIdx, triggerMode) => {
      const floatContainer = bagFloatRefs.current[displayIdx];
      const sourceEl =
        floatContainer?.querySelector('.shop-card__bag-img, .shop-bag-fallback') ||
        floatContainer;
      const sourceCardEl = gridRef.current?.querySelector(
        `.shop-card[data-flavor-id="${flavorId}"]`
      );

      triggerSharedPackSelection({
        flavorId,
        sourceEl,
        sourceCardEl,
        sourceSection: 'shop',
        triggerMode,
        reducedMotion,
      });
    },
    [reducedMotion]
  );

  const handleCardPointerMove = useCallback(
    (e) => {
      if (reducedMotion || e.pointerType === 'touch') return;
      const card = e.currentTarget;
      const rect = card.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const nx = ((e.clientX - rect.left) / rect.width - 0.5) * 2;
      const ny = ((e.clientY - rect.top) / rect.height - 0.5) * 2;
      card.style.setProperty('--tilt-y', `${(nx * 8.5).toFixed(2)}deg`);
      card.style.setProperty('--tilt-x', `${(-ny * 8.5).toFixed(2)}deg`);
      card.style.setProperty('--bag-shift-x', `${(nx * 7).toFixed(1)}px`);
      card.style.setProperty('--bag-shift-y', `${(ny * 5).toFixed(1)}px`);
      card.style.setProperty('--bag-rot', `${(nx * 4.5).toFixed(2)}deg`);
    },
    [reducedMotion]
  );

  const handleCardPointerLeave = useCallback((e) => {
    setHoveredId(null);
    const card = e.currentTarget;
    card.style.setProperty('--tilt-y', '0deg');
    card.style.setProperty('--tilt-x', '0deg');
    card.style.setProperty('--bag-shift-x', '0px');
    card.style.setProperty('--bag-shift-y', '0px');
    card.style.setProperty('--bag-rot', '0deg');
  }, []);

  // Active floating toast shown when Cart drawer is collapsed or on compact screens
  const activeToast = useMemo(() => {
    if (cartSummary.items.length === 0) return null;
    if (lastCartEvent?.seq && lastCartEvent.seq === dismissedToastSeq) return null;

    const latestLine = cartSummary.items[cartSummary.items.length - 1];
    if (!latestLine) return null;

    const fl = FLAVORS.find((f) => f.id === latestLine.flavorId) || FLAVORS[0];
    return {
      seq: lastCartEvent?.seq || 1,
      itemKey: latestLine.key,
      swatch: fl?.color || '#f2b705',
      code: `${cartSummary.totalItemCount}`,
      title: `${latestLine.name.toUpperCase()} IN CART · ${formatInrFromPaise(
        cartSummary.merchandiseTotalPaise
      )}`,
      desc:
        cartSummary.totalItemCount > 1
          ? `${cartSummary.totalItemCount} items ready in Cart — add any flavor or open Cart`
          : fl.tagline,
      flavorName: latestLine.name,
    };
  }, [cartSummary, lastCartEvent, dismissedToastSeq]);

  return (
    <section
      ref={sectionRef}
      id="section-shop"
      className={`shop-section ${cartOpen ? 'is-cart-docked' : ''}`}
      aria-label="Grab a Bag Flavor Wall"
    >
      <div className="shop-container">
        <header ref={headerRef} className="shop-header">
          <div className="shop-header__left">
            <div className="tech-label shop-eyebrow shop-anim-head">
              THE WALL — PICK ANY FLAVORS
            </div>
            <h2 className="display-heading shop-heading shop-anim-head">
              <span>GRAB</span>
              <span>A BAG</span>
            </h2>
          </div>

          <div className="shop-header__right shop-anim-head">
            <button
              type="button"
              className={`shop-pack-meter ${cartSummary.totalItemCount > 0 ? 'is-has-items' : ''} ${
                cartOpen ? 'is-complete' : ''
              }`}
              onClick={() => setCartOpen(!cartOpen, { fromUserClose: cartOpen })}
              aria-expanded={cartOpen}
              aria-label={`Open shopping cart (${cartSummary.totalItemCount} items)`}
              aria-live="polite"
            >
              <span className="shop-pack-meter__dots" aria-hidden="true">
                {[0, 1, 2].map((idx) => {
                  const d = meterDotColors[idx] || null;
                  return (
                    <span
                      key={idx}
                      className={`shop-pack-meter__dot ${d ? 'is-filled' : ''}`}
                      style={d ? { backgroundColor: d.color } : undefined}
                    />
                  );
                })}
              </span>
              <span className="tech-label shop-pack-meter__label">
                {cartSummary.totalItemCount > 0
                  ? `CART · ${cartSummary.totalItemCount} ${
                      cartSummary.totalItemCount === 1 ? 'ITEM' : 'ITEMS'
                    } · ${formatInrFromPaise(cartSummary.merchandiseTotalPaise)} ${
                      cartOpen ? '▾' : '→'
                    }`
                  : `CART · EMPTY · ${formatInrFromPaise(cartSummary.unitBagPaise)}/BAG`}
              </span>
            </button>

            <p className="shop-hint">
              Click any packet or{' '}
              <span className="shop-hint__icon" aria-hidden="true">
                +
              </span>{' '}
              ({formatInrFromPaise(cartSummary.unitBagPaise)} each) to add unlimited flavors to Cart.
            </p>
          </div>
        </header>

        <div ref={gridRef} className="shop-grid" role="list">
          {shopItems.map(({ flavor, flavorIdx, displayIdx, displayCode }) => {
            const qtyInCart = qtyByFlavorInCart.get(flavor.id) || 0;
            const inCart = qtyInCart > 0;
            const isHovered = hoveredId === flavor.id;
            const bagUrl = shopBagUrls?.[flavorIdx];
            const isDarkInk = flavor.ink.toLowerCase() === '#171310';
            const isSpotlighted = spotlightFlavorId === flavor.id;

            return (
              <article
                key={flavor.id}
                role="listitem"
                data-flavor-id={flavor.id}
                className={`shop-card ${inCart ? 'is-selected' : ''} ${
                  isSpotlighted ? 'is-product-spotlight' : ''
                } ${isHovered ? 'is-hovered' : ''} ${isDarkInk ? 'is-light-surface' : ''}`}
                style={{
                  '--card-bg': flavor.color,
                  '--card-deep': flavor.deep,
                  '--card-glow': flavor.glow,
                  '--card-ink': flavor.ink,
                  '--card-accent': flavor.accent,
                }}
                onPointerEnter={() => setHoveredId(flavor.id)}
                onPointerMove={handleCardPointerMove}
                onPointerLeave={handleCardPointerLeave}
              >
                <div className="shop-card__frame" aria-hidden="true" />

                <div className="shop-card__surface">
                  {/* Direct Product Surface / Packet Click -> Spotlight + Shared Fly-to-Cart */}
                  <button
                    type="button"
                    className="shop-card__product-btn"
                    onClick={() => handlePackSelect(flavor.id, displayIdx, 'product')}
                    aria-label={`Add ${flavor.name} (${formatInrFromPaise(cartSummary.unitBagPaise)}) to cart`}
                  >
                    <div className="shop-card__head">
                      <h3 className="shop-card__title">
                        {flavor.lines.map((line) => (
                          <span key={`${flavor.id}-${line}`}>{line}</span>
                        ))}
                      </h3>
                    </div>

                    <div className="shop-card__stage">
                      <div className="shop-card__bag-shadow" aria-hidden="true" />
                      <div className="shop-card__spot-glow" aria-hidden="true" />

                      <div className="shop-card__garnish" aria-hidden="true">
                        <ShopFlavorGarnish flavorId={flavor.id} />
                      </div>

                      <div
                        ref={(el) => {
                          bagFloatRefs.current[displayIdx] = el;
                        }}
                        className="shop-card__bag-float"
                      >
                        <div className="shop-card__bag-hover">
                          {bagUrl ? (
                            <img
                              className="shop-card__bag-img"
                              src={bagUrl}
                              alt={`Lay's ${flavor.name} chip bag`}
                              loading="lazy"
                              draggable={false}
                            />
                          ) : (
                            <FallbackBagVector flavor={flavor} />
                          )}
                        </div>
                      </div>
                    </div>
                  </button>

                  <div className="shop-card__foot">
                    <div className="shop-card__meta">
                      <span className="shop-card__index">{displayCode}</span>
                      {inCart ? (
                        <span className="shop-card__selected-tag">
                          IN CART ×{qtyInCart}
                        </span>
                      ) : (
                        <span className="shop-card__price-tag">
                          {formatInrFromPaise(cartSummary.unitBagPaise)}
                        </span>
                      )}
                    </div>

                    <button
                      type="button"
                      className={`shop-card__plus ${inCart ? 'is-active' : ''}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        handlePackSelect(flavor.id, displayIdx, 'plus');
                      }}
                      aria-label={
                        inCart
                          ? `Add another ${flavor.name} bag to cart (${qtyInCart} in cart)`
                          : `Add ${flavor.name} to cart`
                      }
                    >
                      <svg
                        width="13"
                        height="13"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2.8"
                        strokeLinecap="round"
                        aria-hidden="true"
                      >
                        <line x1="12" y1="5" x2="12" y2="19" />
                        <line x1="5" y1="12" x2="19" y2="12" />
                      </svg>
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </div>

      {/* Compact Cart Summary Toast when Cart drawer is collapsed or on mobile */}
      {activeToast && activeSection === 'shop' && headerLight && !cartOpen && (
        <div className="shop-toast" role="status" aria-live="polite">
          <span
            className="shop-toast__swatch"
            style={{ backgroundColor: activeToast.swatch }}
            aria-hidden="true"
          />
          <div className="shop-toast__body">
            <div className="shop-toast__title">
              <span className="shop-toast__code">{activeToast.code}</span>
              <span>{activeToast.title}</span>
            </div>
            <div className="shop-toast__desc">{activeToast.desc}</div>
          </div>
          <button
            type="button"
            className="shop-toast__jump"
            onClick={() => setCartOpen(true)}
          >
            View Cart →
          </button>
          <button
            type="button"
            className="shop-toast__remove"
            onClick={() => {
              setDismissedToastSeq(activeToast.seq);
              if (cartSummary.totalItemCount === 1) {
                removeCartItem(activeToast.itemKey);
              }
            }}
            aria-label="Dismiss notification"
          >
            ✕
          </button>
        </div>
      )}
    </section>
  );
}
