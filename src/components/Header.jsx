import React, { useCallback, useEffect, useState } from 'react';
import { LaysLogo } from '../assets/laysLogo.jsx';
import { NAV_ITEMS } from '../data/navigation.js';
import { FLAVORS } from '../data/flavors.js';
import { computeCartSummary } from '../../shared/catalogPricing.js';
import { useSceneState } from '../hooks/useSceneState.js';
import { setCartOpen } from '../services/cartActions.js';
import { updateDiscreteState } from '../three/sceneState.js';

const selectHeaderSlice = (s) => ({
  activeSection: s.activeSection,
  soundEnabled: s.soundEnabled,
  cartItems: s.cartItems,
  cartOpen: s.cartOpen,
  lastPackLanded: s.lastPackLanded,
  headerReady: s.heroHudVisible || s.preloaderPhase === 'done' || s.introCompleted,
  headerLight: s.headerLight,
});

export function Header({ onNavigate, onFirstDibs, lightTheme }) {
  const {
    activeSection,
    soundEnabled,
    cartItems,
    cartOpen,
    lastPackLanded,
    headerReady,
    headerLight,
  } = useSceneState(selectHeaderSlice);
  const isLight = lightTheme ?? headerLight;

  const [pulsingBadge, setPulsingBadge] = useState(false);

  const cartSummary = computeCartSummary(cartItems);
  const totalCartCount = cartSummary.totalItemCount;

  // Show up to 3 flavor color swatches in the header basket indicator
  const dotColors = [];
  for (const item of cartSummary.items) {
    for (const fId of item.flavorIds) {
      if (dotColors.length >= 3) break;
      const fl = FLAVORS.find((f) => f.id === fId);
      if (fl && !dotColors.some((d) => d.id === fl.id)) {
        dotColors.push({ id: fl.id, color: fl.color });
      }
    }
    if (dotColors.length >= 3) break;
  }

  useEffect(() => {
    if (!lastPackLanded || lastPackLanded.arrivedInSlot !== false) return undefined;
    setPulsingBadge(true);
    const id = window.setTimeout(() => setPulsingBadge(false), 520);
    return () => window.clearTimeout(id);
  }, [lastPackLanded]);

  const toggleSound = useCallback(() => {
    const next = !soundEnabled;
    updateDiscreteState({ soundEnabled: next });

    // Subtle tactile Web Audio click confirmation when enabling sound
    if (next && typeof window !== 'undefined') {
      try {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (AudioCtx) {
          const ctx = new AudioCtx();
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(520, ctx.currentTime);
          osc.frequency.exponentialRampToValueAtTime(780, ctx.currentTime + 0.08);
          gain.gain.setValueAtTime(0.05, ctx.currentTime);
          gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.09);
          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start();
          osc.stop(ctx.currentTime + 0.1);
          setTimeout(() => ctx.close(), 150);
        }
      } catch {
        // Ignore audio policy errors
      }
    }
  }, [soundEnabled]);

  return (
    <header
      className={`site-header ${headerReady ? 'is-visible' : ''} ${
        isLight ? 'is-light' : ''
      }`}
      aria-hidden={!headerReady}
    >
      <a
        href="#section-flavors"
        className="site-header__brand"
        onClick={(e) => {
          e.preventDefault();
          onNavigate?.('flavors');
        }}
      >
        <LaysLogo className="site-header__brand-logo" />
        <span className="site-header__brand-text">CRUNCH LAB</span>
      </a>

      <nav className="site-header__nav" aria-label="Primary sections">
        {NAV_ITEMS.map((item) => (
          <button
            key={item.id}
            type="button"
            className={`nav-pill-btn ${activeSection === item.id ? 'is-active' : ''}`}
            onClick={() => onNavigate?.(item.id)}
            aria-current={activeSection === item.id ? 'page' : undefined}
          >
            {item.label}
          </button>
        ))}
      </nav>

      <div className="site-header__actions">
        <button
          type="button"
          className={`pill-control ${soundEnabled ? 'is-sound-on' : ''}`}
          onClick={toggleSound}
          aria-pressed={soundEnabled}
          aria-label={soundEnabled ? 'Mute sound effects' : 'Enable sound effects'}
        >
          <span className="eq-bars" aria-hidden="true">
            <span />
            <span />
            <span />
            <span />
          </span>
          <span className="pill-control__label">{soundEnabled ? 'ON' : 'OFF'}</span>
        </button>

        <button
          type="button"
          className={`pill-control ${pulsingBadge ? 'is-pack-landing' : ''} ${
            cartOpen ? 'is-cart-open' : ''
          }`}
          data-header-pack-pill="true"
          onClick={() => setCartOpen(!cartOpen, { fromUserClose: cartOpen })}
          aria-expanded={cartOpen}
          aria-label={`Shopping Cart: ${totalCartCount} item${totalCartCount === 1 ? '' : 's'}`}
        >
          <svg
            width="14"
            height="14"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.9"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M5 10h14l-1.4 9H6.4L5 10Z" />
            <path d="M9 10V6a3 3 0 0 1 6 0v4" />
          </svg>
          <span className="basket-dots" aria-hidden="true">
            {[0, 1, 2].map((idx) => {
              const dot = dotColors[idx] || null;
              return (
                <span
                  key={idx}
                  data-header-pack-slot={idx}
                  className={`basket-dot ${dot ? 'is-filled' : ''} ${
                    pulsingBadge && idx === Math.min(2, Math.max(0, dotColors.length - 1))
                      ? 'is-landing-pulse'
                      : ''
                  }`}
                  style={dot ? { backgroundColor: dot.color } : undefined}
                />
              );
            })}
          </span>
          <span className="pill-control__count" aria-hidden="true">
            {totalCartCount}
          </span>
        </button>

        <button
          type="button"
          className="btn-first-dibs"
          onClick={() => (onFirstDibs ? onFirstDibs() : onNavigate?.('join'))}
        >
          First dibs
        </button>
      </div>
    </header>
  );
}

