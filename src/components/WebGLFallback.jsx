import React from 'react';
import { LaysLogo } from '../assets/laysLogo.jsx';

export function WebGLFallback() {
  return (
    <div className="webgl-fallback" role="alert">
      <div className="webgl-fallback__card">
        <LaysLogo className="site-header__brand-logo" />
        <h1>3D Hardware Acceleration Unavailable</h1>
        <p>
          Lay&apos;s Crunch Lab requires WebGL to render the interactive 3D chip
          experience. Enable hardware acceleration or open in a modern browser
          such as Chrome, Edge, or Safari.
        </p>
      </div>
    </div>
  );
}

