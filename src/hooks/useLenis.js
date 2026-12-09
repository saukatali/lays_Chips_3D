import { useEffect, useRef } from 'react';
import Lenis from 'lenis';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { sceneState } from '../three/sceneState.js';

gsap.registerPlugin(ScrollTrigger);

/**
 * Configures Lenis smooth scroll synchronized with GSAP's RAF ticker and
 * ScrollTrigger. Remains paused while the cinematic preloader is active.
 */
export function useLenis({ locked, reducedMotion }) {
  const lenisRef = useRef(null);

  useEffect(() => {
    const lenis = new Lenis({
      duration: reducedMotion ? 0 : 1.15,
      easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
      smoothWheel: !reducedMotion,
      touchMultiplier: 1.3,
    });

    lenisRef.current = lenis;

    const onScroll = ({ scroll, limit, velocity }) => {
      sceneState.scrollY = scroll;
      sceneState.scrollProgress = limit > 0 ? scroll / limit : 0;
      sceneState.scrollVelocity = velocity;
      ScrollTrigger.update();
    };

    lenis.on('scroll', onScroll);

    const tick = (time) => {
      lenis.raf(time * 1000);
    };

    gsap.ticker.add(tick);
    gsap.ticker.lagSmoothing(0);

    if (locked) {
      lenis.stop();
    }

    return () => {
      gsap.ticker.remove(tick);
      lenis.off('scroll', onScroll);
      lenis.destroy();
      lenisRef.current = null;
    };
  }, [reducedMotion]);

  useEffect(() => {
    const lenis = lenisRef.current;
    if (!lenis) return;

    if (locked) {
      lenis.stop();
      document.documentElement.classList.add('is-locked');
    } else {
      document.documentElement.classList.remove('is-locked');
      lenis.start();
    }
  }, [locked]);

  return lenisRef;
}

