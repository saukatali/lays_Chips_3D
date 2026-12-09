import React from 'react';
import { FLAVORS } from '../data/flavors.js';
import { useSceneState } from '../hooks/useSceneState.js';
import { applyFlavorThemeCSS } from '../three/sceneState.js';

const selectStageSlice = (s) => ({
  activeFlavorIndex: s.activeFlavorIndex,
  preloaderDone: s.preloaderPhase === 'done',
});

export function HeroFoundationShell({ onReplayPreloader }) {
  const { activeFlavorIndex, preloaderDone } = useSceneState(selectStageSlice);
  const flavor = FLAVORS[activeFlavorIndex] || FLAVORS[4];

  const cycleFlavor = (dir) => {
    const next = (activeFlavorIndex + dir + FLAVORS.length) % FLAVORS.length;
    applyFlavorThemeCSS(next);
  };

  return (
    <main className="site-shell">
      <section
        id="section-flavors"
        className={`foundation-stage ${preloaderDone ? 'is-revealed' : ''}`}
        aria-label="Crunch Lab Foundation Stage"
      >
        <div className="foundation-stage__top">
          <div className="tech-label foundation-stage__hint">
            SHARED WEBGL CANVAS • CONCENTRIC SHADER • PHASE 1 FOUNDATION
          </div>
          <div className="foundation-stage__badge">
            <span className="foundation-stage__dot" aria-hidden="true" />
            <span>3D ENGINE ACTIVE</span>
          </div>
        </div>

        <div className="foundation-stage__bottom">
          <div className="foundation-stage__meta">
            <span className="tech-label">READY FOR PHASE 2</span>
            <p>
              Persistent Three.js scene, studio PMREM lighting, concentric ring
              shader, and Lenis scroll choreography initialized.
            </p>
          </div>

          <div className="foundation-stage__center">
            <h1 className="display-heading foundation-stage__title">
              {flavor.lines.map((line, i) => (
                <React.Fragment key={line}>
                  {line}
                  {i < flavor.lines.length - 1 && <br />}
                </React.Fragment>
              ))}
            </h1>
            <div className="foundation-stage__controls">
              <button
                type="button"
                className="btn-outline-pill"
                onClick={() => cycleFlavor(-1)}
                aria-label="Test previous flavor ring theme"
              >
                ← PREV RING
              </button>
              <button
                type="button"
                className="btn-outline-pill"
                onClick={onReplayPreloader}
              >
                ↻ REPLAY PRELOADER
              </button>
              <button
                type="button"
                className="btn-outline-pill"
                onClick={() => cycleFlavor(1)}
                aria-label="Test next flavor ring theme"
              >
                NEXT RING →
              </button>
            </div>
          </div>

          <div className="foundation-stage__counter">
            <span className="tech-label">ACTIVE FLAVOR</span>
            <span className="foundation-stage__num">{flavor.code}</span>
          </div>
        </div>
      </section>
    </main>
  );
}

