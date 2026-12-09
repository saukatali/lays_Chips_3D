import React, { useCallback, useEffect, useRef, useState } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { FLAVORS } from '../data/flavors.js';

gsap.registerPlugin(ScrollTrigger);
import { useSceneState } from '../hooks/useSceneState.js';
import {
  applyFlavorThemeCSS,
  sceneState,
  updateDiscreteState,
} from '../three/sceneState.js';

const selectHeroSlice = (s) => ({
  activeFlavorIndex: s.activeFlavorIndex,
  activeSection: s.activeSection,
  isHeroZoomed: s.isHeroZoomed,
  isAutoplay: s.isAutoplay,
  heroRevealing: s.heroHudVisible || s.preloaderPhase === 'done' || s.introCompleted,
  preloaderDone: s.preloaderPhase === 'done',
  isMobile: s.isMobile,
});

export function HeroSection({ onBagClick, reducedMotion = false }) {
  const {
    activeFlavorIndex,
    activeSection,
    isHeroZoomed,
    isAutoplay,
    heroRevealing,
    preloaderDone,
    isMobile,
  } = useSceneState(selectHeroSlice);

  const [isDragging, setIsDragging] = useState(false);
  const sectionRef = useRef(null);
  const topHudRef = useRef(null);
  const bottomHudRef = useRef(null);
  const titleRef = useRef(null);
  const dragRef = useRef({
    active: false,
    startX: 0,
    startY: 0,
    lastX: 0,
    lastY: 0,
    moved: 0,
    axisLock: null, // 'x' | 'y'
    velocity: 0,
  });
  const wheelLockRef = useRef(0);
  const autoplayPausedByInteractionRef = useRef(false);
  const prevFlavorIndexRef = useRef(activeFlavorIndex);

  const flavor = FLAVORS[activeFlavorIndex] || FLAVORS[4];

  const stepFlavor = useCallback(
    (dir) => {
      if (sceneState.activeSection !== 'flavors' || sceneState.heroHandoffProgress > 0.08) {
        return;
      }
      const next = (sceneState.activeFlavorIndex + dir + FLAVORS.length) % FLAVORS.length;
      applyFlavorThemeCSS(next);
    },
    []
  );

  // Animate flavor title lines ONLY on actual flavor change (not on reverse scroll back to Hero)
  useEffect(() => {
    if (!preloaderDone || !titleRef.current) return;
    const lines = titleRef.current.querySelectorAll('.hero-title-line');
    if (!lines.length) return;

    const flavorChanged = prevFlavorIndexRef.current !== activeFlavorIndex;
    prevFlavorIndexRef.current = activeFlavorIndex;

    if (reducedMotion || !flavorChanged || activeSection !== 'flavors') {
      gsap.killTweensOf(lines);
      gsap.set(lines, { opacity: 1, y: 0 });
      return;
    }

    gsap.killTweensOf(lines);
    gsap.fromTo(
      lines,
      { opacity: 0, y: 26 },
      {
        opacity: 1,
        y: 0,
        duration: 0.55,
        stagger: 0.06,
        ease: 'power3.out',
      }
    );
  }, [activeFlavorIndex, activeSection, preloaderDone, reducedMotion]);

  // Autoplay pauses automatically whenever scrolled out of Flavors Hero
  useEffect(() => {
    if (
      !preloaderDone ||
      !isAutoplay ||
      isDragging ||
      isHeroZoomed ||
      reducedMotion ||
      activeSection !== 'flavors'
    ) {
      return undefined;
    }

    const timer = window.setInterval(() => {
      if (
        !autoplayPausedByInteractionRef.current &&
        sceneState.activeSection === 'flavors' &&
        sceneState.heroHandoffProgress < 0.06
      ) {
        stepFlavor(1);
      }
    }, 4200);

    return () => window.clearInterval(timer);
  }, [
    preloaderDone,
    isAutoplay,
    isDragging,
    isHeroZoomed,
    reducedMotion,
    activeSection,
    stepFlavor,
  ]);

  // Keyboard accessibility: Left / Right / Escape (locked when outside Hero)
  useEffect(() => {
    if (!preloaderDone) return undefined;

    const onKeyDown = (e) => {
      if (sceneState.activeSection !== 'flavors' || sceneState.heroHandoffProgress > 0.08) {
        return;
      }
      if (e.key === 'ArrowLeft') {
        stepFlavor(-1);
      } else if (e.key === 'ArrowRight') {
        stepFlavor(1);
      } else if (e.key === 'Escape' && sceneState.isHeroZoomed) {
        updateDiscreteState({ isHeroZoomed: false });
        sceneState.zoomSpinX = 0;
        sceneState.zoomSpinY = 0;
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [preloaderDone, stepFlavor]);

  // Synchronize Hero HUD opacity & visibility so no Hero title ghosts over Inside on scroll down/up
  useEffect(() => {
    const el = sectionRef.current;
    if (!el || !preloaderDone) return undefined;

    const applyHudFade = (progress) => {
      const fade = Math.max(0, 1 - progress);
      const hidden = fade <= 0.01;
      const vis = hidden ? 'hidden' : 'visible';
      if (topHudRef.current) {
        topHudRef.current.style.opacity = String(fade.toFixed(3));
        topHudRef.current.style.visibility = vis;
        topHudRef.current.style.pointerEvents = hidden ? 'none' : '';
      }
      if (bottomHudRef.current) {
        bottomHudRef.current.style.opacity = String(fade.toFixed(3));
        bottomHudRef.current.style.visibility = vis;
        bottomHudRef.current.style.pointerEvents = hidden ? 'none' : '';
        bottomHudRef.current.style.transform = `translate3d(0, ${(-progress * 18).toFixed(1)}px, 0)`;
      }
    };

    const ctx = gsap.context(() => {
      ScrollTrigger.create({
        trigger: el,
        start: 'top top',
        end: 'top -22%',
        scrub: true,
        invalidateOnRefresh: true,
        onUpdate: (self) => applyHudFade(self.progress),
        onLeave: () => applyHudFade(1),
        onLeaveBack: () => applyHudFade(0),
        onEnterBack: () => {
          sceneState.carouselDragOffset = 0;
        },
      });
    }, el);

    return () => ctx.revert();
  }, [preloaderDone]);

  const handlePointerDown = (e) => {
    if (!preloaderDone || sceneState.heroHandoffProgress > 0.08) return;
    if (e.button !== undefined && e.button !== 0 && e.pointerType === 'mouse') return;

    const d = dragRef.current;
    d.active = true;
    d.startX = e.clientX;
    d.startY = e.clientY;
    d.lastX = e.clientX;
    d.lastY = e.clientY;
    d.moved = 0;
    d.axisLock = null;
    d.velocity = 0;
    autoplayPausedByInteractionRef.current = true;
    setIsDragging(true);

    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Non-fatal
    }
  };

  const handlePointerMove = (e) => {
    const d = dragRef.current;
    if (!d.active) return;

    const dx = e.clientX - d.lastX;
    const dy = e.clientY - d.lastY;
    const totalDx = e.clientX - d.startX;
    const totalDy = e.clientY - d.startY;
    d.moved = Math.hypot(totalDx, totalDy);
    d.lastX = e.clientX;
    d.lastY = e.clientY;

    // On touch, allow vertical scroll if vertical drag dominates early
    if (!d.axisLock && d.moved > 6) {
      d.axisLock = Math.abs(totalDx) >= Math.abs(totalDy) ? 'x' : 'y';
    }

    if (sceneState.isHeroZoomed) {
      sceneState.zoomSpinY += dx * 0.012;
      sceneState.zoomSpinX = Math.max(
        -0.55,
        Math.min(0.55, sceneState.zoomSpinX + dy * 0.008)
      );
      return;
    }

    if (d.axisLock === 'y' && e.pointerType === 'touch') return;

    const sensitivity = isMobile ? 160 : 230;
    sceneState.carouselDragOffset = -totalDx / sensitivity;
    d.velocity = -dx;
  };

  const finishPointer = (e) => {
    const d = dragRef.current;
    if (!d.active) return;
    d.active = false;
    setIsDragging(false);

    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // Non-fatal
    }

    if (d.moved < 8) {
      sceneState.carouselDragOffset = 0;
      onBagClick?.(e.clientX, e.clientY);
    } else if (!sceneState.isHeroZoomed) {
      const dragVal = sceneState.carouselDragOffset;
      let step = Math.round(dragVal);
      if (step === 0 && Math.abs(dragVal) > 0.16) {
        step = dragVal > 0 ? 1 : -1;
      } else if (step === 0 && Math.abs(d.velocity) > 6) {
        step = d.velocity > 0 ? 1 : -1;
      }
      sceneState.carouselDragOffset = 0;
      if (step !== 0) {
        stepFlavor(step);
      }
    }

    window.setTimeout(() => {
      autoplayPausedByInteractionRef.current = false;
    }, 1200);
  };

  const handleWheel = (e) => {
    if (!preloaderDone || sceneState.heroHandoffProgress > 0.08) return;
    const now = performance.now();

    const isHorizontalGesture = Math.abs(e.deltaX) > Math.abs(e.deltaY);
    const hasNoPageOverflow =
      document.documentElement.scrollHeight <= window.innerHeight + 12;

    if (!isHorizontalGesture && !e.shiftKey && !hasNoPageOverflow) {
      return;
    }

    const delta = isHorizontalGesture ? e.deltaX : e.deltaY;
    if (Math.abs(delta) < 12) return;

    if (now - wheelLockRef.current < 280) return;
    wheelLockRef.current = now;

    stepFlavor(delta > 0 ? 1 : -1);
  };

  const exitZoom = () => {
    updateDiscreteState({ isHeroZoomed: false });
    sceneState.zoomSpinX = 0;
    sceneState.zoomSpinY = 0;
  };

  const toggleAutoplay = () => {
    updateDiscreteState({ isAutoplay: !isAutoplay });
  };

  return (
    <section
      ref={sectionRef}
      id="section-flavors"
      className={`hero-section ${heroRevealing ? 'is-revealed' : ''}`}
      aria-label="Lay's Flavors 3D Carousel"
      onWheel={handleWheel}
    >
      {/* Interactive Drag / Swipe / Click Raycast Layer */}
      <div
        className={`hero-section__hit ${isDragging ? 'is-dragging' : ''} ${
          isHeroZoomed ? 'is-zoomed' : ''
        }`}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={finishPointer}
        onPointerCancel={finishPointer}
        aria-hidden="true"
      />

      <div ref={topHudRef} className="hero-section__top">
        <div className="tech-label hero-hint">
          {isMobile
            ? 'SWIPE TO BROWSE  •  TAP TO ZOOM  •  SCROLL TO EXPLORE'
            : 'DRAG TO BROWSE  •  CLICK TO ZOOM  •  SCROLL TO EXPLORE'}
        </div>

        {isHeroZoomed && (
          <button type="button" className="hero-zoom-badge" onClick={exitZoom}>
            <span>3D INSPECT • DRAG TO ROTATE</span>
            <span aria-hidden="true">✕</span>
          </button>
        )}
      </div>

      <div ref={bottomHudRef} className="hero-section__bottom">
        <div className="hero-spacer" aria-hidden="true" />

        <div className="hero-center-hud">
          <div className="hero-arrows">
            <button
              type="button"
              className="hero-arrow-btn"
              onClick={() => stepFlavor(-1)}
              aria-label="Previous flavor"
            >
              <svg
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M15 18l-6-6 6-6" />
              </svg>
            </button>

            <button
              type="button"
              className="hero-arrow-btn"
              onClick={() => stepFlavor(1)}
              aria-label="Next flavor"
            >
              <svg
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M9 18l6-6-6-6" />
              </svg>
            </button>
          </div>

          <h1 ref={titleRef} className="hero-title" aria-live="polite">
            {flavor.lines.map((line) => (
              <span key={`${flavor.id}-${line}`} className="hero-title-line">
                {line}
              </span>
            ))}
          </h1>
        </div>

        <div className="hero-right-hud">
          <div className="hero-counter" aria-label={`Flavor ${flavor.index} of ${FLAVORS.length}`}>
            {flavor.code}
          </div>

          <button
            type="button"
            className="hero-autoplay-btn"
            onClick={toggleAutoplay}
            aria-pressed={isAutoplay}
            aria-label={isAutoplay ? 'Pause carousel autoplay' : 'Resume carousel autoplay'}
          >
            <span className="hero-autoplay-icon" aria-hidden="true">
              {isAutoplay ? (
                <svg width="10" height="10" viewBox="0 0 24 24" fill="currentColor">
                  <rect x="6" y="4" width="4" height="16" rx="1" />
                  <rect x="14" y="4" width="4" height="16" rx="1" />
                </svg>
              ) : (
                <svg width="10" height="10" viewBox="0 0 24 24" fill="currentColor">
                  <polygon points="7,4 20,12 7,20" />
                </svg>
              )}
            </span>
            <span>{isAutoplay ? 'AUTOPLAY' : 'PAUSED'}</span>
          </button>
        </div>
      </div>
    </section>
  );
}

