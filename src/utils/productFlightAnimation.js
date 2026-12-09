import gsap from 'gsap';
import { MotionPathPlugin } from 'gsap/MotionPathPlugin';
import { FLAVORS } from '../data/flavors.js';
import { addPack3BundleToCart, addSingleBagToCart } from '../services/cartActions.js';
import { sceneState, updateDiscreteState } from '../three/sceneState.js';

gsap.registerPlugin(MotionPathPlugin);

const BAG_ASPECT = 390 / 540;
const SLOT_COUNT = 3;
const SLOT_ROTATIONS_DESKTOP = [-4.5, 0, 4.5];

const activeFlightsByFlavor = new Map(); // flightKey -> { slotIdx, tl, cloneEl, removeResizeListener }
const lastShopClickTs = new Map();
let shopFlightSeq = 0;
let sharedFlyLayerEl = null;
let feedbackTimeoutId = null;

function clamp(val, min, max) {
  return Math.max(min, Math.min(max, val));
}

function ensureFlyLayer() {
  if (typeof document === 'undefined') return null;
  if (sharedFlyLayerEl && document.body.contains(sharedFlyLayerEl)) {
    return sharedFlyLayerEl;
  }
  const layer = document.createElement('div');
  layer.className = 'bp-fly-layer';
  layer.setAttribute('aria-hidden', 'true');
  document.body.appendChild(layer);
  sharedFlyLayerEl = layer;
  return layer;
}

function logFlightDiag(label, payload) {
  if (import.meta.env?.DEV && typeof console !== 'undefined') {
    console.info(`[PRODUCT-FLIGHT] ${label}`, payload);
  }
}

function getNormalizedSlots() {
  const raw = sceneState.buildPackSlots;
  return [0, 1, 2].map((i) => (Array.isArray(raw) && typeof raw[i] === 'string' ? raw[i] : null));
}

function getNormalizedFlights() {
  return sceneState.buildPackFlights && typeof sceneState.buildPackFlights === 'object'
    ? sceneState.buildPackFlights
    : {};
}

export function clearPackFeedback() {
  if (feedbackTimeoutId) {
    window.clearTimeout(feedbackTimeoutId);
    feedbackTimeoutId = null;
  }
  if (sceneState.packFeedback !== null) {
    updateDiscreteState({ packFeedback: null });
  }
}

function showPackFeedback(nextFeedback) {
  if (feedbackTimeoutId) {
    window.clearTimeout(feedbackTimeoutId);
    feedbackTimeoutId = null;
  }
  updateDiscreteState({ packFeedback: { ...nextFeedback, ts: Date.now() } });
  feedbackTimeoutId = window.setTimeout(() => {
    feedbackTimeoutId = null;
    updateDiscreteState({ packFeedback: null });
  }, 2400);
}

/**
 * Returns the slot index (0..2) currently owning or reserving `flavorId`, or -1.
 */
export function getReservedSlotForFlavor(flavorId) {
  const slots = getNormalizedSlots();
  const committedIdx = slots.indexOf(flavorId);
  if (committedIdx !== -1) return committedIdx;

  const flights = getNormalizedFlights();
  for (const [idxStr, id] of Object.entries(flights)) {
    if (id === flavorId) return Number(idxStr);
  }
  return -1;
}

export function getReservedCount() {
  const claimed = new Set();
  getNormalizedSlots().forEach((id) => {
    if (id) claimed.add(id);
  });
  Object.values(getNormalizedFlights()).forEach((id) => {
    if (id) claimed.add(id);
  });
  return claimed.size;
}

function findNextOpenSlotIndex() {
  const slots = getNormalizedSlots();
  const flights = getNormalizedFlights();
  for (let i = 0; i < SLOT_COUNT; i++) {
    if (slots[i] === null && !(i in flights)) {
      return i;
    }
  }
  return -1;
}

/**
 * Separates outer (x, y) trajectory coordinates from inner 3D (scale, rotate, opacity)
 * transforms so GSAP MotionPathPlugin never fights xPercent/rotationY transforms.
 */
function createFlyingPacketNode(bagUrl, flavor, width, height) {
  const root = document.createElement('div');
  root.className = 'bp-fly-packet';
  root.style.width = `${width.toFixed(1)}px`;
  root.style.height = `${height.toFixed(1)}px`;
  root.style.marginLeft = `${(-width * 0.5).toFixed(1)}px`;
  root.style.marginTop = `${(-height * 0.5).toFixed(1)}px`;
  root.style.setProperty('--fly-accent', flavor.color);
  root.style.setProperty('--fly-glow', flavor.glow);

  const stage = document.createElement('div');
  stage.className = 'bp-fly-packet__stage';

  const halo = document.createElement('span');
  halo.className = 'bp-fly-packet__halo';
  stage.appendChild(halo);

  if (bagUrl) {
    const img = document.createElement('img');
    img.src = bagUrl;
    img.alt = '';
    img.className = 'bp-fly-packet__img';
    img.draggable = false;
    stage.appendChild(img);
  } else {
    const fallback = document.createElement('div');
    fallback.className = 'bp-bag-fallback';
    fallback.style.width = '100%';
    fallback.style.height = '100%';
    fallback.style.maxHeight = 'none';
    fallback.style.setProperty('--fb-color', flavor.color);
    fallback.style.setProperty('--fb-deep', flavor.deep);
    fallback.style.setProperty('--fb-glow', flavor.glow);

    const seal = document.createElement('span');
    seal.className = 'bp-bag-fallback__seal';
    const sun = document.createElement('span');
    sun.className = 'bp-bag-fallback__sun';
    sun.textContent = "Lay's";
    const label = document.createElement('span');
    label.className = 'bp-bag-fallback__label';
    label.textContent = flavor.name;

    fallback.appendChild(seal);
    fallback.appendChild(sun);
    fallback.appendChild(label);
    stage.appendChild(fallback);
  }

  root.appendChild(stage);
  return { root, stage, halo };
}

/**
 * Resolves viewport destination strictly by `sourceSection`:
 * - 'shop' ALWAYS targets the visible upper-right Header 3-Pack indicator dot
 *   (or pill), preventing downward flights toward offscreen/peeking tray slots below.
 * - 'build' targets the actual destination 3-Pack slot well in Build Your 3 Pack.
 */
function resolveDestinationTarget(slotIdx, sourceSection) {
  const vw = window.innerWidth || 1440;
  const vh = window.innerHeight || 900;

  if (sourceSection !== 'shop') {
    const slotWell = document.querySelector(
      `#section-build-pack [data-slot-index="${slotIdx}"] .pack-slot__well`
    );
    if (slotWell) {
      const rect = slotWell.getBoundingClientRect();
      const isVisible =
        rect.width > 12 &&
        rect.height > 20 &&
        rect.bottom > 48 &&
        rect.top < vh - 20;

      if (isVisible) {
        const isCompact = vw <= 640;
        const maxEndH = Math.min(rect.height, isCompact ? 98 : 150);
        const maxEndW = rect.width * 0.96;
        const endH = Math.max(64, Math.min(maxEndH, maxEndW / BAG_ASPECT));
        const endW = endH * BAG_ASPECT;
        return {
          kind: 'slot-well',
          el: slotWell,
          rect,
          endW,
          endH,
          endScale: 1,
          endOpacity: 1,
          endTiltZ: isCompact ? 0 : SLOT_ROTATIONS_DESKTOP[slotIdx] || 0,
        };
      }
    }
  }

  const headerDot =
    sourceSection === 'shop'
      ? document.querySelector('[data-header-pack-pill]') ||
        document.querySelector('[data-header-pack-slot="0"]')
      : document.querySelector(`[data-header-pack-slot="${slotIdx}"]`) ||
        document.querySelector('[data-header-pack-pill]');

  if (headerDot) {
    const rect = headerDot.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) {
      const baseH = vw <= 640 ? 104 : 140;
      const baseW = baseH * BAG_ASPECT;
      return {
        kind: 'header-dot',
        el: headerDot,
        rect,
        endW: baseW,
        endH: baseH,
        endScale: 0.24,
        endOpacity: 0.22,
        endTiltZ: -6,
      };
    }
  }

  return null;
}

function pulseCardWiggle(cardEl, reducedMotion) {
  if (reducedMotion || !cardEl) return;
  gsap.killTweensOf(cardEl, 'x');
  gsap.fromTo(
    cardEl,
    { x: -5 },
    { x: 0, duration: 0.36, ease: 'elastic.out(1.2, 0.35)', clearProps: 'x' }
  );
}

function releaseReservation(flavorId, slotIdx) {
  const nextFlights = { ...getNormalizedFlights() };
  let modified = false;
  if (nextFlights[slotIdx] === flavorId) {
    delete nextFlights[slotIdx];
    modified = true;
  }
  if (modified || sceneState.spotlightFlavorId === flavorId) {
    updateDiscreteState({
      buildPackFlights: nextFlights,
      spotlightFlavorId:
        sceneState.spotlightFlavorId === flavorId ? null : sceneState.spotlightFlavorId,
    });
  }
}

function commitSlotArrival(flavorId, slotIdx, sourceSection, arrivedInSlot) {
  const latest = getNormalizedSlots();
  if (!latest.includes(flavorId) && latest[slotIdx] === null) {
    latest[slotIdx] = flavorId;
  }

  const nextFlights = { ...getNormalizedFlights() };
  if (nextFlights[slotIdx] === flavorId) {
    delete nextFlights[slotIdx];
  }

  updateDiscreteState({
    buildPackSlots: latest,
    buildPackFlights: nextFlights,
    lastPackLanded: {
      slotIdx,
      flavorId,
      sourceSection,
      arrivedInSlot,
      seq: Date.now(),
    },
    spotlightFlavorId:
      sceneState.spotlightFlavorId === flavorId ? null : sceneState.spotlightFlavorId,
  });
}

function commitShopCartArrival(flavorId) {
  addSingleBagToCart(flavorId, 1, { openCart: true });
  updateDiscreteState({
    lastPackLanded: {
      slotIdx: -1,
      flavorId,
      sourceSection: 'shop',
      arrivedInSlot: false,
      seq: Date.now(),
    },
    spotlightFlavorId:
      sceneState.spotlightFlavorId === flavorId ? null : sceneState.spotlightFlavorId,
  });
}

/**
 * Shared GSAP product flight orchestrator consumed by BOTH ShopSection (unlimited cart)
 * and BuildPackSection (3-slot 3-Pack builder).
 * Guarantees visible upward lift (~100-150px) -> curved upper trajectory -> synchronized landing.
 */
export function triggerSharedPackSelection({
  flavorId,
  sourceEl = null,
  sourceCardEl = null,
  sourceSection = 'shop',
  triggerMode = 'plus',
  reducedMotion = false,
  customPackFlavorIds = null,
}) {
  logFlightDiag('click-received', {
    flavorId,
    sourceSection,
    triggerMode,
    reducedMotion,
    scrollY: typeof window !== 'undefined' ? window.scrollY : 0,
  });

  const flavorIdx = FLAVORS.findIndex((f) => f.id === flavorId);
  if (flavorIdx === -1) {
    logFlightDiag('failed', { reason: 'unknown-flavor-id', flavorId });
    return false;
  }
  const flavor = FLAVORS[flavorIdx];
  const isCartDestination = sourceSection === 'shop' || Array.isArray(customPackFlavorIds);

  let slotIdx = null;
  let flightKey = flavorId;

  if (isCartDestination) {
    const nowTs = Date.now();
    const prevClickTs = lastShopClickTs.get(flavorId) || 0;
    if (nowTs - prevClickTs < 150) {
      return false;
    }
    lastShopClickTs.set(flavorId, nowTs);
    flightKey = `${Array.isArray(customPackFlavorIds) ? 'pack3' : 'shop'}:${flavorId}:${++shopFlightSeq}`;
    clearPackFeedback();
  } else {
    // Build Your 3 Pack keeps its strict 3-unique-flavor bundle builder rules
    if (activeFlightsByFlavor.has(flavorId)) {
      const active = activeFlightsByFlavor.get(flavorId);
      showPackFeedback({
        type: 'duplicate',
        flavorId,
        slotIdx: active.slotIdx,
        message: `FLYING INTO SLOT 0${active.slotIdx + 1}`,
      });
      pulseCardWiggle(sourceCardEl, reducedMotion);
      return false;
    }

    const existingSlotIdx = getReservedSlotForFlavor(flavorId);
    if (existingSlotIdx !== -1) {
      showPackFeedback({
        type: 'duplicate',
        flavorId,
        slotIdx: existingSlotIdx,
        message: `ALREADY IN SLOT 0${existingSlotIdx + 1}`,
      });
      pulseCardWiggle(sourceCardEl, reducedMotion);

      if (!reducedMotion) {
        const slotCard = document.querySelector(
          `#section-build-pack [data-slot-index="${existingSlotIdx}"] .pack-slot__card`
        );
        if (slotCard) {
          const sRect = slotCard.getBoundingClientRect();
          if (sRect.bottom > 0 && sRect.top < window.innerHeight) {
            gsap.killTweensOf(slotCard, 'scale');
            gsap.fromTo(
              slotCard,
              { scale: 1 },
              {
                scale: 1.045,
                duration: 0.16,
                yoyo: true,
                repeat: 1,
                ease: 'power2.out',
                clearProps: 'scale',
              }
            );
          }
        }
      }
      return false;
    }

    slotIdx = findNextOpenSlotIndex();
    if (slotIdx === -1) {
      const hasPendingFlight = Object.keys(getNormalizedFlights()).length > 0;
      showPackFeedback({
        type: 'full',
        flavorId,
        slotIdx: null,
        message: hasPendingFlight
          ? '3 SLOTS CLAIMED — WAIT OR REMOVE ONE'
          : '3/3 PACK COMPLETE — CLICK ADD 3-PACK OR REMOVE A SLOT',
      });
      pulseCardWiggle(sourceCardEl, reducedMotion);
      return false;
    }

    clearPackFeedback();
  }

  const target = resolveDestinationTarget(
    slotIdx ?? 0,
    isCartDestination ? 'shop' : sourceSection
  );
  const arrivedInSlot = !isCartDestination && target?.kind === 'slot-well';
  const flyLayer = ensureFlyLayer();

  const srcRectPreview = sourceEl?.getBoundingClientRect?.() || null;
  const bagUrl = sceneState.shopBagUrls?.[flavorIdx] || null;

  const commitArrival = () => {
    if (Array.isArray(customPackFlavorIds)) {
      addPack3BundleToCart(customPackFlavorIds, 1, { openCart: true });
      updateDiscreteState({
        buildPackSlots: [null, null, null],
        buildPackFlights: {},
        lastPackLanded: {
          slotIdx: -1,
          flavorId: customPackFlavorIds[0],
          sourceSection: 'build',
          arrivedInSlot: false,
          seq: Date.now(),
        },
        packFeedback: {
          type: 'bundle-added',
          flavorId: null,
          slotIdx: null,
          message: 'CUSTOM 3-PACK ADDED TO CART! CRAFT ANOTHER BELOW',
          ts: Date.now(),
        },
      });
    } else if (sourceSection === 'shop') {
      commitShopCartArrival(flavorId);
    } else {
      commitSlotArrival(flavorId, slotIdx, sourceSection, arrivedInSlot);
    }
  };

  logFlightDiag('source-and-destination', {
    flavorId,
    sourceSection,
    slotIdx,
    sourceImageUrl: bagUrl ? `${bagUrl.slice(0, 48)}... (len=${bagUrl.length})` : null,
    sourceRect: srcRectPreview
      ? {
          left: Math.round(srcRectPreview.left),
          top: Math.round(srcRectPreview.top),
          width: Math.round(srcRectPreview.width),
          height: Math.round(srcRectPreview.height),
        }
      : null,
    destinationKind: target?.kind || null,
    destinationTag: target?.el?.tagName || null,
    destinationRect: target?.rect
      ? {
          left: Math.round(target.rect.left),
          top: Math.round(target.rect.top),
          width: Math.round(target.rect.width),
          height: Math.round(target.rect.height),
        }
      : null,
  });

  // Only bypass visual flight if DOM layout bounds are genuinely unavailable
  if (!sourceEl || !target || !flyLayer) {
    logFlightDiag('bypass-flight', {
      reason: !sourceEl
        ? 'missing-sourceEl'
        : !target
          ? 'missing-target'
          : 'missing-flyLayer',
    });
    commitArrival();
    return true;
  }

  const calmMotion = Boolean(reducedMotion);

  // Reserve slot synchronously only for Build Your 3 Pack slot flights
  if (!isCartDestination && slotIdx !== null) {
    const nextFlights = { ...getNormalizedFlights(), [slotIdx]: flavorId };
    updateDiscreteState({
      buildPackFlights: nextFlights,
      spotlightFlavorId: triggerMode === 'product' ? flavorId : sceneState.spotlightFlavorId,
    });
  } else if (triggerMode === 'product') {
    updateDiscreteState({ spotlightFlavorId: flavorId });
  }

  const srcRect = sourceEl.getBoundingClientRect();
  const { root: cloneEl, stage: stageEl, halo: haloEl } = createFlyingPacketNode(
    bagUrl,
    flavor,
    target.endW,
    target.endH
  );
  flyLayer.appendChild(cloneEl);

  const layerStyles = window.getComputedStyle(flyLayer);
  const cloneStyles = window.getComputedStyle(cloneEl);
  const stageStyles = window.getComputedStyle(stageEl);
  logFlightDiag('clone-mounted', {
    flavorId,
    overlayZIndex: layerStyles.zIndex,
    overlayPosition: layerStyles.position,
    cloneOpacity: cloneStyles.opacity,
    stageOpacity: stageStyles.opacity,
    cloneVisibility: cloneStyles.visibility,
    cloneSize: { w: target.endW, h: target.endH },
  });

  const vw = window.innerWidth || 1440;
  const vh = window.innerHeight || 900;
  const isCompact = vw <= 640;

  const startX = srcRect.left + srcRect.width * 0.5;
  const startY = srcRect.top + srcRect.height * 0.5;
  let endX = target.rect.left + target.rect.width * 0.5;
  let endY = target.rect.top + target.rect.height * 0.5;

  const startScale = Math.max(
    0.34,
    Math.min(srcRect.width / target.endW, srcRect.height / target.endH)
  );
  const dx = endX - startX;
  const dy = endY - startY;
  const dist = Math.hypot(dx, dy);

  const isProductClick = triggerMode === 'product';
  const isHeaderTarget = target.kind === 'header-dot';
  const travelDirSign = dx >= 0 ? 1 : -1;

  // Step A: Guaranteed visible upward lift (122-158px on desktop, 92-126px on mobile)
  const rawLift = isCompact
    ? clamp(vh * 0.145, 94, 126)
    : clamp(vh * 0.165, 124, 158);
  const liftY = Math.max(76, startY - rawLift);
  const liftX = clamp(startX + dx * 0.04, 48, vw - 48);

  // Step B: Curved flight control apex keeping full packet inside visible upper viewport
  let apexX;
  let apexY;
  if (isHeaderTarget) {
    apexX = clamp(startX + dx * 0.44, 52, vw - 52);
    apexY = Math.max(72, Math.min(liftY - 26, (liftY + endY) * 0.46 - Math.min(44, dist * 0.06)));
  } else {
    const isVerticalBuild = vw <= 960 || Math.abs(dx) < 85;
    if (isVerticalBuild) {
      apexX = clamp((liftX + endX) * 0.5 + (dx >= 0 ? -24 : 24), 52, vw - 52);
      apexY = Math.max(72, liftY - Math.min(54, dist * 0.1));
    } else {
      apexX = clamp(liftX + (endX - liftX) * 0.48, 52, vw - 52);
      apexY = Math.max(72, Math.min(liftY, endY) - Math.min(92, Math.max(38, dist * 0.15)));
    }
  }

  const liftScale = calmMotion
    ? isProductClick
      ? Math.min(1.26, Math.max(startScale * 1.3, 0.96))
      : Math.min(1.18, Math.max(startScale * 1.24, 0.9))
    : isProductClick
      ? Math.min(1.42, Math.max(startScale * 1.56, 1.08))
      : Math.min(1.26, Math.max(startScale * 1.36, 0.94));

  const midScale = isHeaderTarget
    ? calmMotion
      ? 0.8
      : 0.86
    : isProductClick
      ? 1.14
      : 1.08;

  // Initialize exact starting coordinates cleanly across outer position + inner 3D stage
  gsap.set(cloneEl, { x: startX, y: startY });
  gsap.set(stageEl, {
    scale: startScale,
    rotationZ: 0,
    rotationX: 0,
    rotationY: 0,
    transformPerspective: 900,
    opacity: 1,
  });

  let activeTweenOrTl = null;
  let settled = false;
  let isResizingHandoff = false;

  const cleanupFlightRefs = () => {
    removeResizeListener();
    activeFlightsByFlavor.delete(flightKey);
    cloneEl.remove();
  };

  const finalizeArrival = () => {
    if (settled) return;
    settled = true;
    const endRect = cloneEl.getBoundingClientRect();
    logFlightDiag('completed', {
      flavorId,
      slotIdx,
      destinationKind: target.kind,
      finalRect: {
        left: Math.round(endRect.left),
        top: Math.round(endRect.top),
        width: Math.round(endRect.width),
        height: Math.round(endRect.height),
      },
      scrollY: window.scrollY,
    });
    cleanupFlightRefs();
    commitArrival();
  };

  const abortFlight = () => {
    if (isResizingHandoff || settled) return;
    settled = true;
    logFlightDiag('aborted', { flavorId, slotIdx });
    cleanupFlightRefs();
    if (!isCartDestination && slotIdx !== null) {
      releaseReservation(flavorId, slotIdx);
    }
  };

  const onWindowResize = () => {
    const refreshed = resolveDestinationTarget(
      slotIdx ?? 0,
      isCartDestination ? 'shop' : sourceSection
    );
    if (!refreshed || !refreshed.rect.width) return;
    const newEndX = refreshed.rect.left + refreshed.rect.width * 0.5;
    const newEndY = refreshed.rect.top + refreshed.rect.height * 0.5;
    if (Math.hypot(newEndX - endX, newEndY - endY) < 12) return;

    endX = newEndX;
    endY = newEndY;
    const remaining = Math.max(
      0.22,
      activeTweenOrTl ? activeTweenOrTl.duration() - activeTweenOrTl.time() : 0.3
    );
    isResizingHandoff = true;
    activeTweenOrTl?.kill();
    isResizingHandoff = false;

    const resizeTl = gsap.timeline({ onComplete: finalizeArrival });
    resizeTl
      .to(
        cloneEl,
        { x: newEndX, y: newEndY, duration: remaining, ease: 'power2.inOut' },
        0
      )
      .to(
        stageEl,
        {
          scale: refreshed.endScale,
          opacity: refreshed.endOpacity,
          rotationZ: refreshed.endTiltZ,
          rotationX: 0,
          rotationY: 0,
          duration: remaining,
          ease: 'power2.inOut',
        },
        0
      );
    activeTweenOrTl = resizeTl;
    const entry = activeFlightsByFlavor.get(flightKey);
    if (entry) entry.tl = resizeTl;
  };

  window.addEventListener('resize', onWindowResize, { passive: true });
  const removeResizeListener = () => window.removeEventListener('resize', onWindowResize);

  let nextBucket = 0.25;
  const tl = gsap.timeline({
    onUpdate: () => {
      const p = tl.progress();
      if (p >= nextBucket) {
        const r = cloneEl.getBoundingClientRect();
        logFlightDiag('progress', {
          flavorId,
          progress: Number(p.toFixed(2)),
          rect: {
            left: Math.round(r.left),
            top: Math.round(r.top),
            width: Math.round(r.width),
            height: Math.round(r.height),
          },
          stageOpacity: window.getComputedStyle(stageEl).opacity,
        });
        nextBucket += 0.25;
      }
    },
    onComplete: finalizeArrival,
    onInterrupt: abortFlight,
  });
  activeTweenOrTl = tl;

  activeFlightsByFlavor.set(flightKey, {
    slotIdx,
    tl: activeTweenOrTl,
    cloneEl,
    removeResizeListener,
    abortFlight,
  });

  // Strict sequential timing (~0.90-1.10s total): Step A upward lift -> Step B curved flight -> Step C settle
  const liftDuration = calmMotion ? 0.32 : isProductClick ? 0.3 : 0.32;
  const twistDuration = !calmMotion && isProductClick ? 0.14 : 0;
  const flightStart = liftDuration + twistDuration;
  const flightDuration = calmMotion ? 0.56 : 0.58;

  // STEP A: Visible Upward Lift + Scale + Controlled Tilt/Glow (calm when reducedMotion)
  const liftTl = gsap.timeline({
    onStart: () => {
      logFlightDiag('upward-lift-started', {
        flavorId,
        calmMotion,
        fromY: Math.round(startY),
        targetLiftY: Math.round(liftY),
        upwardPixels: Math.round(startY - liftY),
      });
    },
    onComplete: () => {
      const r = cloneEl.getBoundingClientRect();
      logFlightDiag('upward-lift-completed', {
        flavorId,
        actualTop: Math.round(r.top),
        actualCenterY: Math.round(r.top + r.height * 0.5),
        scale: window.getComputedStyle(stageEl).transform,
      });
    },
  });

  liftTl
    .to(
      cloneEl,
      {
        x: liftX,
        y: liftY,
        duration: liftDuration,
        ease: 'power2.out',
      },
      0
    )
    .to(
      stageEl,
      {
        scale: liftScale,
        rotationZ: (calmMotion ? -4 : isProductClick ? -8 : -6) * travelDirSign,
        rotationY: calmMotion ? 0 : (isProductClick ? -22 : -15) * travelDirSign,
        rotationX: calmMotion ? 0 : isProductClick ? 12 : 9,
        duration: liftDuration,
        ease: 'power2.out',
      },
      0
    );

  if (haloEl) {
    liftTl.to(
      haloEl,
      {
        opacity: calmMotion ? 0.5 : isProductClick ? 0.94 : 0.74,
        scale: calmMotion ? 1.1 : isProductClick ? 1.28 : 1.14,
        duration: liftDuration,
        ease: 'power2.out',
      },
      0
    );
  }

  tl.add(liftTl, 0);

  // Extra product showcase twist beat sequentially after upward lift when clicking packet directly
  if (!calmMotion && isProductClick) {
    tl.to(
      stageEl,
      {
        rotationY: 12 * travelDirSign,
        rotationZ: 4 * travelDirSign,
        rotationX: 6,
        duration: twistDuration,
        ease: 'power2.inOut',
      },
      liftDuration
    );
  }

  // STEP B: Smooth Curved Upper-Screen Trajectory to Destination
  tl.to(
    cloneEl,
    {
      motionPath: {
        path: [
          { x: apexX, y: apexY },
          { x: endX, y: endY },
        ],
        curviness: 1.25,
      },
      duration: flightDuration,
      ease: 'power2.inOut',
      onStart: () => {
        logFlightDiag('curved-flight-started', {
          flavorId,
          apex: { x: Math.round(apexX), y: Math.round(apexY) },
          end: { x: Math.round(endX), y: Math.round(endY) },
        });
      },
    },
    flightStart
  );

  // Maintain solid opacity through ~72% of flight so packet never fades mid-air, then tuck smoothly at landing
  const midDur = flightDuration * 0.72;
  const settleDur = flightDuration * 0.28;

  tl.to(
    stageEl,
    {
      scale: midScale,
      rotationZ: (calmMotion ? 3 : 7) * travelDirSign,
      rotationY: calmMotion ? 0 : 12 * travelDirSign,
      rotationX: calmMotion ? 0 : 5,
      opacity: 1,
      duration: midDur,
      ease: 'power1.out',
    },
    flightStart
  ).to(
    stageEl,
    {
      scale: target.endScale,
      opacity: target.endOpacity,
      rotationZ: target.endTiltZ,
      rotationY: 0,
      rotationX: 0,
      duration: settleDur,
      ease: 'power2.in',
    },
    flightStart + midDur
  );

  if (haloEl) {
    tl.to(
      haloEl,
      {
        opacity: 0.14,
        scale: 0.85,
        duration: flightDuration,
        ease: 'power2.inOut',
      },
      flightStart
    );
  }

  return true;
}

/**
 * Removes an occupied slot synchronously from shared pack state while returning the removed flavor ID.
 */
export function removeSharedPackSlot(slotIdx) {
  const latest = getNormalizedSlots();
  const removedId = latest[slotIdx];
  if (!removedId) return null;

  latest[slotIdx] = null;
  clearPackFeedback();
  updateDiscreteState({
    buildPackSlots: latest,
  });
  return removedId;
}

export function triggerBundleToCartFlight({
  sourceEl = null,
  flavorIds = [],
  reducedMotion = false,
}) {
  const leadFlavorId = Array.isArray(flavorIds) && flavorIds.length === 3 ? flavorIds[1] || flavorIds[0] : null;
  if (!leadFlavorId) return false;

  return triggerSharedPackSelection({
    flavorId: leadFlavorId,
    sourceEl,
    sourceCardEl: null,
    sourceSection: 'shop',
    triggerMode: 'plus',
    reducedMotion,
    customPackFlavorIds: flavorIds,
  });
}

/**
 * Kills all running flight timelines and removes cloned overlay elements safely on unmount/teardown.
 */
export function cleanupAllProductFlights() {
  activeFlightsByFlavor.forEach((flight) => {
    flight.removeResizeListener?.();
    flight.tl?.kill();
    flight.cloneEl?.remove();
  });
  activeFlightsByFlavor.clear();
  clearPackFeedback();

  if (sharedFlyLayerEl) {
    sharedFlyLayerEl.remove();
    sharedFlyLayerEl = null;
  }

  const staleFlights = getNormalizedFlights();
  if (Object.keys(staleFlights).length > 0 || sceneState.spotlightFlavorId !== null) {
    updateDiscreteState({
      buildPackFlights: {},
      spotlightFlavorId: null,
    });
  }
}
