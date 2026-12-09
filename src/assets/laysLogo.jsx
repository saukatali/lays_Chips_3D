import React from 'react';

/**
 * Crisp scalable Lay's Sun Medallion emblem matching reference header & burst reveal.
 */
export function LaysLogo({ className = '', label = "Lay's Crunch Lab" }) {
  return (
    <svg
      className={className}
      viewBox="0 0 120 120"
      role="img"
      aria-label={label}
      xmlns="http://www.w3.org/2000/svg"
    >
      <defs>
        <radialGradient id="laysSunGrad" cx="45%" cy="38%" r="60%">
          <stop offset="0%" stopColor="#FFF475" />
          <stop offset="55%" stopColor="#FFD21E" />
          <stop offset="100%" stopColor="#F2A900" />
        </radialGradient>
        <linearGradient id="laysRibbonGrad" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#E61A2E" />
          <stop offset="55%" stopColor="#C80F23" />
          <stop offset="100%" stopColor="#940818" />
        </linearGradient>
      </defs>

      {/* Subtle golden outer halo rings */}
      <circle cx="60" cy="60" r="57" fill="url(#laysSunGrad)" />
      <circle
        cx="60"
        cy="60"
        r="52"
        fill="none"
        stroke="rgba(255, 255, 255, 0.45)"
        strokeWidth="1.5"
      />
      <circle cx="60" cy="54" r="42" fill="#FFE65B" opacity="0.4" />

      {/* Classic Diagonal Red Ribbon Banner */}
      <path
        d="M12 52 C34 40, 86 38, 108 46 L104 74 C82 67, 36 69, 16 79 Z"
        fill="url(#laysRibbonGrad)"
        stroke="#FFFDF8"
        strokeWidth="2.4"
        strokeLinejoin="round"
      />

      {/* Lay's Wordmark */}
      <text
        x="60"
        y="65"
        textAnchor="middle"
        fill="#FFFDF8"
        fontFamily="var(--font-script), Georgia, serif"
        fontSize="26"
        fontWeight="700"
        fontStyle="italic"
        letterSpacing="-0.5"
        transform="rotate(-5 60 60)"
      >
        Lay&apos;s
      </text>
    </svg>
  );
}

