import React, { useEffect, useRef } from 'react';
import gsap from 'gsap';
import { LaysLogo } from '../assets/laysLogo.jsx';
import { useSceneState } from '../hooks/useSceneState.js';
import { runPreloaderSequence } from '../animations/preloaderTimeline.js';
import { sceneState, updateDiscreteState } from '../three/sceneState.js';

const selectPreloaderSlice = (s) => ({
  loadPercent: s.loadPercent,
  statusLabel: s.statusLabel,
  preloaderPhase: s.preloaderPhase,
  introCompleted: s.introCompleted,
});

export function Preloader({ runKey = 0, reducedMotion = false, onReveal }) {
  const { loadPercent, statusLabel, preloaderPhase, introCompleted } =
    useSceneState(selectPreloaderSlice);

  const overlayRef = useRef(null);
  const chromeRef = useRef(null);
  const medallionRef = useRef(null);
  const haloRef = useRef(null);
  const cleanupRef = useRef(null);

  useEffect(() => {
    if (introCompleted || preloaderPhase === 'done') return undefined;

    if (overlayRef.current) {
      gsap.set(overlayRef.current, { opacity: 1 });
    }
    if (chromeRef.current) {
      gsap.set(chromeRef.current, { opacity: 1 });
    }
    gsap.set(
      [medallionRef.current, haloRef.current].filter(Boolean),
      { clearProps: 'transform,opacity' }
    );

    cleanupRef.current = runPreloaderSequence({
      medallionEl: medallionRef.current,
      haloEl: haloRef.current,
      chromeEl: chromeRef.current,
      overlayEl: overlayRef.current,
      onComplete: () => {
        onReveal?.();
      },
    });

    return () => {
      cleanupRef.current?.();
      cleanupRef.current = null;
    };
  }, [runKey, introCompleted]);

  const handleSkip = () => {
    cleanupRef.current?.();
    cleanupRef.current = null;
    sceneState.introCrimson = 0;
    sceneState.introCameraZ = 7.2;
    sceneState.outerChipsDisperse = 1;
    sceneState.heroChipFade = 0;
    sceneState.sunOrbGlow = 0;
    sceneState.yellowFlash = 0;
    sceneState.heroBagEnter = 1;
    updateDiscreteState({
      introCompleted: true,
      heroHudVisible: true,
      loadPercent: 100,
      preloaderPhase: 'done',
      statusLabel: 'CRUNCH READY',
    });
    onReveal?.();
  };

  if (introCompleted || preloaderPhase === 'done') {
    return null;
  }

  const formattedPercent = String(Math.min(100, Math.max(0, loadPercent))).padStart(3, '0');
  const isRevealPhase = preloaderPhase === 'reveal';
  const showVignette =
    preloaderPhase === 'loading' ||
    preloaderPhase === 'storm' ||
    preloaderPhase === 'zoom';

  return (
    <div
      ref={overlayRef}
      className={`preloader ${showVignette ? 'is-vignette' : ''} ${
        isRevealPhase ? 'is-releasing' : ''
      }`}
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={loadPercent}
      aria-label="Loading Lay's Crunch Lab experience"
    >
      <div className="preloader__top">
        {!isRevealPhase && (
          <button type="button" className="preloader__skip" onClick={handleSkip}>
            <span>SKIP INTRO</span>
            <span aria-hidden="true">→</span>
          </button>
        )}
      </div>

      <div className="preloader__center">
        <div ref={haloRef} className="preloader__logo-halo" aria-hidden="true" />
        <div ref={medallionRef} className="preloader__medallion">
          <LaysLogo />
        </div>
      </div>

      <div ref={chromeRef} className="preloader__bottom">
        <div className="preloader__status">
          <span className="preloader__status-plus" aria-hidden="true">
            +
          </span>
          <span>{statusLabel}</span>
        </div>

        <div className="preloader__counter-wrap">
          <div className="preloader__counter">
            {formattedPercent}
            <span className="preloader__counter-pct">%</span>
          </div>
        </div>
      </div>
    </div>
  );
}
