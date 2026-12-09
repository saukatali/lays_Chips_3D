import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { FLAVORS } from '../data/flavors.js';
import { useSceneState } from '../hooks/useSceneState.js';
import { applyFlavorThemeCSS, sceneState, updateDiscreteState } from '../three/sceneState.js';
import { triggerSharedPackSelection } from '../utils/productFlightAnimation.js';

gsap.registerPlugin(ScrollTrigger);

// Default showcase focal flavor matches reference (03 - Barbecue centered on the rail)
const FEATURED_INDEX = 2;
const BAY_COUNT = FLAVORS.length;
const MAX_INDEX = BAY_COUNT - 1;

const selectRackSlice = (s) => ({
  preloaderDone: s.preloaderPhase === 'done' || s.introCompleted,
  shopBagUrls: s.shopBagUrls,
});

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

function RackBagFallback({ flavor }) {
  return (
    <div
      className="rack-bag-fallback"
      style={{
        '--fb-color': flavor.color,
        '--fb-deep': flavor.deep,
        '--fb-glow': flavor.glow,
      }}
    >
      <span className="rack-bag-fallback__seal" aria-hidden="true" />
      <span className="rack-bag-fallback__sun">Lay&apos;s</span>
      <span className="rack-bag-fallback__label">{flavor.name}</span>
    </div>
  );
}

export function RackSection({ reducedMotion = false }) {
  const sectionRef = useRef(null);
  const railBarRef = useRef(null);
  const viewportRef = useRef(null);
  const trackRef = useRef(null);
  const bayRefs = useRef([]);
  const bagWrapRefs = useRef([]);
  const scaleRef = useRef(null);
  const needleRef = useRef(null);

  const posRef = useRef(FEATURED_INDEX);
  const targetPosRef = useRef(FEATURED_INDEX);
  const velRef = useRef(0);
  const pitchPxRef = useRef(240);
  const draggingRef = useRef(false);
  const dragMovedRef = useRef(false);
  const dragStartXRef = useRef(0);
  const dragStartPosRef = useRef(FEATURED_INDEX);
  const lastClientXRef = useRef(0);
  const lastMoveTimeRef = useRef(0);
  const scrubDraggingRef = useRef(false);
  const rafIdRef = useRef(null);
  const activeIdxRef = useRef(FEATURED_INDEX);

  const [activeIndex, setActiveIndex] = useState(FEATURED_INDEX);
  const [isDragging, setIsDragging] = useState(false);
  const [recentlyTastedId, setRecentlyTastedId] = useState(null);

  const { preloaderDone, shopBagUrls } = useSceneState(selectRackSlice);

  const rulerTicks = useMemo(() => {
    const ticks = [];
    const subDivisions = 4;
    const total = (BAY_COUNT - 1) * subDivisions;
    for (let i = 0; i <= total; i++) {
      const isMajor = i % subDivisions === 0;
      const majorIndex = i / subDivisions;
      ticks.push({
        key: `tick-${i}`,
        isMajor,
        majorIndex,
        code: isMajor ? String(majorIndex + 1).padStart(2, '0') : null,
      });
    }
    return ticks;
  }, []);

  const measurePitch = useCallback(() => {
    const bay0 = bayRefs.current[0];
    const bay1 = bayRefs.current[1];
    if (bay0 && bay1) {
      const p = bay1.offsetLeft - bay0.offsetLeft;
      if (p > 40) pitchPxRef.current = p;
      return;
    }
    if (bay0) {
      const cs = window.getComputedStyle(bay0.parentElement);
      const gap = parseFloat(cs.columnGap || cs.gap || '24') || 24;
      pitchPxRef.current = bay0.offsetWidth + gap;
    }
  }, []);

  // ScrollTrigger integration for section reveal, active nav indicator, and header contrast
  useEffect(() => {
    const el = sectionRef.current;
    if (!el || !preloaderDone) return undefined;

    const ctx = gsap.context(() => {
      ScrollTrigger.create({
        trigger: el,
        start: 'top 45%',
        end: 'bottom 45%',
        refreshPriority: -3,
        invalidateOnRefresh: true,
        onEnter: () => {
          sceneState.creamMix = 1;
          sceneState.stormWeight = 0;
          sceneState.insideWeight = 0;
          sceneState.heroWeight = 0;
          updateDiscreteState({ activeSection: 'range' });
        },
        onEnterBack: () => {
          sceneState.creamMix = 1;
          sceneState.stormWeight = 0;
          sceneState.insideWeight = 0;
          sceneState.heroWeight = 0;
          updateDiscreteState({ activeSection: 'range' });
        },
        onLeave: () => {
          updateDiscreteState({ activeSection: 'qa' });
        },
        onLeaveBack: () => {
          updateDiscreteState({ activeSection: 'build' });
        },
      });

      ScrollTrigger.create({
        trigger: el,
        start: 'top 56px',
        end: 'bottom 56px',
        refreshPriority: -3,
        invalidateOnRefresh: true,
        onEnter: () => {
          updateDiscreteState({ headerLight: true });
        },
        onEnterBack: () => {
          updateDiscreteState({ headerLight: true });
        },
      });

      const titleLines = el.querySelectorAll('.rack-title-line__inner');
      const fadeItems = el.querySelectorAll('.rack-anim-up');
      const railBar = railBarRef.current;
      const bays = el.querySelectorAll('.rack-bay');
      const ruler = el.querySelector('.rack-ruler');

      if (reducedMotion) {
        gsap.set(titleLines, { yPercent: 0, opacity: 1 });
        gsap.set(fadeItems, { y: 0, opacity: 1 });
        if (railBar) gsap.set(railBar, { scaleX: 1, opacity: 1 });
        gsap.set(bays, { y: 0, opacity: 1 });
        if (ruler) gsap.set(ruler, { y: 0, opacity: 1 });
        return;
      }

      const tl = gsap.timeline({
        scrollTrigger: {
          trigger: el,
          start: 'top 76%',
          end: 'top 26%',
          toggleActions: 'play none none reverse',
          invalidateOnRefresh: true,
        },
      });

      tl.fromTo(
        titleLines,
        { yPercent: 112, opacity: 0 },
        { yPercent: 0, opacity: 1, duration: 0.62, stagger: 0.08, ease: 'power3.out' },
        0.04
      ).fromTo(
        fadeItems,
        { y: 16, opacity: 0 },
        { y: 0, opacity: 1, duration: 0.5, stagger: 0.06, ease: 'power3.out' },
        0.12
      );

      if (railBar) {
        tl.fromTo(
          railBar,
          { scaleX: 0.9, opacity: 0 },
          { scaleX: 1, opacity: 1, duration: 0.65, ease: 'power3.out' },
          0.16
        );
      }

      tl.fromTo(
        bays,
        { y: 24, opacity: 0 },
        { y: 0, opacity: 1, duration: 0.56, stagger: 0.045, ease: 'power3.out' },
        0.24
      );

      if (ruler) {
        tl.fromTo(
          ruler,
          { y: 14, opacity: 0 },
          { y: 0, opacity: 1, duration: 0.48, ease: 'power2.out' },
          0.38
        );
      }
    }, el);

    ScrollTrigger.refresh();
    return () => ctx.revert();
  }, [preloaderDone, reducedMotion]);

  // Continuous RAF physics loop driving rail glide, momentum, bay depth, and needle sync
  useEffect(() => {
    measurePitch();
    const onResize = () => measurePitch();
    window.addEventListener('resize', onResize, { passive: true });

    let stopped = false;

    const renderFrame = () => {
      if (stopped) return;

      if (!draggingRef.current && !scrubDraggingRef.current) {
        if (Math.abs(velRef.current) > 0.0008) {
          targetPosRef.current = clamp(targetPosRef.current + velRef.current, 0, MAX_INDEX);
          velRef.current *= 0.9;
          if (Math.abs(velRef.current) <= 0.004) {
            targetPosRef.current = clamp(Math.round(targetPosRef.current), 0, MAX_INDEX);
          }
        }
        const damp = reducedMotion ? 1 : 0.14;
        posRef.current += (targetPosRef.current - posRef.current) * damp;
      }

      const currentPos = posRef.current;
      const track = trackRef.current;
      const bay0 = bayRefs.current[0];
      const pitch = pitchPxRef.current || 240;
      const bayHalf = bay0 ? bay0.offsetWidth * 0.5 : 100;

      if (track) {
        const tx = -(currentPos * pitch + bayHalf);
        track.style.transform = `translate3d(${tx.toFixed(2)}px, 0, 0)`;
      }

      if (needleRef.current) {
        const pct = clamp(currentPos / MAX_INDEX, 0, 1) * 100;
        needleRef.current.style.left = `${pct.toFixed(3)}%`;
      }

      const nearest = clamp(Math.round(currentPos), 0, MAX_INDEX);
      if (nearest !== activeIdxRef.current) {
        activeIdxRef.current = nearest;
        setActiveIndex(nearest);
      }

      rafIdRef.current = requestAnimationFrame(renderFrame);
    };

    rafIdRef.current = requestAnimationFrame(renderFrame);

    return () => {
      stopped = true;
      window.removeEventListener('resize', onResize);
      if (rafIdRef.current) {
        cancelAnimationFrame(rafIdRef.current);
        rafIdRef.current = null;
      }
    };
  }, [measurePitch, reducedMotion]);

  const selectBay = useCallback((idx, { spinHook = false } = {}) => {
    const safe = clamp(idx, 0, MAX_INDEX);
    velRef.current = 0;
    targetPosRef.current = safe;

    const flavor = FLAVORS[safe];
    if (flavor) {
      applyFlavorThemeCSS(safe);
    }

    if (spinHook) {
      const bagWrap = bagWrapRefs.current[safe];
      if (bagWrap) {
        gsap.killTweensOf(bagWrap, 'rotationY');
        gsap.fromTo(
          bagWrap,
          { rotationY: 0 },
          {
            rotationY: 360,
            duration: reducedMotion ? 0.25 : 0.72,
            ease: 'power2.out',
            transformPerspective: 900,
            clearProps: 'rotationY,transformPerspective',
          }
        );
      }
    }
  }, [reducedMotion]);

  const handleViewportPointerDown = useCallback((e) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    if (e.target.closest('button')) return;

    draggingRef.current = true;
    dragMovedRef.current = false;
    setIsDragging(true);
    dragStartXRef.current = e.clientX;
    lastClientXRef.current = e.clientX;
    dragStartPosRef.current = posRef.current;
    lastMoveTimeRef.current = performance.now();
    velRef.current = 0;
    measurePitch();

    e.currentTarget.setPointerCapture?.(e.pointerId);
  }, [measurePitch]);

  const handleViewportPointerMove = useCallback((e) => {
    if (!draggingRef.current) {
      // Passive desktop cursor-through-bags pendulum sway
      if (!reducedMotion && e.pointerType !== 'touch') {
        const bayEl = e.target.closest('.rack-bay');
        if (bayEl) {
          const idx = Number(bayEl.dataset.rackIndex);
          const bagWrap = bagWrapRefs.current[idx];
          if (bagWrap && Math.abs(e.movementX) > 1) {
            const swing = clamp(e.movementX * 0.42, -9, 9);
            gsap.to(bagWrap, {
              rotation: swing,
              duration: 0.2,
              ease: 'power2.out',
              overwrite: 'auto',
              onComplete: () => {
                gsap.to(bagWrap, {
                  rotation: 0,
                  duration: 0.75,
                  ease: 'elastic.out(1, 0.35)',
                  overwrite: 'auto',
                });
              },
            });
          }
        }
      }
      return;
    }

    const totalDx = e.clientX - dragStartXRef.current;
    if (Math.abs(totalDx) > 5) {
      dragMovedRef.current = true;
    }

    const pitch = pitchPxRef.current || 240;
    const rawPos = dragStartPosRef.current - totalDx / pitch;
    // Soft rubber-band clamping outside [0 .. MAX_INDEX]
    const nextPos =
      rawPos < 0
        ? rawPos * 0.28
        : rawPos > MAX_INDEX
          ? MAX_INDEX + (rawPos - MAX_INDEX) * 0.28
          : rawPos;

    posRef.current = nextPos;
    targetPosRef.current = nextPos;

    const now = performance.now();
    const dt = Math.max(8, now - lastMoveTimeRef.current);
    const stepDx = e.clientX - lastClientXRef.current;
    velRef.current = (-stepDx / pitch) * (16.6 / dt) * 1.15;
    lastClientXRef.current = e.clientX;
    lastMoveTimeRef.current = now;
  }, [reducedMotion]);

  const endViewportDrag = useCallback((e) => {
    if (!draggingRef.current) return;
    draggingRef.current = false;
    setIsDragging(false);
    e.currentTarget.releasePointerCapture?.(e.pointerId);

    const clampedTarget = clamp(Math.round(posRef.current + velRef.current * 4.5), 0, MAX_INDEX);
    targetPosRef.current = clampedTarget;
    velRef.current *= 0.45;
  }, []);

  // Horizontal wheel / trackpad & Shift+wheel smooth browsing (never traps vertical scroll)
  useEffect(() => {
    const vp = viewportRef.current;
    if (!vp) return undefined;

    const onWheel = (e) => {
      const hasHorizontal = Math.abs(e.deltaX) > Math.abs(e.deltaY) * 0.9 || e.shiftKey;
      if (!hasHorizontal) return;
      e.preventDefault();
      const delta = e.shiftKey && Math.abs(e.deltaX) < Math.abs(e.deltaY) ? e.deltaY : e.deltaX;
      const step = delta / (pitchPxRef.current || 240);
      velRef.current = 0;
      targetPosRef.current = clamp(targetPosRef.current + step, 0, MAX_INDEX);
    };

    vp.addEventListener('wheel', onWheel, { passive: false });
    return () => vp.removeEventListener('wheel', onWheel);
  }, []);

  const updateFromScrubClientX = useCallback((clientX) => {
    const scale = scaleRef.current;
    if (!scale) return;
    const rect = scale.getBoundingClientRect();
    if (!rect.width) return;
    const ratio = clamp((clientX - rect.left) / rect.width, 0, 1);
    const nextPos = ratio * MAX_INDEX;
    velRef.current = 0;
    posRef.current = nextPos;
    targetPosRef.current = nextPos;
  }, []);

  const handleRulerPointerDown = useCallback((e) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    scrubDraggingRef.current = true;
    updateFromScrubClientX(e.clientX);
    e.currentTarget.setPointerCapture?.(e.pointerId);
  }, [updateFromScrubClientX]);

  const handleRulerPointerMove = useCallback((e) => {
    if (!scrubDraggingRef.current) return;
    updateFromScrubClientX(e.clientX);
  }, [updateFromScrubClientX]);

  const handleRulerPointerUp = useCallback((e) => {
    if (!scrubDraggingRef.current) return;
    scrubDraggingRef.current = false;
    e.currentTarget.releasePointerCapture?.(e.pointerId);
    targetPosRef.current = clamp(Math.round(posRef.current), 0, MAX_INDEX);
  }, []);

  const handleBayKeyDown = useCallback(
    (e) => {
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        selectBay(activeIdxRef.current + 1);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        selectBay(activeIdxRef.current - 1);
      }
    },
    [selectBay]
  );

  const handleTasteFlavor = useCallback(
    (e, flavor, idx) => {
      e.stopPropagation();
      selectBay(idx, { spinHook: true });
      const sourceEl = bagWrapRefs.current[idx]?.querySelector('.rack-bay__bag-img, .rack-bag-fallback') || bagWrapRefs.current[idx];
      triggerSharedPackSelection({
        flavorId: flavor.id,
        sourceEl,
        sourceCardEl: bayRefs.current[idx] || null,
        sourceSection: 'shop',
        triggerMode: 'plus',
        reducedMotion,
      });
      setRecentlyTastedId(flavor.id);
      window.setTimeout(() => {
        setRecentlyTastedId((curr) => (curr === flavor.id ? null : curr));
      }, 1500);
    },
    [reducedMotion, selectBay]
  );

  const totalCountLabel = String(BAY_COUNT).padStart(2, '0');
  const activeCountLabel = String(activeIndex + 1).padStart(2, '0');

  return (
    <section
      ref={sectionRef}
      id="section-rack"
      className="rack-section"
      aria-label="The Rack — Complete Lay's Flavor Lineup"
    >
      {/* Subtle Minimalist Studio Watermark Geometry */}
      <div className="rack-backdrop" aria-hidden="true">
        <div className="rack-backdrop__glow" />
        <svg
          className="rack-watermark"
          viewBox="0 0 1440 540"
          fill="none"
          preserveAspectRatio="xMidYMid slice"
        >
          <path
            d="M-40 430 H320 V110 H560 V330 H820 V85 H1140 V410 H1480"
            stroke="currentColor"
            strokeWidth="1.2"
          />
          <rect x="640" y="135" width="380" height="225" stroke="currentColor" strokeWidth="1" />
          <line x1="0" y1="210" x2="1440" y2="210" stroke="currentColor" strokeWidth="0.75" />
        </svg>
      </div>

      <div className="rack-stage">
        {/* Top Editorial Header */}
        <header className="rack-header">
          <div className="rack-header__left">
            <div className="tech-label rack-eyebrow rack-anim-up">
              THE RACK — {totalCountLabel} FLAVORS
            </div>
            <h2 className="display-heading rack-heading" aria-label="Pick Your Crunch">
              <span className="rack-title-line">
                <span className="rack-title-line__inner">PICK YOUR</span>
              </span>
              <span className="rack-title-line">
                <span className="rack-title-line__inner">CRUNCH</span>
              </span>
            </h2>
          </div>

          <p className="rack-intro rack-anim-up">
            Drag the rail or swipe to browse. Pass over bags to sway them, tap a bag to spin it
            on its hook, or click <strong>TASTE IT</strong> to add to your Cart.
          </p>
        </header>

        {/* Horizontal Metallic Rail & Suspended Bag Gallery */}
        <div className="rack-showcase">
          <div className="rack-rail" ref={railBarRef} aria-hidden="true">
            <span className="rack-rail__hanger rack-rail__hanger--left" />
            <span className="rack-rail__hanger rack-rail__hanger--right" />
            <span className="rack-rail__bar" />
            <span className="rack-rail__shadow" />
          </div>

          <div
            ref={viewportRef}
            className={`rack-viewport ${isDragging ? 'is-dragging' : ''}`}
            tabIndex={0}
            role="region"
            aria-label="Interactive flavor rack rail (use Left and Right arrow keys or drag)"
            onPointerDown={handleViewportPointerDown}
            onPointerMove={handleViewportPointerMove}
            onPointerUp={endViewportDrag}
            onPointerCancel={endViewportDrag}
            onKeyDown={handleBayKeyDown}
          >
            <div
              ref={trackRef}
              className="rack-track"
              role="list"
              aria-label="Nine Lay's flavors on The Rack"
            >
              {FLAVORS.map((flavor, idx) => {
                const bagUrl = shopBagUrls?.[idx] || null;
                const offset = idx - activeIndex;
                const isFeatured = idx === activeIndex;
                const itemCode = String(idx + 1).padStart(2, '0');
                const justAdded = recentlyTastedId === flavor.id;

                return (
                  <article
                    key={flavor.id}
                    ref={(el) => {
                      bayRefs.current[idx] = el;
                    }}
                    role="listitem"
                    data-rack-index={idx}
                    data-flavor-id={flavor.id}
                    data-offset={offset}
                    className={`rack-bay ${isFeatured ? 'is-featured' : ''} ${
                      Math.abs(offset) <= 1 ? 'is-near-center' : ''
                    } ${Math.abs(offset) <= 2 ? 'is-visible-desktop' : ''}`}
                    style={{
                      '--bay-accent': flavor.color,
                      '--bay-deep': flavor.deep,
                    }}
                    onClick={() => {
                      if (!dragMovedRef.current) {
                        selectBay(idx, { spinHook: true });
                      }
                    }}
                  >
                    {/* Chrome Hook + Hanging Index Tag */}
                    <div className="rack-bay__rig" aria-hidden="true">
                      <span className="rack-hook">
                        <span className="rack-hook__collar" />
                        <span className="rack-hook__stem" />
                      </span>
                      <span className="rack-tag">
                        <span className="rack-tag__hole" />
                        <span className="rack-tag__num">{itemCode}</span>
                        <span className="rack-tag__stripe" />
                      </span>
                    </div>

                    {/* Suspended 3D Bag Render Cut-out */}
                    <div
                      ref={(el) => {
                        bagWrapRefs.current[idx] = el;
                      }}
                      className="rack-bay__bag-wrap"
                    >
                      <div className="rack-bay__bag-floor-shadow" aria-hidden="true" />
                      {bagUrl ? (
                        <img
                          src={bagUrl}
                          alt={`Lay's ${flavor.name} chip bag`}
                          className="rack-bay__bag-img"
                          draggable="false"
                        />
                      ) : (
                        <RackBagFallback flavor={flavor} />
                      )}
                    </div>

                    {/* Station Metadata Footer */}
                    <div className="rack-bay__meta">
                      <span className="tech-label rack-bay__count">
                        {itemCode} / {totalCountLabel}
                      </span>
                      <h3 className="display-heading rack-bay__title">{flavor.name}</h3>
                      <button
                        type="button"
                        className={`rack-bay__pill ${isFeatured ? 'is-spotlight' : ''} ${
                          justAdded ? 'is-tasted' : ''
                        }`}
                        onClick={(e) => handleTasteFlavor(e, flavor, idx)}
                        aria-label={`Add ${flavor.name} to cart from The Rack`}
                      >
                        <span>{justAdded ? 'ADDED TO CART' : 'TASTE IT'}</span>
                        <span className="rack-bay__pill-arrow" aria-hidden="true">
                          {justAdded ? '✓' : '→'}
                        </span>
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          </div>
        </div>

        {/* Bottom Interactive Calibrated Studio Scale Ruler */}
        <footer className="rack-ruler" aria-label="Interactive showcase scale indicator">
          <div className="rack-ruler__controls">
            <button
              type="button"
              className="rack-arrow-btn"
              onClick={() => selectBay(activeIndex - 1)}
              disabled={activeIndex <= 0}
              aria-label="Previous flavor on rack"
            >
              ‹
            </button>
            <div className="tech-label rack-ruler__counter" data-rack-counter>
              <span>{activeCountLabel}</span>
              <span className="rack-ruler__slash">/</span>
              <span className="rack-ruler__total">{totalCountLabel}</span>
            </div>
            <button
              type="button"
              className="rack-arrow-btn"
              onClick={() => selectBay(activeIndex + 1)}
              disabled={activeIndex >= MAX_INDEX}
              aria-label="Next flavor on rack"
            >
              ›
            </button>
          </div>

          <div
            ref={scaleRef}
            className="rack-ruler__scale"
            role="slider"
            aria-label="Scrub flavor rack position"
            aria-valuemin={1}
            aria-valuemax={BAY_COUNT}
            aria-valuenow={activeIndex + 1}
            tabIndex={0}
            onPointerDown={handleRulerPointerDown}
            onPointerMove={handleRulerPointerMove}
            onPointerUp={handleRulerPointerUp}
            onPointerCancel={handleRulerPointerUp}
            onKeyDown={handleBayKeyDown}
          >
            <div className="rack-ruler__ticks">
              {rulerTicks.map((tick) => (
                <span
                  key={tick.key}
                  className={`rack-ruler__tick ${tick.isMajor ? 'is-major' : ''} ${
                    tick.majorIndex === activeIndex ? 'is-featured' : ''
                  }`}
                >
                  {tick.code && (
                    <span className="tech-label rack-ruler__tick-num">{tick.code}</span>
                  )}
                </span>
              ))}
            </div>
            <span ref={needleRef} className="rack-ruler__needle" aria-hidden="true" />
          </div>

          <div className="tech-label rack-ruler__hint">DRAG OR SWIPE RAIL</div>
        </footer>
      </div>
    </section>
  );
}
