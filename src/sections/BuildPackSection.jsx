import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { FLAVORS, getOrderedFlavors } from '../data/flavors.js';
import {
  formatInrFromPaise,
  MAX_BUNDLE_QTY,
  MIN_BUNDLE_QTY,
} from '../../shared/catalogPricing.js';
import { useSceneState } from '../hooks/useSceneState.js';
import { sceneState, updateDiscreteState } from '../three/sceneState.js';
import {
  computeClientPreviewPricing,
  fetchCheckoutConfig,
} from '../services/checkoutApi.js';
import {
  removeSharedPackSlot,
  triggerSharedPackSelection,
} from '../utils/productFlightAnimation.js';

gsap.registerPlugin(ScrollTrigger);

const SLOTS = [
  { key: 'slot-1', number: '01', label: 'SLOT 01' },
  { key: 'slot-2', number: '02', label: 'SLOT 02' },
  { key: 'slot-3', number: '03', label: 'SLOT 03' },
];

const selectBuildSlice = (s) => ({
  preloaderDone: s.preloaderPhase === 'done' || s.introCompleted,
  buildPackSlots: s.buildPackSlots,
  buildPackFlights: s.buildPackFlights,
  packFeedback: s.packFeedback,
  lastPackLanded: s.lastPackLanded,
  spotlightFlavorId: s.spotlightFlavorId,
  shopBagUrls: s.shopBagUrls,
  buildPackQuantity: s.buildPackQuantity,
  checkoutConfig: s.checkoutConfig,
});

function PackBagFallback({ flavor, compact = false }) {
  return (
    <div
      className={`bp-bag-fallback ${compact ? 'is-compact' : ''}`}
      style={{
        '--fb-color': flavor.color,
        '--fb-deep': flavor.deep,
        '--fb-glow': flavor.glow,
      }}
    >
      <span className="bp-bag-fallback__seal" aria-hidden="true" />
      <span className="bp-bag-fallback__sun">Lay&apos;s</span>
      {!compact && <span className="bp-bag-fallback__label">{flavor.name}</span>}
    </div>
  );
}

export function BuildPackSection({ reducedMotion }) {
  const sectionRef = useRef(null);
  const stageRef = useRef(null);
  const arenaRef = useRef(null);
  const progressRef = useRef(null);
  const readyBannerRef = useRef(null);
  const pickerRef = useRef(null);

  const activeExitsRef = useRef(new Map());
  const completionTlRef = useRef(null);

  const {
    preloaderDone,
    buildPackSlots,
    buildPackFlights,
    packFeedback,
    lastPackLanded,
    spotlightFlavorId,
    shopBagUrls,
    buildPackQuantity,
    checkoutConfig,
  } = useSceneState(selectBuildSlice);

  const normalizedSlots = useMemo(
    () =>
      SLOTS.map((_, idx) => {
        const val = Array.isArray(buildPackSlots) ? buildPackSlots[idx] : null;
        return typeof val === 'string' ? val : null;
      }),
    [buildPackSlots]
  );

  const activeFlights = useMemo(
    () =>
      buildPackFlights && typeof buildPackFlights === 'object' ? buildPackFlights : {},
    [buildPackFlights]
  );

  const flavorById = useMemo(() => {
    const map = new Map();
    FLAVORS.forEach((flavor, idx) => {
      map.set(flavor.id, { flavor, flavorIdx: idx });
    });
    return map;
  }, []);

  const orderedFlavors = useMemo(() => getOrderedFlavors(), []);

  const reservedByFlavor = useMemo(() => {
    const map = new Map();
    normalizedSlots.forEach((id, idx) => {
      if (id) map.set(id, { slotIdx: idx, isCommitted: true });
    });
    Object.entries(activeFlights).forEach(([slotIdxStr, id]) => {
      if (id && !map.has(id)) {
        map.set(id, { slotIdx: Number(slotIdxStr), isCommitted: false });
      }
    });
    return map;
  }, [normalizedSlots, activeFlights]);

  const filledCount = useMemo(
    () => normalizedSlots.filter(Boolean).length,
    [normalizedSlots]
  );
  const isComplete = filledCount === SLOTS.length;
  const reservedFull = reservedByFlavor.size >= SLOTS.length;
  const remainingCount = SLOTS.length - filledCount;

  const prevFilledCountRef = useRef(filledCount);
  const lastHandledLandSeqRef = useRef(0);
  const [removingSlots, setRemovingSlots] = useState({});

  // Sync authoritative server catalog pricing config cleanly once on mount
  useEffect(() => {
    if (checkoutConfig) return undefined;
    let active = true;
    fetchCheckoutConfig()
      .then((cfg) => {
        if (active && cfg) {
          updateDiscreteState({ checkoutConfig: cfg });
        }
      })
      .catch(() => {
        // Fallback to DEFAULT_PRICING_CONFIG cleanly if API server isn't started yet
      });
    return () => {
      active = false;
    };
  }, [checkoutConfig]);

  const safePackQty = Math.min(
    MAX_BUNDLE_QTY,
    Math.max(MIN_BUNDLE_QTY, Math.round(Number(buildPackQuantity) || 1))
  );

  const previewPricing = useMemo(
    () => computeClientPreviewPricing(normalizedSlots, safePackQty, checkoutConfig),
    [normalizedSlots, safePackQty, checkoutConfig]
  );

  const bundleSavePaise = Math.max(
    0,
    previewPricing.unitBagPaise * 3 - previewPricing.pack3PricePaise
  );
  const bundleSaveFormatted = formatInrFromPaise(bundleSavePaise);

  useEffect(() => {
    const exitsMap = activeExitsRef.current;
    return () => {
      if (completionTlRef.current) {
        completionTlRef.current.kill();
        completionTlRef.current = null;
      }
      exitsMap.forEach((tween) => tween?.kill());
      exitsMap.clear();
    };
  }, []);

  // Gentle feedback pulse on tray progress card when pack is full
  useEffect(() => {
    if (
      packFeedback?.type === 'full' &&
      !reducedMotion &&
      progressRef.current
    ) {
      const pRect = progressRef.current.getBoundingClientRect();
      if (pRect.bottom > 0 && pRect.top < window.innerHeight) {
        gsap.killTweensOf(progressRef.current, 'x');
        gsap.fromTo(
          progressRef.current,
          { x: -4 },
          { x: 0, duration: 0.32, ease: 'elastic.out(1.1, 0.38)', clearProps: 'x' }
        );
      }
    }
  }, [packFeedback, reducedMotion]);

  useEffect(() => {
    const el = sectionRef.current;
    const stage = stageRef.current;
    if (!el || !stage || !preloaderDone) return undefined;

    const ctx = gsap.context(() => {
      // 1. Active navigation highlight (switches smoothly when Build Your 3 Pack becomes dominant)
      ScrollTrigger.create({
        trigger: el,
        start: 'top 45%',
        end: 'bottom 45%',
        refreshPriority: -2,
        invalidateOnRefresh: true,
        onEnter: () => {
          sceneState.creamMix = 1;
          sceneState.stormWeight = 0;
          sceneState.insideWeight = 0;
          sceneState.heroWeight = 0;
          updateDiscreteState({ activeSection: 'build' });
        },
        onEnterBack: () => {
          sceneState.creamMix = 1;
          sceneState.stormWeight = 0;
          sceneState.insideWeight = 0;
          sceneState.heroWeight = 0;
          updateDiscreteState({ activeSection: 'build' });
        },
        onLeaveBack: () => {
          updateDiscreteState({ activeSection: 'shop' });
        },
      });

      // 2. Header contrast polarity trigger aligned cleanly with top header bar crossing
      ScrollTrigger.create({
        trigger: el,
        start: 'top 56px',
        end: 'bottom 56px',
        refreshPriority: -2,
        invalidateOnRefresh: true,
        onEnter: () => {
          updateDiscreteState({ headerLight: false });
        },
        onEnterBack: () => {
          updateDiscreteState({ headerLight: false });
        },
        onLeave: () => {
          updateDiscreteState({ headerLight: true });
        },
        onLeaveBack: () => {
          updateDiscreteState({ headerLight: true });
        },
      });

      const titleLines = el.querySelectorAll('.bp-title-line__inner');
      const fadeUps = el.querySelectorAll('.bp-anim-up');
      const arena = arenaRef.current;
      const slots = el.querySelectorAll('.pack-slot');
      const progressFill = el.querySelector('.bp-progress__bar-track');

      if (reducedMotion) {
        gsap.set(titleLines, { yPercent: 0, opacity: 1 });
        gsap.set(fadeUps, { y: 0, opacity: 1 });
        if (arena) gsap.set(arena, { opacity: 1, scale: 1 });
        gsap.set(slots, { opacity: 1, y: 0, scale: 1 });
        if (progressFill) gsap.set(progressFill, { scaleX: 1 });
        return;
      }

      const tl = gsap.timeline({
        scrollTrigger: {
          trigger: el,
          start: 'top 78%',
          end: 'top 28%',
          toggleActions: 'play none none reverse',
          invalidateOnRefresh: true,
        },
      });

      tl.fromTo(
        titleLines,
        { yPercent: 112, opacity: 0 },
        {
          yPercent: 0,
          opacity: 1,
          duration: 0.64,
          stagger: 0.08,
          ease: 'power3.out',
        },
        0.04
      ).fromTo(
        fadeUps,
        { y: 18, opacity: 0 },
        {
          y: 0,
          opacity: 1,
          duration: 0.52,
          stagger: 0.07,
          ease: 'power3.out',
        },
        0.14
      );

      if (progressFill) {
        tl.fromTo(
          progressFill,
          { scaleX: 0 },
          { scaleX: 1, duration: 0.55, ease: 'power2.out' },
          0.32
        );
      }

      if (arena) {
        tl.fromTo(
          arena,
          { opacity: 0, scale: 0.92 },
          { opacity: 1, scale: 1, duration: 0.68, ease: 'power3.out' },
          0.18
        );
      }

      tl.fromTo(
        slots,
        { opacity: 0, y: 34, scale: 0.93 },
        {
          opacity: 1,
          y: 0,
          scale: 1,
          duration: 0.58,
          stagger: 0.11,
          ease: 'back.out(1.25)',
        },
        0.3
      );
    }, el);

    ScrollTrigger.refresh();
    return () => ctx.revert();
  }, [preloaderDone, reducedMotion]);

  const handleArenaPointerMove = useCallback(
    (e) => {
      if (reducedMotion || e.pointerType === 'touch') return;
      const arena = arenaRef.current;
      if (!arena) return;
      const rect = arena.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const lx = ((e.clientX - rect.left) / rect.width) * 100;
      const ly = ((e.clientY - rect.top) / rect.height) * 100;
      arena.style.setProperty('--arena-lx', `${lx.toFixed(1)}%`);
      arena.style.setProperty('--arena-ly', `${ly.toFixed(1)}%`);
    },
    [reducedMotion]
  );

  const handleArenaPointerLeave = useCallback(() => {
    const arena = arenaRef.current;
    if (!arena) return;
    arena.style.setProperty('--arena-lx', '50%');
    arena.style.setProperty('--arena-ly', '36%');
  }, []);

  const handleFlavorSelect = useCallback(
    (flavorId, triggerMode = 'plus') => {
      const srcCard = sectionRef.current?.querySelector(
        `.bp-picker-card[data-flavor-id="${flavorId}"]`
      );
      const sourceEl =
        srcCard?.querySelector('.bp-picker-card__img, .bp-bag-fallback') ||
        srcCard?.querySelector('.bp-picker-card__art');

      triggerSharedPackSelection({
        flavorId,
        sourceEl,
        sourceCardEl: srcCard,
        sourceSection: 'build',
        triggerMode,
        reducedMotion,
      });
    },
    [reducedMotion]
  );

  const handleRemoveSlot = useCallback(
    (e, slotIdx) => {
      e.stopPropagation();
      const currentFlavorId = normalizedSlots[slotIdx];
      if (!currentFlavorId) return;

      if (completionTlRef.current) {
        completionTlRef.current.kill();
        completionTlRef.current = null;
      }

      if (sectionRef.current) {
        const wraps = sectionRef.current.querySelectorAll('.pack-slot__bag-wrap');
        gsap.killTweensOf(wraps);
        gsap.set(wraps, { clearProps: 'transform,opacity' });
      }

      if (currentFlavorId) {
        setRemovingSlots((prev) => ({
          ...prev,
          [slotIdx]: { flavorId: currentFlavorId, key: Date.now() },
        }));
      }

      removeSharedPackSlot(slotIdx);
    },
    [normalizedSlots, reducedMotion]
  );

  // Smooth shrink / lift / fade transition for removed slot bag
  useEffect(() => {
    const entries = Object.entries(removingSlots);
    if (!entries.length || !sectionRef.current) return;

    entries.forEach(([slotIdxStr, info]) => {
      const slotIdx = Number(slotIdxStr);
      if (activeExitsRef.current.has(slotIdx)) return;

      const exitEl = sectionRef.current?.querySelector(
        `.pack-slot[data-slot-index="${slotIdx}"] .pack-slot__exiting-bag`
      );
      if (!exitEl) {
        setRemovingSlots((prev) => {
          const copy = { ...prev };
          delete copy[slotIdx];
          return copy;
        });
        return;
      }

      const tween = gsap.to(exitEl, {
        y: reducedMotion ? -16 : -26,
        scale: reducedMotion ? 0.84 : 0.7,
        rotation: reducedMotion ? 0 : slotIdx === 0 ? -8 : 8,
        opacity: 0,
        duration: reducedMotion ? 0.2 : 0.25,
        ease: 'power2.in',
        onComplete: () => {
          activeExitsRef.current.delete(slotIdx);
          setRemovingSlots((prev) => {
            if (!prev[slotIdx] || prev[slotIdx].key !== info.key) return prev;
            const copy = { ...prev };
            delete copy[slotIdx];
            return copy;
          });
        },
      });
      activeExitsRef.current.set(slotIdx, tween);
    });
  }, [removingSlots]);

  const handleEmptySlotClick = useCallback(() => {
    if (reducedMotion || !pickerRef.current) return;
    const unselectedTiles = pickerRef.current.querySelectorAll(
      '.bp-picker-card:not(.is-selected)'
    );
    if (unselectedTiles.length) {
      gsap.killTweensOf(unselectedTiles);
      gsap.fromTo(
        unselectedTiles,
        { scale: 1 },
        {
          scale: 1.03,
          duration: 0.16,
          stagger: 0.025,
          yoyo: true,
          repeat: 1,
          ease: 'power2.out',
          clearProps: 'scale',
        }
      );
    }
  }, [reducedMotion]);

  // Subtle landing settle & controlled slot glow ONLY on newly landed slot inside BuildPackSection
  useEffect(() => {
    if (
      !lastPackLanded ||
      !lastPackLanded.arrivedInSlot ||
      lastPackLanded.seq === lastHandledLandSeqRef.current ||
      !sectionRef.current
    ) {
      return;
    }

    lastHandledLandSeqRef.current = lastPackLanded.seq;

    const slotIdx = lastPackLanded.slotIdx;
    const slotEl = sectionRef.current.querySelector(
      `.pack-slot[data-slot-index="${slotIdx}"]`
    );
    const bagWrap = slotEl?.querySelector('.pack-slot__bag-wrap');
    const slotCard = slotEl?.querySelector('.pack-slot__card');
    const landGlow = slotEl?.querySelector('.pack-slot__land-glow');
    if (!bagWrap) return;

    gsap.killTweensOf(bagWrap);
    if (reducedMotion) {
      gsap.fromTo(
        bagWrap,
        { scale: 0.96, opacity: 0.7 },
        { scale: 1, opacity: 1, duration: 0.2, ease: 'power2.out', clearProps: 'transform,opacity' }
      );
    } else {
      gsap.fromTo(
        bagWrap,
        { scale: 1.07, y: -9, rotation: slotIdx === 0 ? -2.5 : slotIdx === 2 ? 2.5 : -1.5 },
        {
          scale: 0.96,
          y: 3,
          rotation: 0,
          duration: 0.11,
          ease: 'power2.out',
          onComplete: () => {
            gsap.to(bagWrap, {
              scale: 1,
              y: 0,
              rotation: 0,
              duration: 0.3,
              ease: 'elastic.out(1.05, 0.52)',
              clearProps: 'transform',
            });
          },
        }
      );
    }

    if (slotCard && !reducedMotion) {
      gsap.killTweensOf(slotCard);
      gsap.fromTo(
        slotCard,
        { y: 2 },
        { y: 0, duration: 0.3, ease: 'elastic.out(1, 0.6)', clearProps: 'transform' }
      );
    }

    if (landGlow) {
      gsap.killTweensOf(landGlow);
      gsap.fromTo(
        landGlow,
        { opacity: reducedMotion ? 0.5 : 0.85, scale: 0.96 },
        {
          opacity: 0,
          scale: reducedMotion ? 1.02 : 1.06,
          duration: reducedMotion ? 0.3 : 0.55,
          ease: 'power2.out',
          clearProps: 'transform,opacity',
        }
      );
    }
  }, [lastPackLanded, reducedMotion]);

  // Coordinated completion animation ONLY when crossing < 3 to 3 unique flavors while visible
  useEffect(() => {
    const prevCount = prevFilledCountRef.current;
    prevFilledCountRef.current = filledCount;

    if (prevCount < 3 && filledCount === 3 && !reducedMotion && sectionRef.current) {
      const rect = sectionRef.current.getBoundingClientRect();
      const isTrayVisible = rect.bottom > 80 && rect.top < window.innerHeight - 60;
      if (!isTrayVisible) return;

      if (completionTlRef.current) {
        completionTlRef.current.kill();
      }

      const bagWraps = sectionRef.current.querySelectorAll('.pack-slot.is-filled .pack-slot__bag-wrap');
      const slotCards = sectionRef.current.querySelectorAll('.pack-slot.is-filled .pack-slot__card');
      const banner = readyBannerRef.current;

      const tl = gsap.timeline({
        delay: 0.14,
        defaults: { overwrite: 'auto' },
      });

      if (banner) {
        tl.fromTo(
          banner,
          { opacity: 0, y: 12, scale: 0.92 },
          {
            opacity: 1,
            y: 0,
            scale: 1,
            duration: 0.42,
            ease: 'back.out(1.6)',
            clearProps: 'transform,opacity',
          },
          0.02
        );
      }

      if (bagWraps.length) {
        tl.to(
          bagWraps,
          {
            y: -12,
            scale: 1.07,
            duration: 0.26,
            stagger: 0.06,
            ease: 'power2.out',
          },
          0.06
        ).to(
          bagWraps,
          {
            y: 0,
            scale: 1,
            duration: 0.52,
            stagger: 0.05,
            ease: 'elastic.out(1, 0.68)',
            clearProps: 'transform',
          },
          '>-0.04'
        );
      }

      if (slotCards.length) {
        tl.fromTo(
          slotCards,
          { y: 0 },
          {
            y: -6,
            duration: 0.22,
            stagger: 0.05,
            yoyo: true,
            repeat: 1,
            ease: 'power2.inOut',
            clearProps: 'transform',
          },
          0.06
        );
      }

      completionTlRef.current = tl;
    }
  }, [filledCount, reducedMotion]);

  const progressHeadline = packFeedback
    ? packFeedback.message
    : isComplete
      ? 'YOUR 3-PACK IS READY!'
      : filledCount === 0
        ? 'PICK 3 FLAVORS'
        : `PICK ${remainingCount} MORE`;

  const footerPrimaryLabel =
    filledCount === 0
      ? 'PICK A FLAVOR TO CHECKOUT'
      : isComplete
        ? 'CHECKOUT 3-PACK'
        : `CHECKOUT ${filledCount}/3 SELECTED`;

  const handleAdjustQuantity = useCallback(
    (delta) => {
      const nextQty = Math.min(
        MAX_BUNDLE_QTY,
        Math.max(MIN_BUNDLE_QTY, safePackQty + delta)
      );
      updateDiscreteState({ buildPackQuantity: nextQty });
    },
    [safePackQty]
  );

  const handleSwapSlot = useCallback(
    (e, slotIdx) => {
      handleRemoveSlot(e, slotIdx);
      updateDiscreteState({
        packFeedback: {
          type: 'swap',
          flavorId: null,
          slotIdx,
          message: `PICK REPLACEMENT FOR SLOT 0${slotIdx + 1}`,
          ts: Date.now(),
        },
      });
      handleEmptySlotClick();
      const firstUnselected = pickerRef.current?.querySelector(
        '.bp-picker-card:not(.is-selected) .bp-picker-card__product-btn'
      );
      firstUnselected?.focus?.({ preventScroll: true });
    },
    [handleRemoveSlot, handleEmptySlotClick]
  );

  const handleClearAllSlots = useCallback(() => {
    if (completionTlRef.current) {
      completionTlRef.current.kill();
      completionTlRef.current = null;
    }
    updateDiscreteState({
      buildPackSlots: [null, null, null],
      buildPackQuantity: 1,
      packFeedback: null,
      spotlightFlavorId: null,
    });
  }, []);

  const handleProceedToCheckout = useCallback(() => {
    if (filledCount === 0) {
      updateDiscreteState({
        packFeedback: {
          type: 'full',
          flavorId: null,
          slotIdx: -1,
          message: 'ADD AT LEAST ONE FLAVOR BEFORE CHECKOUT',
          ts: Date.now(),
        },
      });
      return;
    }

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
  }, [filledCount]);

  return (
    <section
      ref={sectionRef}
      id="section-build-pack"
      className={`build-pack-section ${isComplete ? 'is-pack-complete' : ''}`}
      aria-label="Build Your 3 Pack"
    >
      <div ref={stageRef} className="build-pack-stage">
        <div className="build-pack-grid">
          {/* Left Column: Heading, Live Progress & 9-Flavor Selector */}
          <div className="build-pack-info">
            <div className="tech-label bp-eyebrow bp-anim-up">
              BUILD-A-BOX — CONCEPT STORE
            </div>

            <h2
              className="display-heading bp-heading"
              aria-label={`Build Your 3 Pack and Save ${bundleSaveFormatted}`}
            >
              <span className="bp-title-line">
                <span className="bp-title-line__inner">BUILD YOUR</span>
              </span>
              <span className="bp-title-line">
                <span className="bp-title-line__inner bp-heading__badge-row">
                  <span className="bp-heading__three">3</span>
                  <span>PACK &amp;</span>
                </span>
              </span>
              <span className="bp-title-line">
                <span className="bp-title-line__inner bp-heading__stroke">
                  SAVE {bundleSaveFormatted}
                </span>
              </span>
            </h2>

            <p className="bp-subtitle bp-anim-up">
              Tap a packet for a closer lift or hit + to fly any bag into your pack.
            </p>

            {/* Live Progress Indicator (0/3 to 3/3) */}
            <div
              ref={progressRef}
              className={`bp-progress bp-anim-up ${isComplete ? 'is-complete' : ''} ${
                packFeedback ? `has-feedback is-${packFeedback.type}` : ''
              }`}
              aria-label={`Pack progress: ${filledCount} of 3 selected`}
            >
              <div className="bp-progress__top">
                <span className="tech-label bp-progress__status" aria-live="polite">
                  {progressHeadline}
                </span>
                <span className="bp-progress__count" data-filled={filledCount}>
                  <strong>{filledCount}/3</strong> {isComplete ? 'COMPLETE' : 'SELECTED'}
                </span>
              </div>

              <div className="bp-progress__bar" aria-hidden="true">
                <div className="bp-progress__bar-track">
                  <div
                    className="bp-progress__bar-fill"
                    style={{ width: `${(filledCount / 3) * 100}%` }}
                  />
                </div>
              </div>

              <div className="bp-progress__steps" aria-hidden="true">
                {SLOTS.map((slot, idx) => {
                  const slotFlavorId = normalizedSlots[idx];
                  const slotEntry = slotFlavorId ? flavorById.get(slotFlavorId) : null;
                  const isFilled = Boolean(slotEntry);
                  return (
                    <div
                      key={slot.key}
                      className={`bp-progress__step ${isFilled ? 'is-filled' : ''}`}
                      style={
                        slotEntry
                          ? { '--step-accent': slotEntry.flavor.color }
                          : undefined
                      }
                    >
                      <span className="bp-progress__dot" />
                      <span className="tech-label bp-progress__step-text">
                        {slotEntry ? slotEntry.flavor.name : slot.label}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Interactive 9-Flavor Selector Grid */}
            <div
              ref={pickerRef}
              className="bp-picker bp-anim-up"
              role="group"
              aria-label="Choose three Lay's flavors"
            >
              <div className="bp-picker__grid">
                {orderedFlavors.map(({ flavor, flavorIdx, displayCode }) => {
                  const reservation = reservedByFlavor.get(flavor.id);
                  const isSelected = Boolean(reservation?.isCommitted);
                  const isInFlight = Boolean(reservation && !reservation.isCommitted);
                  const isClaimed = isSelected || isInFlight;
                  const activeSlotNum = reservation ? reservation.slotIdx + 1 : null;
                  const bagUrl = shopBagUrls?.[flavorIdx] || null;
                  const isDupHighlighted =
                    packFeedback?.type === 'duplicate' && packFeedback.flavorId === flavor.id;

                  return (
                    <div
                      key={flavor.id}
                      data-flavor-id={flavor.id}
                      className={`bp-picker-card ${isSelected ? 'is-selected' : ''} ${
                        isInFlight ? 'is-flying' : ''
                      } ${!isClaimed && reservedFull ? 'is-pack-full' : ''} ${
                        isDupHighlighted ? 'is-duplicate-flash' : ''
                      } ${spotlightFlavorId === flavor.id ? 'is-product-spotlight' : ''}`}
                      style={{
                        '--tile-color': flavor.color,
                        '--tile-deep': flavor.deep,
                        '--tile-glow': flavor.glow,
                      }}
                    >
                      {/* Direct Packet / Product Surface Click */}
                      <button
                        type="button"
                        className="bp-picker-card__product-btn"
                        onClick={() => handleFlavorSelect(flavor.id, 'product')}
                        aria-pressed={isClaimed}
                        aria-label={
                          isClaimed
                            ? `${flavor.name}, already selected in Slot 0${activeSlotNum}`
                            : `Select ${flavor.name} product bag`
                        }
                      >
                        <span className="bp-picker-card__head">
                          <span className="bp-picker-card__code">{displayCode}</span>
                          {activeSlotNum && (
                            <span className="bp-picker-card__slot-badge">
                              S{activeSlotNum}
                            </span>
                          )}
                        </span>

                        <span className="bp-picker-card__art">
                          <span className="bp-picker-card__art-glow" aria-hidden="true" />
                          {bagUrl ? (
                            <img
                              src={bagUrl}
                              alt=""
                              className="bp-picker-card__img"
                              draggable="false"
                            />
                          ) : (
                            <PackBagFallback flavor={flavor} compact />
                          )}
                        </span>

                        <span className="bp-picker-card__name">{flavor.name}</span>
                      </button>

                      {/* Dedicated Bottom Circular Plus (+) Fly-to-Slot Button */}
                      <button
                        type="button"
                        className="bp-picker-card__plus-btn"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleFlavorSelect(flavor.id, 'plus');
                        }}
                        aria-pressed={isClaimed}
                        aria-label={
                          isClaimed
                            ? `${flavor.name} already in Slot 0${activeSlotNum}`
                            : `Add ${flavor.name} to 3 pack`
                        }
                      >
                        {isClaimed ? (
                          <svg
                            width="11"
                            height="11"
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
                            width="11"
                            height="11"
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
                  );
                })}
              </div>
            </div>
          </div>

          {/* Right Column: Forest-Green Concentric Tray & 3 Interactive Slots */}
          <div className="build-pack-tray-col">
            <div
              ref={arenaRef}
              className={`build-pack-arena ${isComplete ? 'is-pack-complete' : ''}`}
              onPointerMove={handleArenaPointerMove}
              onPointerLeave={handleArenaPointerLeave}
            >
              <div className="bp-arena__rings" aria-hidden="true">
                <span className="bp-arena__ring bp-arena__ring--outer" />
                <span className="bp-arena__ring bp-arena__ring--mid" />
                <span className="bp-arena__ring bp-arena__ring--inner" />
              </div>
              <div className="bp-arena__spotlight" aria-hidden="true" />
              <div className="bp-arena__complete-glow" aria-hidden="true" />

              {isComplete && (
                <div
                  ref={readyBannerRef}
                  className="bp-ready-banner"
                  role="status"
                  aria-live="polite"
                >
                  <span className="bp-ready-banner__dot" aria-hidden="true" />
                  <span>YOUR 3-PACK IS READY!</span>
                </div>
              )}

              <div className="pack-slots" role="list" aria-label="Three pack product slots">
                {SLOTS.map((slot, idx) => {
                  const slotFlavorId = normalizedSlots[idx];
                  const slotEntry = slotFlavorId ? flavorById.get(slotFlavorId) : null;
                  const occupiedFlavor = slotEntry ? slotEntry.flavor : null;
                  const bagUrl = slotEntry ? shopBagUrls?.[slotEntry.flavorIdx] || null : null;
                  const isFilled = Boolean(occupiedFlavor);
                  const isIncoming = Boolean(activeFlights[idx]);

                  const exitingInfo = removingSlots[idx] || null;
                  const exitingEntry = exitingInfo
                    ? flavorById.get(exitingInfo.flavorId)
                    : null;
                  const exitingBagUrl = exitingEntry
                    ? shopBagUrls?.[exitingEntry.flavorIdx] || null
                    : null;

                  return (
                    <div
                      key={slot.key}
                      role="listitem"
                      data-slot-index={idx}
                      className={`pack-slot pack-slot--pos-${idx + 1} ${
                        isFilled ? 'is-filled' : 'is-empty'
                      } ${isIncoming ? 'is-incoming' : ''}`}
                      style={
                        occupiedFlavor
                          ? {
                              '--slot-accent': occupiedFlavor.color,
                              '--slot-deep': occupiedFlavor.deep,
                            }
                          : undefined
                      }
                      onClick={!isFilled && !isIncoming ? handleEmptySlotClick : undefined}
                    >
                      <div className="pack-slot__shadow" aria-hidden="true" />
                      <div className="pack-slot__card">
                        <span className="pack-slot__glow-border" aria-hidden="true" />
                        <span className="pack-slot__land-glow" aria-hidden="true" />

                        <div className="pack-slot__head">
                          <span className="pack-slot__slot-id">{slot.label}</span>
                          {isFilled ? (
                            <button
                              type="button"
                              className="pack-slot__remove"
                              onClick={(e) => handleRemoveSlot(e, idx)}
                              aria-label={`Remove ${occupiedFlavor.name} from ${slot.label}`}
                              title={`Remove ${occupiedFlavor.name}`}
                            >
                              <svg
                                width="12"
                                height="12"
                                viewBox="0 0 24 24"
                                fill="none"
                                stroke="currentColor"
                                strokeWidth="2.6"
                                strokeLinecap="round"
                              >
                                <line x1="18" y1="6" x2="6" y2="18" />
                                <line x1="6" y1="6" x2="18" y2="18" />
                              </svg>
                            </button>
                          ) : (
                            <span className="pack-slot__state-tag">
                              {isIncoming ? 'INCOMING' : 'EMPTY'}
                            </span>
                          )}
                        </div>

                        <div className="pack-slot__well">
                          {isFilled ? (
                            <div className="pack-slot__bag-wrap">
                              <span className="pack-slot__bag-halo" aria-hidden="true" />
                              {bagUrl ? (
                                <img
                                  src={bagUrl}
                                  alt={`${occupiedFlavor.name} Lay's bag`}
                                  className="pack-slot__bag-img"
                                  draggable="false"
                                />
                              ) : (
                                <PackBagFallback flavor={occupiedFlavor} />
                              )}
                            </div>
                          ) : (
                            <>
                              <span className="pack-slot__silhouette" aria-hidden="true" />
                              <span className="pack-slot__plus-ring" aria-hidden="true">
                                <svg
                                  width="16"
                                  height="16"
                                  viewBox="0 0 24 24"
                                  fill="none"
                                  stroke="currentColor"
                                  strokeWidth="2.3"
                                  strokeLinecap="round"
                                >
                                  <line x1="12" y1="5" x2="12" y2="19" />
                                  <line x1="5" y1="12" x2="19" y2="12" />
                                </svg>
                              </span>

                              {exitingEntry && (
                                <div
                                  key={exitingInfo.key}
                                  className="pack-slot__exiting-bag"
                                  aria-hidden="true"
                                >
                                  {exitingBagUrl ? (
                                    <img
                                      src={exitingBagUrl}
                                      alt=""
                                      className="pack-slot__bag-img"
                                      draggable="false"
                                    />
                                  ) : (
                                    <PackBagFallback flavor={exitingEntry.flavor} />
                                  )}
                                </div>
                              )}
                            </>
                          )}
                        </div>

                        <div className="pack-slot__foot">
                          <span className="pack-slot__num">{slot.number}</span>
                          {isFilled ? (
                            <span className="pack-slot__flavor-name" title={occupiedFlavor.name}>
                              {occupiedFlavor.name}
                            </span>
                          ) : (
                            <span className="pack-slot__cta-label">
                              {isIncoming ? 'Landing...' : 'Add a Bag'}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="bp-tray-footer bp-anim-up">
              {/* Selected Items & Price Summary Panel */}
              <div className="bp-selected-panel" aria-label="Selected items summary">
                <div className="bp-selected-panel__head">
                  <div className="bp-selected-panel__heading-group">
                    <span className="tech-label bp-selected-panel__title">
                      SELECTED ITEMS · {filledCount}/3
                    </span>
                    {isComplete && (
                      <span className="tech-label bp-selected-panel__bundle-pill">
                        3-PACK SAVES {bundleSaveFormatted}
                      </span>
                    )}
                  </div>

                  {filledCount > 0 && (
                    <div className="bp-selected-panel__controls">
                      <button
                        type="button"
                        className="bp-selected-clear-btn"
                        onClick={handleClearAllSlots}
                        aria-label="Clear all selected flavors"
                      >
                        Clear
                      </button>
                      <div className="bp-qty-stepper" aria-label="Bundle quantity">
                        <button
                          type="button"
                          className="bp-qty-stepper__btn"
                          onClick={() => handleAdjustQuantity(-1)}
                          disabled={safePackQty <= MIN_BUNDLE_QTY}
                          aria-label="Decrease pack quantity"
                        >
                          −
                        </button>
                        <span className="bp-qty-stepper__val" data-bp-qty={safePackQty}>
                          QTY {safePackQty}
                        </span>
                        <button
                          type="button"
                          className="bp-qty-stepper__btn"
                          onClick={() => handleAdjustQuantity(1)}
                          disabled={safePackQty >= MAX_BUNDLE_QTY}
                          aria-label="Increase pack quantity"
                        >
                          +
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                {filledCount > 0 ? (
                  <>
                    <ul className="bp-selected-list">
                      {SLOTS.map((slot, idx) => {
                        const slotFlavorId = normalizedSlots[idx];
                        const entry = slotFlavorId ? flavorById.get(slotFlavorId) : null;
                        if (!entry) return null;
                        const bagUrl = shopBagUrls?.[entry.flavorIdx] || null;
                        const lineTotalPaise = previewPricing.unitBagPaise * safePackQty;
                        return (
                          <li
                            key={slot.key}
                            className="bp-selected-item"
                            style={{ '--item-accent': entry.flavor.color }}
                          >
                            <span className="bp-selected-item__thumb">
                              {bagUrl ? (
                                <img src={bagUrl} alt={entry.flavor.name} draggable="false" />
                              ) : (
                                <span>{slot.number}</span>
                              )}
                            </span>
                            <span className="bp-selected-item__meta">
                              <span className="bp-selected-item__name">{entry.flavor.name}</span>
                              <span className="tech-label bp-selected-item__sub">
                                {slot.label} · Unit {formatInrFromPaise(previewPricing.unitBagPaise)}{' '}
                                · Qty {safePackQty}
                              </span>
                            </span>
                            <span className="bp-selected-item__price">
                              {formatInrFromPaise(lineTotalPaise)}
                            </span>
                            <div className="bp-selected-item__actions">
                              <button
                                type="button"
                                className="bp-selected-item__swap"
                                onClick={(e) => handleSwapSlot(e, idx)}
                                aria-label={`Change flavor in ${slot.label}`}
                                title={`Change flavor in ${slot.label}`}
                              >
                                <svg
                                  width="11"
                                  height="11"
                                  viewBox="0 0 24 24"
                                  fill="none"
                                  stroke="currentColor"
                                  strokeWidth="2.4"
                                  strokeLinecap="round"
                                  strokeLinejoin="round"
                                  aria-hidden="true"
                                >
                                  <polyline points="17 1 21 5 17 9" />
                                  <path d="M3 11V9a4 4 0 0 1 4-4h14" />
                                  <polyline points="7 23 3 19 7 15" />
                                  <path d="M21 13v2a4 4 0 0 1-4 4H3" />
                                </svg>
                              </button>
                              <button
                                type="button"
                                className="bp-selected-item__remove"
                                onClick={(e) => handleRemoveSlot(e, idx)}
                                aria-label={`Remove ${entry.flavor.name} from summary`}
                                title={`Remove ${entry.flavor.name}`}
                              >
                                ×
                              </button>
                            </div>
                          </li>
                        );
                      })}
                    </ul>

                    <div className="bp-selected-breakdown">
                      <div className="bp-selected-row">
                        <span>
                          Subtotal ({filledCount * safePackQty} bag
                          {filledCount * safePackQty === 1 ? '' : 's'})
                        </span>
                        <span>{formatInrFromPaise(previewPricing.subtotalPaise)}</span>
                      </div>
                      {previewPricing.discountPaise > 0 ? (
                        <div className="bp-selected-row is-discount">
                          <span>3-Pack Bundle Discount</span>
                          <span>−{formatInrFromPaise(previewPricing.discountPaise)}</span>
                        </div>
                      ) : (
                        <div className="bp-selected-row is-hint">
                          <span>
                            Add {remainingCount} more bag{remainingCount === 1 ? '' : 's'} to unlock
                            discount
                          </span>
                          <span>Save {bundleSaveFormatted}</span>
                        </div>
                      )}
                      <div className="bp-selected-row is-total">
                        <span>Grand Total</span>
                        <strong>{formatInrFromPaise(previewPricing.merchandiseTotalPaise)}</strong>
                      </div>
                    </div>
                  </>
                ) : (
                  <p className="bp-selected-empty">
                    Your 3-Pack cart is empty. Pick up to 3 unique Lay&apos;s flavors on the left or
                    tap <strong>+</strong> in Shop above.
                  </p>
                )}
              </div>

              <button
                type="button"
                className={`bp-cta-preview bp-cta-btn ${isComplete ? 'is-ready' : ''} ${
                  filledCount > 0 ? 'is-active' : 'is-empty'
                }`}
                onClick={handleProceedToCheckout}
                aria-label={
                  filledCount > 0
                    ? `${footerPrimaryLabel} (${formatInrFromPaise(previewPricing.merchandiseTotalPaise)})`
                    : 'Pick a flavor before checkout'
                }
              >
                <span className="bp-cta-preview__label">{footerPrimaryLabel}</span>
                {filledCount > 0 && (
                  <>
                    <span className="bp-cta-preview__sep" aria-hidden="true">
                      ·
                    </span>
                    <span className="bp-cta-preview__price">
                      {formatInrFromPaise(previewPricing.merchandiseTotalPaise)}
                    </span>
                  </>
                )}
              </button>

              <div className="tech-label bp-disclaimer">
                {checkoutConfig?.shipping?.configured || checkoutConfig?.tax?.configured
                  ? 'FINAL TOTALS & TAXES VERIFIED BY SERVER AT CHECKOUT'
                  : 'PRICES IN INR · SHIPPING & TAXES VERIFIED BY SERVER AT REVIEW'}
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
