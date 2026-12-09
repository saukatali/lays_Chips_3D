import React, { useCallback, useEffect, useRef, useState } from 'react';
import { CornerCrosshairs } from './components/CornerCrosshairs.jsx';
import { Header } from './components/Header.jsx';
import { Preloader } from './components/Preloader.jsx';
import { CartPanel } from './components/CartPanel.jsx';
import { CheckoutModal } from './components/CheckoutModal.jsx';
import { WebGLFallback } from './components/WebGLFallback.jsx';
import { HeroSection } from './sections/HeroSection.jsx';
import { InsideSection } from './sections/InsideSection.jsx';
import { ChipStormSection } from './sections/ChipStormSection.jsx';
import { ShopSection } from './sections/ShopSection.jsx';
import { BuildPackSection } from './sections/BuildPackSection.jsx';
import { RackSection } from './sections/RackSection.jsx';
import { FaqSection } from './sections/FaqSection.jsx';
import { JoinSection } from './sections/JoinSection.jsx';
import { Footer } from './components/Footer.jsx';
import { useLenis } from './hooks/useLenis.js';
import { useMediaPreferences } from './hooks/useMediaQuery.js';
import { useSceneState } from './hooks/useSceneState.js';
import { DEFAULT_FLAVOR_INDEX } from './data/flavors.js';
import { Experience } from './three/Experience.js';
import { applyFlavorThemeCSS, updateDiscreteState } from './three/sceneState.js';
import { cleanupAllProductFlights } from './utils/productFlightAnimation.js';

const selectAppSlice = (s) => ({
  preloaderPhase: s.preloaderPhase,
  heroHudVisible: s.heroHudVisible,
  introCompleted: s.introCompleted,
  webglSupported: s.webglSupported,
  checkoutOpen: s.checkoutOpen,
  cartOpen: s.cartOpen,
  activeSection: s.activeSection,
});

export default function App() {
  const canvasHostRef = useRef(null);
  const experienceRef = useRef(null);
  const storyRefsRef = useRef(null);
  const [replayKey] = useState(0);

  const { reducedMotion, isCompactViewport } = useMediaPreferences();
  const {
    preloaderPhase,
    heroHudVisible,
    introCompleted,
    webglSupported,
    checkoutOpen,
    cartOpen,
    activeSection,
  } = useSceneState(selectAppSlice);
  const isLocked = !introCompleted && preloaderPhase !== 'done';
  const stageReady = introCompleted || heroHudVisible || preloaderPhase === 'done';
  const cartDrawerLock = cartOpen && (isCompactViewport || activeSection !== 'shop');

  const lenisRef = useLenis({ locked: isLocked, reducedMotion });

  // Pause background Lenis scroll safely while Checkout modal or overlay Cart drawer is open without resetting scrollY
  useEffect(() => {
    const lenis = lenisRef.current;
    if (!lenis) return;
    if (checkoutOpen || cartDrawerLock) {
      lenis.stop();
    } else if (!isLocked) {
      lenis.start();
    }
  }, [checkoutOpen, cartDrawerLock, isLocked, lenisRef]);

  useEffect(() => {
    applyFlavorThemeCSS(DEFAULT_FLAVOR_INDEX);

    const host = canvasHostRef.current;
    if (!host) return undefined;

    const exp = new Experience(host);
    experienceRef.current = exp;
    if (storyRefsRef.current) {
      exp.registerStoryRefs(storyRefsRef.current);
    }
    exp.init();

    return () => {
      cleanupAllProductFlights();
      exp.dispose();
      experienceRef.current = null;
    };
  }, []);

  const handleNavigate = useCallback(
    (sectionId) => {
      const lenis = lenisRef.current;
      if (!lenis) return;

      if (sectionId === 'flavors') {
        updateDiscreteState({ activeSection: 'flavors', headerLight: false });
        lenis.scrollTo(0, { duration: 1.05 });
        return;
      }

      if (sectionId === 'inside') {
        updateDiscreteState({ activeSection: 'inside', headerLight: false });
        const insideEl = document.getElementById('section-inside');
        if (insideEl) {
          const pinHost = insideEl.parentElement?.classList.contains('pin-spacer')
            ? insideEl.parentElement
            : insideEl;
          lenis.scrollTo(pinHost, { duration: 1.05 });
        }
        return;
      }

      if (sectionId === 'build') {
        const buildEl = document.getElementById('section-build-pack');
        if (buildEl) {
          updateDiscreteState({ activeSection: 'build', headerLight: false });
          lenis.scrollTo(buildEl, { duration: 1.1 });
        }
        return;
      }

      if (sectionId === 'range') {
        const rackEl = document.getElementById('section-rack');
        if (rackEl) {
          updateDiscreteState({ activeSection: 'range', headerLight: true });
          lenis.scrollTo(rackEl, { duration: 1.1 });
        }
        return;
      }

      // Remaining sections (Shop, Q&A, Join): scroll directly to section anchor
      const target = document.getElementById(`section-${sectionId}`);
      if (target) {
        updateDiscreteState({
          activeSection: sectionId,
          headerLight: sectionId === 'shop' || sectionId === 'qa',
        });
        lenis.scrollTo(target, { duration: 1.1 });
      }
    },
    [lenisRef]
  );

  const handleHeroBagClick = useCallback((clientX, clientY) => {
    experienceRef.current?.handleHeroClick(clientX, clientY);
  }, []);

  const handleRegisterStoryRefs = useCallback((refs) => {
    storyRefsRef.current = refs;
    experienceRef.current?.registerStoryRefs(refs);
  }, []);

  return (
    <>
      {/* Single Persistent WebGL Canvas */}
      <div ref={canvasHostRef} className="webgl-stage" aria-hidden="true" />

      {!webglSupported && <WebGLFallback />}

      <CornerCrosshairs />

      <Header
        onNavigate={handleNavigate}
        onFirstDibs={() => handleNavigate('join')}
      />

      <Preloader runKey={replayKey} reducedMotion={reducedMotion} />

      <main
        className="site-shell"
        style={{
          visibility: stageReady ? 'visible' : 'hidden',
          pointerEvents: stageReady ? 'auto' : 'none',
        }}
      >
        <HeroSection
          onBagClick={handleHeroBagClick}
          reducedMotion={reducedMotion}
        />

        <InsideSection
          onRegisterStoryRefs={handleRegisterStoryRefs}
          lenisRef={lenisRef}
          reducedMotion={reducedMotion}
        />

        <ChipStormSection reducedMotion={reducedMotion} />

        <ShopSection
          reducedMotion={reducedMotion}
          onViewPack={() => handleNavigate('build')}
        />

        <BuildPackSection reducedMotion={reducedMotion} />

        <RackSection reducedMotion={reducedMotion} />

        <FaqSection reducedMotion={reducedMotion} />

        <JoinSection reducedMotion={reducedMotion} />

        <Footer onNavigate={handleNavigate} />
      </main>

      <CartPanel
        reducedMotion={reducedMotion}
        isCompactViewport={isCompactViewport}
        onNavigate={handleNavigate}
      />

      <CheckoutModal reducedMotion={reducedMotion} />
    </>
  );
}
