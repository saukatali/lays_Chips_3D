import { useEffect, useState } from 'react';
import { sceneState, updateDiscreteState } from '../three/sceneState.js';

export function useMediaPreferences() {
  const [reducedMotion, setReducedMotion] = useState(() => {
    if (typeof window === 'undefined') return false;
    const matches = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    sceneState.isReducedMotion = matches;
    return matches;
  });

  const [isCompactViewport, setIsCompactViewport] = useState(() => {
    if (typeof window === 'undefined') return false;
    return window.matchMedia('(max-width: 1023px)').matches;
  });

  useEffect(() => {
    const mqMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const mqCompact = window.matchMedia('(max-width: 1023px)');

    const onMotionChange = () => {
      setReducedMotion(mqMotion.matches);
      updateDiscreteState({ isReducedMotion: mqMotion.matches });
    };

    const onCompactChange = () => {
      setIsCompactViewport(mqCompact.matches);
    };

    onMotionChange();
    onCompactChange();
    mqMotion.addEventListener('change', onMotionChange);
    mqCompact.addEventListener('change', onCompactChange);
    return () => {
      mqMotion.removeEventListener('change', onMotionChange);
      mqCompact.removeEventListener('change', onCompactChange);
    };
  }, []);

  return { reducedMotion, isCompactViewport };
}

