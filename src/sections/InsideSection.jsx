import React, { useEffect, useRef, useState } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { FLAVORS } from '../data/flavors.js';
import { STORY_CHAPTERS } from '../data/storyChapters.js';
import { useSceneState } from '../hooks/useSceneState.js';
import { sceneState, updateDiscreteState } from '../three/sceneState.js';

gsap.registerPlugin(ScrollTrigger);

const selectInsideSlice = (s) => ({
  activeStoryChapter: s.activeStoryChapter,
  activeFlavorIndex: s.activeFlavorIndex,
  activeSection: s.activeSection,
  preloaderDone: s.preloaderPhase === 'done',
});

function ChapterIcon({ id }) {
  if (id === 'bag') {
    return (
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9">
        <rect x="6" y="4" width="12" height="16" rx="2" />
        <path d="M6 8h12M6 16h12" />
      </svg>
    );
  }
  if (id === 'potato') {
    return (
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9">
        <path d="M12 4c4.5 0 8 3.2 7.5 8s-3.5 8-7.5 8-7.5-3.4-7.5-8S7.5 4 12 4Z" />
        <circle cx="9.5" cy="10" r="1" fill="currentColor" />
        <circle cx="14" cy="13.5" r="1" fill="currentColor" />
      </svg>
    );
  }
  if (id === 'crunch') {
    return (
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9">
        <ellipse cx="12" cy="12" rx="8" ry="6" transform="rotate(-18 12 12)" />
        <path d="M6.5 11.5c2 1.2 4 1.2 6 0s4-1.2 5.5 0" />
      </svg>
    );
  }
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9">
      <path d="M12 3v18M3 12h18M5.6 5.6l12.8 12.8M18.4 5.6 5.6 18.4" />
    </svg>
  );
}

export function InsideSection({
  onRegisterStoryRefs,
  lenisRef,
  reducedMotion = false,
}) {
  const { activeStoryChapter, activeFlavorIndex, activeSection, preloaderDone } =
    useSceneState(selectInsideSlice);

  const [focusedHotspot, setFocusedHotspot] = useState(null);
  const [inStoryViewport, setInStoryViewport] = useState(false);

  const sectionRef = useRef(null);
  const copyRef = useRef(null);
  const progressFillRef = useRef(null);
  const reticleRef = useRef(null);
  const hotspotElsRef = useRef([]);
  const pinTriggerRef = useRef(null);

  const flavor = FLAVORS[activeFlavorIndex] || FLAVORS[4];
  const chapter = STORY_CHAPTERS[activeStoryChapter] || STORY_CHAPTERS[0];

  const resolvedTitleLines = chapter.titleLines || flavor.lines;
  const resolvedDescription = chapter.description || flavor.tagline;

  useEffect(() => {
    onRegisterStoryRefs?.({
      reticle: reticleRef.current,
      hotspots: hotspotElsRef.current,
    });
  }, [onRegisterStoryRefs]);

  // Single Pinned GSAP ScrollTrigger over #section-inside (PSEUDOCODE.md)
  useEffect(() => {
    const el = sectionRef.current;
    if (!el || !preloaderDone) return undefined;

    const ctx = gsap.context(() => {
      // Sequenced Hero -> Story handoff so the active bag glides smoothly to Ch 01 without jump
      ScrollTrigger.create({
        trigger: el,
        start: 'top bottom',
        end: 'top top',
        scrub: true,
        onLeaveBack: () => {
          el.style.setProperty('--inside-enter', '0');
          el.style.setProperty('--inside-exit', '1');
          sceneState.heroHandoffProgress = 0;
          sceneState.heroWeight = 1;
          sceneState.insideWeight = 0;
          sceneState.insideProgress = 0;
          sceneState.stormWeight = 0;
          sceneState.creamMix = 0;
          setInStoryViewport(false);
          updateDiscreteState({
            activeSection: 'flavors',
            headerLight: false,
            activeStoryChapter: 0,
          });
        },
        onUpdate: (self) => {
          const p = self.progress;
          el.style.setProperty('--inside-exit', '1');
          const enterFade = Math.max(0, Math.min(1, (p - 0.36) / 0.44));
          el.style.setProperty('--inside-enter', enterFade.toFixed(3));

          sceneState.heroHandoffProgress = p;
          sceneState.heroWeight = Math.max(0, 1 - p / 0.46);
          sceneState.insideWeight = Math.max(0, Math.min(1, (p - 0.42) / 0.48));
          sceneState.stormWeight = 0;
          sceneState.creamMix = 0;

          if (p >= 0.45) {
            setInStoryViewport(true);
            if (sceneState.activeSection !== 'inside') {
              updateDiscreteState({ activeSection: 'inside', headerLight: false });
            }
          } else {
            setInStoryViewport(false);
            if (sceneState.activeSection !== 'flavors') {
              updateDiscreteState({ activeSection: 'flavors', headerLight: false });
            }
          }
        },
      });

      // Pinned 4-chapter ScrollTrigger timeline
      pinTriggerRef.current = ScrollTrigger.create({
        trigger: el,
        start: 'top top',
        end: reducedMotion ? '+=180%' : '+=300%',
        pin: true,
        refreshPriority: 1,
        scrub: reducedMotion ? false : 0.65,
        anticipatePin: 1,
        invalidateOnRefresh: true,
        onEnter: () => {
          el.style.setProperty('--inside-enter', '1');
          el.style.setProperty('--inside-exit', '1');
          sceneState.heroHandoffProgress = 1;
          sceneState.heroWeight = 0;
          sceneState.insideWeight = 1;
          sceneState.stormWeight = 0;
          sceneState.creamMix = 0;
          setInStoryViewport(true);
          updateDiscreteState({ activeSection: 'inside', headerLight: false });
        },
        onEnterBack: () => {
          el.style.setProperty('--inside-enter', '1');
          el.style.setProperty('--inside-exit', '1');
          sceneState.heroHandoffProgress = 1;
          sceneState.heroWeight = 0;
          sceneState.insideWeight = 1;
          sceneState.stormWeight = 0;
          sceneState.creamMix = 0;
          setInStoryViewport(true);
          updateDiscreteState({ activeSection: 'inside', headerLight: false });
        },
        onLeave: () => {
          setInStoryViewport(false);
        },
        onLeaveBack: () => {
          sceneState.insideProgress = 0;
        },
        onUpdate: (self) => {
          const p = self.progress;
          sceneState.insideProgress = p;
          sceneState.insideWeight = 1;
          sceneState.heroWeight = 0;

          if (progressFillRef.current) {
            progressFillRef.current.style.width = `${(p * 100).toFixed(1)}%`;
          }

          const nextCh = Math.min(3, Math.floor(p * 4));
          if (nextCh !== sceneState.activeStoryChapter) {
            updateDiscreteState({ activeStoryChapter: nextCh });
          }
        },
      });
    }, el);

    ScrollTrigger.refresh();
    if (pinTriggerRef.current?.isActive) {
      el.style.setProperty('--inside-enter', '1');
      el.style.setProperty('--inside-exit', '1');
    }

    return () => {
      pinTriggerRef.current = null;
      ctx.revert();
    };
  }, [preloaderDone, reducedMotion]);

  // Animate chapter copy entrance cleanly whenever chapter switches
  useEffect(() => {
    if (!copyRef.current || !preloaderDone) return;
    const targets = copyRef.current.querySelectorAll('.inside-anim');
    if (!targets.length) return;

    setFocusedHotspot(null);

    if (reducedMotion) {
      gsap.set(targets, { opacity: 1, y: 0 });
      return;
    }

    gsap.killTweensOf(targets);
    gsap.fromTo(
      targets,
      { opacity: 0, y: 18 },
      {
        opacity: 1,
        y: 0,
        duration: 0.5,
        stagger: 0.055,
        ease: 'power3.out',
      }
    );
  }, [activeStoryChapter, preloaderDone, reducedMotion]);

  const jumpToChapter = (chapterIndex) => {
    const st = pinTriggerRef.current;
    if (!st || !lenisRef?.current) return;
    // Target exact midpoint of each chapter slice [0..3]
    const targetProgress = (chapterIndex + 0.18) / 4;
    const scrollTarget = st.start + (st.end - st.start) * targetProgress;
    lenisRef.current.scrollTo(scrollTarget, { duration: 0.95 });
  };

  const showOverlayElements = preloaderDone && inStoryViewport && activeSection === 'inside';

  return (
    <>
      <section
        ref={sectionRef}
        id="section-inside"
        className="inside-section"
        aria-label="Inside Product Storytelling"
      >
        <div ref={copyRef} className="inside-copy">
          <div className="inside-progress-row">
            <span className="inside-step-badge">{chapter.code}</span>
            <div className="inside-progress-track" aria-hidden="true">
              <div ref={progressFillRef} className="inside-progress-fill" />
            </div>
            <span className="inside-step-total">04</span>
          </div>

          <div className="tech-label inside-eyebrow inside-anim">
            <span className="inside-eyebrow-rule" aria-hidden="true" />
            <span>{chapter.eyebrow}</span>
          </div>

          <h2 className="inside-title inside-anim">
            {resolvedTitleLines.map((line) => (
              <span key={`${chapter.id}-${line}`} className="inside-title-line">
                {line}
              </span>
            ))}
          </h2>

          <p className="inside-desc inside-anim">{resolvedDescription}</p>

          {/* Compact tappable hotspot pills on mobile viewports */}
          <div className="inside-mobile-hotspots" aria-label="Chapter highlights">
            {chapter.hotspots.map((hs) => {
              const detailText = hs.detail || flavor.ingredients.join(' · ');
              const isSelected = focusedHotspot === hs.id;
              return (
                <button
                  key={hs.id}
                  type="button"
                  className={`inside-mobile-pill ${isSelected ? 'is-focused' : ''}`}
                  onClick={() => setFocusedHotspot(isSelected ? null : hs.id)}
                >
                  {hs.label}
                  {isSelected ? ` — ${detailText}` : ''}
                </button>
              );
            })}
          </div>
        </div>

        {/* Central spacing cell reserved for the persistent WebGL 3D Story Bag */}
        <div aria-hidden="true" />

        {/* Right Vertical 4-Chapter Selector Rail */}
        <nav className="inside-rail" aria-label="Story chapters">
          {STORY_CHAPTERS.map((ch, idx) => {
            const isActive = idx === activeStoryChapter;
            return (
              <button
                key={ch.id}
                type="button"
                className={`inside-rail-item ${isActive ? 'is-active' : ''}`}
                onClick={() => jumpToChapter(idx)}
                aria-current={isActive ? 'step' : undefined}
                aria-label={`${ch.railTitle}: ${ch.railSub}`}
              >
                <span className="inside-rail-item__meta">
                  <span className="inside-rail-item__title">{ch.railTitle}</span>
                  <span className="inside-rail-item__sub">{ch.railSub}</span>
                </span>
                <span className="inside-rail-item__node" aria-hidden="true">
                  <ChapterIcon id={ch.id} />
                </span>
              </button>
            );
          })}
        </nav>
      </section>

      {/* Fixed 3D-Projected Reticle, Outlined Backdrop Digit & Hotspot Callouts */}
      <div
        className="inside-stage-overlay"
        style={{ display: preloaderDone ? 'block' : 'none' }}
        aria-hidden={!showOverlayElements}
      >
        <div
          className="inside-backdrop-digit"
          style={{ opacity: showOverlayElements ? 1 : 0 }}
          aria-hidden="true"
        >
          {activeStoryChapter + 1}
        </div>

        <div ref={reticleRef} className="inside-reticle" aria-hidden="true">
          <div className="inside-reticle__top">{chapter.reticleTop}</div>
          <div className="inside-reticle__sub">{chapter.reticleBottom}</div>
        </div>

        {chapter.hotspots.map((hs, idx) => {
          const detailText = hs.detail || flavor.ingredients.join(' · ');
          const isFocused = focusedHotspot === hs.id;
          return (
            <div
              key={`${chapter.id}-${hs.id}`}
              ref={(el) => {
                hotspotElsRef.current[idx] = el;
              }}
              className={`inside-hotspot inside-hotspot--${hs.side} ${
                isFocused ? 'is-focused' : ''
              }`}
              style={{ pointerEvents: showOverlayElements ? 'auto' : 'none' }}
            >
              <div className="inside-hotspot__dot" />
              <div className="inside-hotspot__line" />
              <button
                type="button"
                className="inside-hotspot__card"
                onClick={() => setFocusedHotspot(isFocused ? null : hs.id)}
              >
                <span className="inside-hotspot__label">{hs.label}</span>
                <span className="inside-hotspot__detail">{detailText}</span>
              </button>
            </div>
          );
        })}
      </div>
    </>
  );
}
