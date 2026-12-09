import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { FLAVORS, getOrderedFlavors } from '../data/flavors.js';
import { ShopFlavorGarnish } from '../components/ShopFlavorGarnish.jsx';
import { useSceneState } from '../hooks/useSceneState.js';
import { sceneState, updateDiscreteState } from '../three/sceneState.js';
import {
  clearPackFeedback,
  removeSharedPackSlot,
  triggerSharedPackSelection,
} from '../utils/productFlightAnimation.js';

gsap.registerPlugin(ScrollTrigger);

const selectShopSlice = (s) => ({
  preloaderDone: s.preloaderPhase === 'done' || s.introCompleted,
  shopBagUrls: s.shopBagUrls,
  buildPackSlots: s.buildPackSlots,
  buildPackFlights: s.buildPackFlights,
  packFeedback: s.packFeedback,
  lastPackLanded: s.lastPackLanded,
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

export function ShopSection({ reducedMotion = false, onViewPack }) {
  const {
    preloaderDone,
    shopBagUrls,
    buildPackSlots,
    buildPackFlights,
    packFeedback,
    lastPackLanded,
    spotlightFlavorId,
    activeSection,
    headerLight,
  } = useSceneState(selectShopSlice);

  const [hoveredId, setHoveredId] = useState(null);

  const sectionRef = useRef(null);
  const headerRef = useRef(null);
  const gridRef = useRef(null);
  const bagFloatRefs = useRef([]);

  const shopItems = useMemo(() => getOrderedFlavors(), []);

  const normalizedSlots = useMemo(
    () =>
      [0, 1, 2].map((i) =>
        Array.isArray(buildPackSlots) && typeof buildPackSlots[i] === 'string'
          ? buildPackSlots[i]
          : null
      ),
    [buildPackSlots]
  );

  const reservedByFlavor = useMemo(() => {
    const map = new Map();
    normalizedSlots.forEach((id, idx) => {
      if (id) map.set(id, { slotIdx: idx, isCommitted: true });
    });
    if (buildPackFlights && typeof buildPackFlights === 'object') {
      Object.entries(buildPackFlights).forEach(([slotIdxStr, id]) => {
        if (id && !map.has(id)) {
          map.set(id, { slotIdx: Number(slotIdxStr), isCommitted: false });
        }
      });
    }
    return map;
  }, [normalizedSlots, buildPackFlights]);

  const filledCount = normalizedSlots.filter(Boolean).length;
  const reservedFull = reservedByFlavor.size >= 3;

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

  // Active toast state synced cleanly with shared 3-Pack selections and feedback
  const activeToast = useMemo(() => {
    if (packFeedback) {
      const fbFlavor = packFeedback.flavorId
        ? FLAVORS.find((f) => f.id === packFeedback.flavorId)
        : null;
      return {
        isFeedback: true,
        swatch: fbFlavor?.color || '#f2b705',
        code: `${filledCount}/3`,
        title: packFeedback.message,
        desc:
          packFeedback.type === 'full'
            ? 'Remove a bag in Build Your 3 Pack below to swap.'
            : 'Choose a different Lay’s flavor for your 3-pack.',
        slotIdx: null,
      };
    }

    let slotIdx = -1;
    if (lastPackLanded?.flavorId) {
      slotIdx = normalizedSlots.indexOf(lastPackLanded.flavorId);
    }
    if (slotIdx === -1) {
      for (let i = normalizedSlots.length - 1; i >= 0; i--) {
        if (normalizedSlots[i]) {
          slotIdx = i;
          break;
        }
      }
    }
    if (slotIdx === -1) return null;

    const flavorId = normalizedSlots[slotIdx];
    const item = shopItems.find((entry) => entry.flavor.id === flavorId);
    if (!item) return null;

    return {
      isFeedback: false,
      swatch: item.flavor.color,
      code: `${filledCount}/3`,
      title:
        filledCount === 3
          ? `${item.flavor.name.toUpperCase()} IN SLOT 0${slotIdx + 1} — 3-PACK READY!`
          : `${item.flavor.name.toUpperCase()} IN SLOT 0${slotIdx + 1} (${filledCount}/3)`,
      desc: item.flavor.tagline,
      slotIdx,
      flavorName: item.flavor.name,
    };
  }, [filledCount, lastPackLanded, normalizedSlots, packFeedback, shopItems]);

  return (
    <section
      ref={sectionRef}
      id="section-shop"
      className="shop-section"
      aria-label="Grab a Bag Flavor Wall"
    >
      <div className="shop-container">
        <header ref={headerRef} className="shop-header">
          <div className="shop-header__left">
            <div className="tech-label shop-eyebrow shop-anim-head">
              THE WALL — PICK A BAG, ANY BAG
            </div>
            <h2 className="display-heading shop-heading shop-anim-head">
              <span>GRAB</span>
              <span>A BAG</span>
            </h2>
          </div>

          <div className="shop-header__right shop-anim-head">
            <button
              type="button"
              className={`shop-pack-meter ${filledCount === 3 ? 'is-complete' : ''} ${
                filledCount > 0 ? 'is-has-items' : ''
              }`}
              onClick={() => onViewPack?.()}
              aria-label={`View your 3-Pack selections (${filledCount} of 3 selected)`}
              aria-live="polite"
            >
              <span className="shop-pack-meter__dots" aria-hidden="true">
                {normalizedSlots.map((slotFlavorId, idx) => {
                  const slotFlavor = slotFlavorId
                    ? FLAVORS.find((f) => f.id === slotFlavorId)
                    : null;
                  return (
                    <span
                      key={idx}
                      className={`shop-pack-meter__dot ${slotFlavor ? 'is-filled' : ''}`}
                      style={slotFlavor ? { backgroundColor: slotFlavor.color } : undefined}
                    />
                  );
                })}
              </span>
              <span className="tech-label shop-pack-meter__label">
                {filledCount === 3
                  ? '3-PACK · 3/3 · REVIEW & CHECKOUT →'
                  : filledCount > 0
                    ? `3-PACK · ${filledCount}/3 · VIEW PACK →`
                    : '3-PACK · 0/3'}
              </span>
            </button>

            <p className="shop-hint">
              Click a packet or hit{' '}
              <span className="shop-hint__icon" aria-hidden="true">
                +
              </span>{' '}
              to fly it into your 3-pack.
            </p>
          </div>
        </header>

        <div ref={gridRef} className="shop-grid" role="list">
          {shopItems.map(({ flavor, flavorIdx, displayIdx, displayCode }) => {
            const reservation = reservedByFlavor.get(flavor.id);
            const isSelected = Boolean(reservation?.isCommitted);
            const isInFlight = Boolean(reservation && !reservation.isCommitted);
            const isClaimed = isSelected || isInFlight;
            const slotNumberLabel = reservation
              ? `SLOT 0${reservation.slotIdx + 1}`
              : null;
            const isHovered = hoveredId === flavor.id;
            const bagUrl = shopBagUrls?.[flavorIdx];
            const isDarkInk = flavor.ink.toLowerCase() === '#171310';
            const isSpotlighted = spotlightFlavorId === flavor.id;

            return (
              <article
                key={flavor.id}
                role="listitem"
                data-flavor-id={flavor.id}
                className={`shop-card ${isClaimed ? 'is-selected' : ''} ${
                  isInFlight ? 'is-flying' : ''
                } ${isSpotlighted ? 'is-product-spotlight' : ''} ${
                  !isClaimed && reservedFull ? 'is-pack-full' : ''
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
                  {/* Direct Product Surface / Packet Click -> Spotlight + Shared Fly-to-Selection */}
                  <button
                    type="button"
                    className="shop-card__product-btn"
                    onClick={() => handlePackSelect(flavor.id, displayIdx, 'product')}
                    aria-pressed={isClaimed}
                    aria-label={
                      isClaimed
                        ? `${flavor.name}, already in ${slotNumberLabel}`
                        : `Select ${flavor.name} packet for 3 pack`
                    }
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
                      {slotNumberLabel && (
                        <span className="shop-card__selected-tag">{slotNumberLabel}</span>
                      )}
                    </div>

                    <button
                      type="button"
                      className={`shop-card__plus ${isClaimed ? 'is-active' : ''}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        handlePackSelect(flavor.id, displayIdx, 'plus');
                      }}
                      aria-pressed={isClaimed}
                      aria-label={
                        isClaimed
                          ? `${flavor.name} selected in ${slotNumberLabel}`
                          : `Add ${flavor.name} to 3 pack`
                      }
                    >
                      {isClaimed ? (
                        <svg
                          width="13"
                          height="13"
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="3"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          aria-hidden="true"
                        >
                          <polyline points="20 6 9 17 4 12" />
                        </svg>
                      ) : (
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
                      )}
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </div>

      {/* Shared Live Selection / Feedback Notification */}
      {activeToast && activeSection === 'shop' && headerLight && (
        <div
          className={`shop-toast ${activeToast.isFeedback ? 'is-feedback' : ''}`}
          role="status"
          aria-live="polite"
        >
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
          {!activeToast.isFeedback && onViewPack && (
            <button
              type="button"
              className="shop-toast__jump"
              onClick={() => onViewPack()}
            >
              Review →
            </button>
          )}
          <button
            type="button"
            className="shop-toast__remove"
            onClick={() =>
              activeToast.isFeedback
                ? clearPackFeedback()
                : removeSharedPackSlot(activeToast.slotIdx)
            }
            aria-label={
              activeToast.isFeedback
                ? 'Dismiss notification'
                : `Remove ${activeToast.flavorName}`
            }
          >
            ✕
          </button>
        </div>
      )}
    </section>
  );
}
