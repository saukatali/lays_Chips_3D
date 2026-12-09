import React from 'react';

/**
 * Vector flavor ingredient accent peeking out from behind each 3D bag on the Wall
 * (potato, red onion, BBQ skewer, vinegar bottle, chilies, cheddar wedge, etc.),
 * sliding outward smoothly on card hover/selection.
 */
export function ShopFlavorGarnish({ flavorId }) {
  switch (flavorId) {
    case 'classic':
      return (
        <svg className="shop-garnish__svg" viewBox="0 0 80 100" aria-hidden="true">
          <defs>
            <radialGradient id="potG" cx="38%" cy="32%" r="68%">
              <stop offset="0%" stopColor="#e8c28a" />
              <stop offset="65%" stopColor="#bd8547" />
              <stop offset="100%" stopColor="#7f5120" />
            </radialGradient>
          </defs>
          <ellipse cx="42" cy="52" rx="28" ry="38" transform="rotate(-12 42 52)" fill="url(#potG)" />
          <circle cx="32" cy="40" r="2.2" fill="#6b4118" opacity="0.55" />
          <circle cx="52" cy="60" r="1.8" fill="#6b4118" opacity="0.55" />
          <circle cx="44" cy="70" r="2" fill="#6b4118" opacity="0.45" />
        </svg>
      );

    case 'sour-cream-onion':
      return (
        <svg className="shop-garnish__svg" viewBox="0 0 80 100" aria-hidden="true">
          <defs>
            <radialGradient id="oniG" cx="36%" cy="34%" r="66%">
              <stop offset="0%" stopColor="#ec4899" />
              <stop offset="58%" stopColor="#b91c5c" />
              <stop offset="100%" stopColor="#5e0d2e" />
            </radialGradient>
          </defs>
          <path d="M40 10 L45 24 L35 24 Z" fill="#86efac" />
          <circle cx="40" cy="54" r="30" fill="url(#oniG)" />
          <path d="M28 32 Q40 54 28 76" fill="none" stroke="rgba(255,255,255,0.22)" strokeWidth="2.5" />
          <path d="M46 28 Q56 54 46 80" fill="none" stroke="rgba(255,255,255,0.16)" strokeWidth="2" />
        </svg>
      );

    case 'barbecue':
      return (
        <svg className="shop-garnish__svg" viewBox="0 0 80 100" aria-hidden="true">
          <line x1="22" y1="88" x2="58" y2="12" stroke="#d6b48a" strokeWidth="3.5" strokeLinecap="round" />
          <rect x="26" y="54" width="22" height="15" rx="4" transform="rotate(-24 37 61)" fill="#dc2626" />
          <rect x="33" y="38" width="22" height="15" rx="4" transform="rotate(-24 44 45)" fill="#16a34a" />
          <rect x="40" y="22" width="22" height="15" rx="4" transform="rotate(-24 51 29)" fill="#f59e0b" />
        </svg>
      );

    case 'salt-vinegar':
      return (
        <svg className="shop-garnish__svg" viewBox="0 0 80 100" aria-hidden="true">
          <rect x="29" y="14" width="18" height="12" rx="3" fill="#b45309" />
          <rect x="24" y="28" width="28" height="58" rx="7" fill="#e2e8f0" stroke="#94a3b8" strokeWidth="2" />
          <rect x="27" y="42" width="22" height="32" rx="3" fill="#f59e0b" opacity="0.72" />
          <polygon points="56,74 63,68 68,76 60,82" fill="#ffffff" opacity="0.9" />
          <polygon points="48,84 54,80 57,86 51,90" fill="#ffffff" opacity="0.82" />
        </svg>
      );

    case 'flamin-hot':
      return (
        <svg className="shop-garnish__svg" viewBox="0 0 80 100" aria-hidden="true">
          <path d="M52 24 Q64 42 56 76 Q45 58 40 30 Z" fill="#dc2626" />
          <path d="M36 32 Q50 54 44 88 Q28 70 24 38 Z" fill="#ef4444" />
          <path d="M24 34 Q28 22 36 22" fill="none" stroke="#15803d" strokeWidth="4" strokeLinecap="round" />
          <path d="M40 26 Q44 16 52 16" fill="none" stroke="#166534" strokeWidth="4" strokeLinecap="round" />
        </svg>
      );

    case 'cheddar-sour-cream':
      return (
        <svg className="shop-garnish__svg" viewBox="0 0 80 100" aria-hidden="true">
          <polygon points="18,68 68,48 56,84 18,78" fill="#ea580c" />
          <polygon points="18,68 58,28 68,48" fill="#fb923c" />
          <circle cx="38" cy="68" r="4" fill="#c2410c" opacity="0.65" />
          <circle cx="52" cy="60" r="3" fill="#c2410c" opacity="0.65" />
        </svg>
      );

    case 'all-dressed':
      return (
        <svg className="shop-garnish__svg" viewBox="0 0 80 100" aria-hidden="true">
          <circle cx="42" cy="54" r="24" fill="#9f1239" />
          <circle cx="42" cy="54" r="16" fill="#be123c" />
          <circle cx="36" cy="48" r="5" fill="rgba(255,255,255,0.28)" />
          <circle cx="56" cy="30" r="5" fill="#facc15" />
        </svg>
      );

    case 'sweet-southern-heat':
      return (
        <svg className="shop-garnish__svg" viewBox="0 0 80 100" aria-hidden="true">
          <path d="M44 26 Q62 46 52 82 Q36 66 32 34 Z" fill="#b91c1c" />
          <path d="M32 32 Q36 18 44 18" fill="none" stroke="#15803d" strokeWidth="4" strokeLinecap="round" />
          <circle cx="54" cy="76" r="11" fill="#fef3c7" stroke="#d97706" strokeWidth="1.5" />
        </svg>
      );

    default:
      // bacon-grilled-cheese
      return (
        <svg className="shop-garnish__svg" viewBox="0 0 80 100" aria-hidden="true">
          <path
            d="M28 20 Q42 34 32 50 Q22 66 36 86 L50 82 Q38 66 48 50 Q58 34 42 16 Z"
            fill="#991b1b"
          />
          <path
            d="M34 22 Q46 34 38 50 Q30 66 42 82"
            fill="none"
            stroke="#fecaca"
            strokeWidth="3.5"
            strokeLinecap="round"
          />
          <polygon points="44,58 68,52 62,76 42,74" fill="#fbbf24" />
        </svg>
      );
  }
}

