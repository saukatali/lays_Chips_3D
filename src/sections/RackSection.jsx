import React, { useEffect, useMemo, useRef } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { FLAVORS } from '../data/flavors.js';
import { useSceneState } from '../hooks/useSceneState.js';
import { sceneState, updateDiscreteState } from '../three/sceneState.js';

gsap.registerPlugin(ScrollTrigger);

// Default showcase focal flavor matches Screenshot 2 (03 - Barbecue centered on the rail)
const FEATURED_INDEX = 2;

const selectRackSlice = (s) => ({
  preloaderDone: s.preloaderPhase === 'done' || s.introCompleted,
  shopBagUrls: s.shopBagUrls,
});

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

  const { preloaderDone, shopBagUrls } = useSceneState(selectRackSlice);

  const rulerTicks = useMemo(() => {
    const ticks = [];
    const totalFlavors = FLAVORS.length;
    const subDivisions = 4;
    const total = (totalFlavors - 1) * subDivisions;
    for (let i = 0; i <= total; i++) {
      const isMajor = i % subDivisions === 0;
      const majorIndex = i / subDivisions;
      ticks.push({
        key: `tick-${i}`,
        isMajor,
        majorIndex,
        code: isMajor ? String(majorIndex + 1).padStart(2, '0') : null,
        isFeatured: isMajor && majorIndex === FEATURED_INDEX,
      });
    }
    return ticks;
  }, []);

  useEffect(() => {
    const el = sectionRef.current;
    if (!el || !preloaderDone) return undefined;

    const ctx = gsap.context(() => {
      // 1. Active nav pill synchronization ("Range" <-> "3-Pack")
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
        onLeaveBack: () => {
          updateDiscreteState({ activeSection: 'build' });
        },
      });

      // 2. Header contrast polarity trigger synchronized with dark Build Your 3 Pack seam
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
        {
          yPercent: 0,
          opacity: 1,
          duration: 0.62,
          stagger: 0.08,
          ease: 'power3.out',
        },
        0.04
      ).fromTo(
        fadeItems,
        { y: 16, opacity: 0 },
        {
          y: 0,
          opacity: 1,
          duration: 0.5,
          stagger: 0.06,
          ease: 'power3.out',
        },
        0.12
      );

      if (railBar) {
        tl.fromTo(
          railBar,
          { scaleX: 0.9, opacity: 0 },
          {
            scaleX: 1,
            opacity: 1,
            duration: 0.65,
            ease: 'power3.out',
          },
          0.16
        );
      }

      tl.fromTo(
        bays,
        { y: 24, opacity: 0 },
        {
          y: 0,
          opacity: 1,
          duration: 0.56,
          stagger: 0.045,
          ease: 'power3.out',
        },
        0.24
      );

      if (ruler) {
        tl.fromTo(
          ruler,
          { y: 14, opacity: 0 },
          {
            y: 0,
            opacity: 1,
            duration: 0.48,
            ease: 'power2.out',
          },
          0.38
        );
      }
    }, el);

    ScrollTrigger.refresh();
    return () => ctx.revert();
  }, [preloaderDone, reducedMotion]);

  const totalCountLabel = String(FLAVORS.length).padStart(2, '0');
  const featuredCountLabel = String(FEATURED_INDEX + 1).padStart(2, '0');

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
            Nine crisp flavor profiles suspended along the chrome studio rail — framed
            end-to-end as the complete Lay&apos;s crunch lineup.
          </p>
        </header>

        {/* Horizontal Metallic Rail & Suspended Bag Showcase */}
        <div className="rack-showcase">
          <div className="rack-rail" ref={railBarRef} aria-hidden="true">
            <span className="rack-rail__hanger rack-rail__hanger--left" />
            <span className="rack-rail__hanger rack-rail__hanger--right" />
            <span className="rack-rail__bar" />
            <span className="rack-rail__shadow" />
          </div>

          <div className="rack-viewport">
            <div className="rack-track" role="list" aria-label="Nine Lay's flavors on The Rack">
              {FLAVORS.map((flavor, idx) => {
                const bagUrl = shopBagUrls?.[idx] || null;
                const offset = idx - FEATURED_INDEX;
                const isFeatured = idx === FEATURED_INDEX;
                const itemCode = String(idx + 1).padStart(2, '0');

                return (
                  <article
                    key={flavor.id}
                    role="listitem"
                    data-offset={offset}
                    className={`rack-bay ${isFeatured ? 'is-featured' : ''} ${
                      Math.abs(offset) <= 1 ? 'is-near-center' : ''
                    } ${Math.abs(offset) <= 2 ? 'is-visible-desktop' : ''}`}
                    style={{
                      '--bay-accent': flavor.color,
                      '--bay-deep': flavor.deep,
                    }}
                  >
                    {/* Chrome Hook + Hanging Tag */}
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
                    <div className="rack-bay__bag-wrap">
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
                      <div
                        className={`rack-bay__pill ${isFeatured ? 'is-spotlight' : ''}`}
                        aria-hidden="true"
                      >
                        <span>{isFeatured ? 'SPOTLIGHT' : 'ON RACK'}</span>
                        <span className="rack-bay__pill-arrow">→</span>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          </div>
        </div>

        {/* Bottom Calibrated Studio Scale Ruler */}
        <footer className="rack-ruler" aria-label="Showcase scale indicator">
          <div className="tech-label rack-ruler__counter">
            <span>{featuredCountLabel}</span>
            <span className="rack-ruler__slash">/</span>
            <span className="rack-ruler__total">{totalCountLabel}</span>
          </div>

          <div className="rack-ruler__scale" aria-hidden="true">
            <div className="rack-ruler__ticks">
              {rulerTicks.map((tick) => (
                <span
                  key={tick.key}
                  className={`rack-ruler__tick ${tick.isMajor ? 'is-major' : ''} ${
                    tick.isFeatured ? 'is-featured' : ''
                  }`}
                >
                  {tick.isFeatured && <span className="rack-ruler__needle" />}
                  {tick.code && (
                    <span className="tech-label rack-ruler__tick-num">{tick.code}</span>
                  )}
                </span>
              ))}
            </div>
          </div>

          <div className="tech-label rack-ruler__hint">
            STUDIO SHOWCASE · 09 LINEUP
          </div>
        </footer>
      </div>
    </section>
  );
}

