import { useEffect, useState } from 'react';
import { sceneState, updateDiscreteState } from '../three/sceneState.js';

export function useMediaPreferences() {
  const [reducedMotion, setReducedMotion] = useState(() => {
    if (typeof window === 'undefined') return false;
    const matches = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    sceneState.isReducedMotion = matches;
    return matches;
  });

  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = () => {
      setReducedMotion(mq.matches);
      updateDiscreteState({ isReducedMotion: mq.matches });
    };

    onChange();
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  return { reducedMotion };
}

