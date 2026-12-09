import { useEffect, useState } from 'react';
import { sceneState, subscribeSceneState } from '../three/sceneState.js';

export function useSceneState(selector) {
  const [slice, setSlice] = useState(() => selector(sceneState));

  useEffect(() => {
    const sync = (nextState) => {
      const nextSlice = selector(nextState);
      setSlice((prev) => {
        if (Object.is(prev, nextSlice)) return prev;
        if (
          typeof prev === 'object' &&
          prev !== null &&
          typeof nextSlice === 'object' &&
          nextSlice !== null
        ) {
          const keysA = Object.keys(prev);
          const keysB = Object.keys(nextSlice);
          if (
            keysA.length === keysB.length &&
            keysA.every((k) => Object.is(prev[k], nextSlice[k]))
          ) {
            return prev;
          }
        }
        return nextSlice;
      });
    };

    sync(sceneState);
    return subscribeSceneState(sync);
  }, [selector]);

  return slice;
}

