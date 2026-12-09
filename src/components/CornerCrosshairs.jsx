import React from 'react';
import { useSceneState } from '../hooks/useSceneState.js';

const selectCrosshairSlice = (s) => ({
  isLight: s.headerLight,
  hideForLogo: s.preloaderPhase === 'logo',
});

export function CornerCrosshairs() {
  const { isLight, hideForLogo } = useSceneState(selectCrosshairSlice);

  return (
    <div
      className={`corner-crosshairs ${isLight ? 'is-light' : ''} ${
        hideForLogo ? 'is-hidden' : ''
      }`}
      aria-hidden="true"
    >
      <span className="crosshair crosshair--tl" />
      <span className="crosshair crosshair--tr" />
      <span className="crosshair crosshair--bl" />
      <span className="crosshair crosshair--br" />
    </div>
  );
}

