import React, { useEffect, useRef, useState } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { useSceneState } from '../hooks/useSceneState.js';
import { sceneState, updateDiscreteState } from '../three/sceneState.js';

gsap.registerPlugin(ScrollTrigger);

const selectStormSlice = (s) => ({
  preloaderDone: s.preloaderPhase === 'done',
  headerLight: s.headerLight,
});

function smoothstep(edge0, edge1, x) {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

export function ChipStormSection({ reducedMotion = false }) {
  const { preloaderDone, headerLight } = useSceneState(selectStormSlice);
  const [stormActive, setStormActive] = useState(false);

  const sectionRef = useRef(null);
  const rateRef = useRef(null);

  useEffect(() => {
    const el = sectionRef.current;
    if (!el || !preloaderDone) return undefined;

    const ctx = gsap.context(() => {
      ScrollTrigger.create({
        trigger: el,
        start: 'top bottom',
        end: 'bottom bottom',
        refreshPriority: 0,
        scrub: true,
        invalidateOnRefresh: true,
        onLeaveBack: () => {
          const insideEl = document.getElementById('section-inside');
          insideEl?.style.setProperty('--inside-exit', '1');
          sceneState.stormWeight = 0;
          sceneState.stormProgress = 0;
          sceneState.insideWeight = 1;
          sceneState.creamMix = 0;
          setStormActive(false);
          updateDiscreteState({ headerLight: false, activeSection: 'inside' });
        },
        onUpdate: (self) => {
          const p = self.progress;
          sceneState.heroWeight = 0;
          sceneState.stormProgress = p;
          sceneState.stormWeight = smoothstep(0.0, 0.44, p);
          sceneState.insideWeight = Math.max(0, 1 - p * 2.5);

          // Fade Inside Ch 04 text & rail out smoothly BEFORE cream background rises
          const insideEl = document.getElementById('section-inside');
          if (insideEl) {
            insideEl.style.setProperty(
              '--inside-exit',
              String(Math.max(0, 1 - p * 3.1).toFixed(3))
            );
          }

          // Smooth red -> cream transition completing before Shop enters naturally
          const cream = smoothstep(0.28, 0.82, p);
          sceneState.creamMix = cream;

          const isNowLight = cream > 0.48;
          if (isNowLight !== sceneState.headerLight) {
            updateDiscreteState({ headerLight: isNowLight });
          }

          setStormActive(p > 0.08 && p < 0.94);

          if (rateRef.current) {
            const velBoost = reducedMotion
              ? 0
              : Math.min(24, Math.abs(sceneState.scrollVelocity) * 1.15);
            const chipsPerSec = 42.0 + Math.sin(p * Math.PI) * 26.4 + velBoost;
            rateRef.current.textContent = chipsPerSec.toFixed(1);
          }
        },
      });
    }, el);

    ScrollTrigger.refresh();

    return () => {
      ctx.revert();
    };
  }, [preloaderDone, reducedMotion]);

  return (
    <section
      ref={sectionRef}
      id="section-chip-storm"
      className="storm-section"
      aria-label="Cinematic Chip Storm Transition"
    >
      <div className="storm-sticky">
        <div
          className={`storm-hud ${stormActive ? 'is-visible' : ''} ${
            headerLight ? 'is-cream' : ''
          }`}
        >
          <span className="storm-hud__plus" aria-hidden="true">
            +
          </span>
          <span className="storm-hud__label">AIR DROP</span>
          <span ref={rateRef} className="storm-hud__rate">
            57.4
          </span>
          <span className="storm-hud__unit">CHIPS / SEC</span>
        </div>
      </div>
    </section>
  );
}
