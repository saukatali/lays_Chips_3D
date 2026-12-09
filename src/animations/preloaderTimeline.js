import gsap from 'gsap';
import { sceneState, updateDiscreteState } from '../three/sceneState.js';

/**
 * Orchestrates the 4-stage (~3.6-3.8s) cinematic opening sequence on every fresh page load:
 * - Phase A (~0-0.9s): Dark crimson 3D potato chip environment + asset readiness (000% -> 100%)
 * - Phase B (~0.9-1.75s): Hero golden chip zoom & camera approach while outer chips clear
 * - Phase C (~1.75-2.8s): Bright yellow orb flash -> full-screen yellow + centered Lay's logo reveal
 * - Phase D (~2.8-3.7s): Continuous transition into crimson concentric rings + 9-bag Hero arc sweep
 *
 * When prefers-reduced-motion is active, the intro still plays all 4 stages using calm,
 * non-vestibular fades and gentle transitions instead of being skipped or blanked out.
 */
export function runPreloaderSequence({
  medallionEl,
  haloEl,
  chromeEl,
  overlayEl,
  onComplete,
}) {
  if (sceneState.introCompleted) {
    return () => {};
  }

  let cancelled = false;
  let timeline = null;
  let progressRaf = null;

  // Initialize deterministic Phase A opening pose
  sceneState.introCrimson = 1;
  sceneState.introCameraZ = 7.4;
  sceneState.outerChipsDisperse = 0;
  sceneState.heroChipZoom = 0;
  sceneState.heroChipFade = 1;
  sceneState.sunOrbGlow = 0;
  sceneState.yellowFlash = 0;
  sceneState.heroBagEnter = 0;
  sceneState.heroHandoffProgress = 0;

  updateDiscreteState({
    preloaderPhase: 'storm',
    heroHudVisible: false,
    loadPercent: 0,
  });

  const reduced = Boolean(sceneState.isReducedMotion);
  const startTime = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const minPhaseAMs = reduced ? 650 : 880;
  let visualProgress = 0;

  // Phase A: Time-based smooth counter (independent of display refresh rate) while assets settle
  const stepLoader = (now) => {
    if (cancelled || sceneState.introCompleted) return;

    const elapsedMs = (typeof now === 'number' ? now : Date.now()) - startTime;
    const minRamp = Math.min(100, (elapsedMs / minPhaseAMs) * 100);
    const assetCap = sceneState.preloaderRawProgress >= 1 ? 100 : Math.min(94, Math.max(sceneState.preloaderRawProgress * 100, minRamp));

    visualProgress = Math.min(assetCap, Math.max(visualProgress, minRamp));
    const rounded = Math.round(visualProgress);
    updateDiscreteState({ loadPercent: rounded });

    if (rounded >= 100 && sceneState.preloaderRawProgress >= 1) {
      startCinematicIntroTimeline();
      return;
    }

    progressRaf = requestAnimationFrame(stepLoader);
  };

  function startCinematicIntroTimeline() {
    if (cancelled || sceneState.introCompleted) return;

    const calm = Boolean(sceneState.isReducedMotion);
    updateDiscreteState({
      preloaderPhase: 'zoom',
      statusLabel: 'SEALING THE BAG',
    });

    timeline = gsap.timeline({
      onComplete: () => {
        if (cancelled) return;
        sceneState.introCrimson = 0;
        sceneState.introCameraZ = 7.2;
        sceneState.sunOrbGlow = 0;
        sceneState.yellowFlash = 0;
        sceneState.heroBagEnter = 1;
        updateDiscreteState({
          introCompleted: true,
          heroHudVisible: true,
          preloaderPhase: 'done',
          statusLabel: 'CRUNCH READY',
        });
        onComplete?.();
      },
    });

    // PHASE B: Outer chips clear & camera rushes smoothly toward hero chip
    const phaseBDur = calm ? 0.55 : 0.88;
    timeline.to(
      sceneState,
      {
        outerChipsDisperse: 1,
        heroChipZoom: calm ? 0.42 : 1,
        introCameraZ: calm ? 6.25 : 4.05,
        duration: phaseBDur,
        ease: calm ? 'sine.inOut' : 'power2.inOut',
      },
      0
    );

    // PHASE C: Golden orb blooms first & close-up chip dissolves INTO light before full yellow canvas
    const orbStart = calm ? 0.42 : 0.72;
    timeline.to(
      sceneState,
      {
        sunOrbGlow: 1,
        duration: 0.34,
        ease: 'power2.out',
      },
      orbStart
    );

    timeline.to(
      sceneState,
      {
        heroChipFade: 0,
        duration: 0.28,
        ease: 'power2.inOut',
      },
      orbStart + 0.06
    );

    if (chromeEl) {
      timeline.to(
        chromeEl,
        { opacity: 0, duration: 0.24, ease: 'power2.out' },
        orbStart + 0.14
      );
    }

    const logoPhaseTime = orbStart + 0.24;
    timeline.call(
      () => {
        if (!cancelled) {
          updateDiscreteState({ preloaderPhase: 'logo' });
        }
      },
      null,
      logoPhaseTime
    );

    timeline.to(
      sceneState,
      {
        yellowFlash: 1,
        duration: 0.38,
        ease: 'power2.out',
      },
      logoPhaseTime - 0.04
    );

    if (haloEl) {
      timeline.fromTo(
        haloEl,
        { opacity: 0, scale: calm ? 0.88 : 0.45 },
        { opacity: 0.86, scale: calm ? 1.05 : 1.15, duration: 0.46, ease: 'power2.out' },
        logoPhaseTime + 0.08
      );
    }

    if (medallionEl) {
      timeline.fromTo(
        medallionEl,
        { opacity: 0, scale: calm ? 0.94 : 0.68 },
        {
          opacity: 1,
          scale: 1,
          duration: 0.44,
          ease: calm ? 'power2.out' : 'back.out(1.35)',
        },
        logoPhaseTime + 0.1
      );
    }

    // Hold clean yellow + centered Lay's logo briefly for brand recognition
    const phaseDStart = logoPhaseTime + 0.88;

    // PHASE D: Coordinated sequence:
    // 1. Clear Lay's logo & dissolve yellow backdrop back into red concentric rings first
    if (medallionEl) {
      timeline.to(
        medallionEl,
        {
          opacity: 0,
          scale: calm ? 1.03 : 1.16,
          duration: 0.22,
          ease: 'power2.in',
        },
        phaseDStart
      );
    }

    if (haloEl) {
      timeline.to(
        haloEl,
        {
          opacity: 0,
          scale: calm ? 1.08 : 1.35,
          duration: 0.22,
          ease: 'power2.in',
        },
        phaseDStart
      );
    }

    timeline.to(
      sceneState,
      {
        yellowFlash: 0,
        sunOrbGlow: 0,
        duration: 0.42,
        ease: 'power2.out',
      },
      phaseDStart + 0.04
    );

    timeline.to(
      sceneState,
      {
        introCrimson: 0,
        introCameraZ: 7.2,
        duration: 0.56,
        ease: 'power2.out',
      },
      phaseDStart + 0.1
    );

    // 2. Reveal & sweep 9 packets only after Lay's logo has faded and yellow has recessed
    const bagRevealStart = phaseDStart + 0.34;
    timeline.call(
      () => {
        if (!cancelled) {
          updateDiscreteState({ preloaderPhase: 'reveal' });
        }
      },
      null,
      bagRevealStart
    );

    timeline.to(
      sceneState,
      {
        heroBagEnter: 1,
        duration: calm ? 0.45 : 0.78,
        ease: 'power3.out',
      },
      bagRevealStart
    );

    if (overlayEl) {
      timeline.to(
        overlayEl,
        { opacity: 0, duration: 0.28, ease: 'power2.out' },
        bagRevealStart
      );
    }

    // 3. Reveal header navigation, Hero HUD & flavor title once red rings & packets lead
    const hudRevealStart = phaseDStart + 0.56;
    timeline.call(
      () => {
        if (!cancelled) {
          updateDiscreteState({ heroHudVisible: true });
        }
      },
      null,
      hudRevealStart
    );
  }

  progressRaf = requestAnimationFrame(stepLoader);

  return () => {
    cancelled = true;
    if (progressRaf) cancelAnimationFrame(progressRaf);
    timeline?.kill();
  };
}
