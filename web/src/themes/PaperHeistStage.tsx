import React from "react";
import { motion } from "motion/react";
import type { ChainSeekGameController } from "../types/theme";

interface PaperHeistStageProps {
  game: ChainSeekGameController;
  reducedMotion: boolean;
  variant?: "hero" | "compact";
}

export const PaperHeistStage: React.FC<PaperHeistStageProps> = ({
  game,
  reducedMotion,
  variant = "hero",
}) => {
  const { round, pulses } = game;
  const winningIdx = round.winningChainIdx;

  return (
    <div
      className={`hero-stage hero-stage--heist ${variant === "compact" ? "hero-stage--compact" : ""}`}
      aria-hidden="true"
    >
      <svg
        viewBox="0 0 1440 900"
        preserveAspectRatio="xMidYMid slice"
        className="hero-stage__svg"
      >
        <defs>
          <filter id="heist-hero-pencil" x="-6%" y="-6%" width="112%" height="112%">
            <feTurbulence type="fractalNoise" baseFrequency="0.025" numOctaves="2" result="noise" />
            <feDisplacementMap in="SourceGraphic" in2="noise" scale="1.8" xChannelSelector="R" yChannelSelector="G" />
          </filter>
          <pattern id="bp-hero-minor" width="28" height="28" patternUnits="userSpaceOnUse">
            <path d="M 28 0 L 0 0 0 28" fill="none" stroke="rgba(186,230,253,0.065)" strokeWidth="0.7" />
          </pattern>
          <pattern id="bp-hero-major" width="140" height="140" patternUnits="userSpaceOnUse">
            <rect width="140" height="140" fill="url(#bp-hero-minor)" />
            <path d="M 140 0 L 0 0 0 140" fill="none" stroke="rgba(186,230,253,0.14)" strokeWidth="1" />
          </pattern>
          <radialGradient id="bp-hero-glow" cx="72%" cy="46%" r="52%">
            <stop offset="0%" stopColor="#173d72" stopOpacity="0.92" />
            <stop offset="55%" stopColor="#0b1f3d" stopOpacity="0.96" />
            <stop offset="100%" stopColor="#071326" stopOpacity="1" />
          </radialGradient>
        </defs>

        {/* Deep blueprint base + architectural grid */}
        <rect width="1440" height="900" fill="url(#bp-hero-glow)" />
        <rect width="1440" height="900" fill="url(#bp-hero-major)" />

        {/* Architectural drafting registration marks & schematic border */}
        <g stroke="rgba(186,230,253,0.18)" fill="none" strokeWidth="1">
          <rect x="34" y="34" width="1372" height="832" strokeDasharray="10 6" />
          <line x1="720" y1="34" x2="720" y2="54" />
          <line x1="720" y1="846" x2="720" y2="866" />
          <line x1="34" y1="450" x2="54" y2="450" />
          <line x1="1386" y1="450" x2="1406" y2="450" />
        </g>

        {/* Right-side architectural vault dial & heist schematic */}
        <g transform="translate(1040, 395)">
          {/* Large compass drafting rings */}
          <circle cx="0" cy="0" r="295" fill="none" stroke="rgba(186,230,253,0.12)" strokeWidth="1" strokeDasharray="6 8" />
          <circle cx="0" cy="0" r="230" fill="none" stroke="rgba(186,230,253,0.18)" strokeWidth="1.2" />
          <circle cx="0" cy="0" r="162" fill="none" stroke="rgba(244,211,94,0.22)" strokeWidth="1.2" strokeDasharray="3 7" />

          {/* Drafting crosshairs & callout lines */}
          <line x1="-320" y1="0" x2="320" y2="0" stroke="rgba(186,230,253,0.1)" strokeWidth="1" />
          <line x1="0" y1="-320" x2="0" y2="320" stroke="rgba(186,230,253,0.1)" strokeWidth="1" />

          {/* Hand-drawn vault mechanism */}
          <g filter="url(#heist-hero-pencil)">
            {/* Vault door outer casing */}
            <circle cx="0" cy="0" r="122" fill="rgba(9, 25, 49, 0.72)" stroke="#e0f2fe" strokeWidth="2.2" strokeOpacity="0.72" />
            <circle cx="0" cy="0" r="98" fill="none" stroke="rgba(186,230,253,0.42)" strokeWidth="1.3" />

            {/* Slowly rotating vault combination wheel */}
            <motion.g
              animate={reducedMotion ? undefined : { rotate: 360 }}
              transition={{ duration: 85, repeat: Infinity, ease: "linear" }}
              style={{ transformOrigin: "0px 0px" }}
            >
              <circle cx="0" cy="0" r="52" fill="none" stroke="#f4d35e" strokeWidth="1.8" strokeOpacity="0.82" />
              <line x1="-68" y1="0" x2="68" y2="0" stroke="#e0f2fe" strokeWidth="2" strokeOpacity="0.75" />
              <line x1="0" y1="-68" x2="0" y2="68" stroke="#e0f2fe" strokeWidth="2" strokeOpacity="0.75" />
              <line x1="-48" y1="-48" x2="48" y2="48" stroke="rgba(186,230,253,0.45)" strokeWidth="1.2" />
              <line x1="48" y1="-48" x2="-48" y2="48" stroke="rgba(186,230,253,0.45)" strokeWidth="1.2" />
              <circle cx="0" cy="0" r="13" fill="#0d2547" stroke="#f4d35e" strokeWidth="2" />
            </motion.g>

            {/* Target Vault 01 (Base Sepolia) callout node */}
            <g transform="translate(-210, 170)">
              <rect
                x="-76"
                y="-34"
                width="152"
                height="68"
                rx="4"
                fill="rgba(9, 24, 46, 0.76)"
                stroke={winningIdx === 0 ? "#f4d35e" : "rgba(186,230,253,0.5)"}
                strokeWidth="1.6"
              />
              <text x="0" y="-6" textAnchor="middle" fill="#e0f2fe" fontSize="11" fontFamily="'JetBrains Mono', monospace">
                VAULT 01 · BASE
              </text>
              <text x="0" y="14" textAnchor="middle" fill="rgba(186,230,253,0.68)" fontSize="9.5" fontFamily="'JetBrains Mono', monospace">
                CHAIN 84532
              </text>
            </g>

            {/* Target Vault 02 (Ethereum Sepolia) callout node */}
            <g transform="translate(180, -175)">
              <rect
                x="-82"
                y="-34"
                width="164"
                height="68"
                rx="4"
                fill="rgba(9, 24, 46, 0.76)"
                stroke={winningIdx === 1 ? "#f4d35e" : "rgba(186,230,253,0.5)"}
                strokeWidth="1.6"
              />
              <text x="0" y="-6" textAnchor="middle" fill="#e0f2fe" fontSize="11" fontFamily="'JetBrains Mono', monospace">
                VAULT 02 · SEPOLIA
              </text>
              <text x="0" y="14" textAnchor="middle" fill="rgba(186,230,253,0.68)" fontSize="9.5" fontFamily="'JetBrains Mono', monospace">
                CHAIN 11155111
              </text>
            </g>

            {/* Dashed heist trajectory from Lasna center wheel to Vault 01 & Vault 02 */}
            <motion.path
              key={`trail-${pulses.closeSeq}`}
              d="M 0 0 C -95 45, -165 95, -210 135"
              fill="none"
              stroke="#e53935"
              strokeWidth="2.8"
              strokeDasharray="8 9"
              strokeLinecap="round"
              initial={reducedMotion ? { pathLength: 1 } : { pathLength: 0 }}
              animate={{ pathLength: 1 }}
              transition={{ duration: 1.5, ease: "easeInOut" }}
            />
            <path
              d="M 0 0 C 85 -55, 130 -100, 180 -140"
              fill="none"
              stroke="rgba(244,211,94,0.55)"
              strokeWidth="1.8"
              strokeDasharray="5 8"
            />

            {/* Crimson Wax-Sealed ZK Envelope Stamp (upper-left of dial so fully unobstructed) */}
            <g transform="translate(-185, -145) rotate(-8)">
              <rect x="-44" y="-26" width="88" height="52" rx="3" fill="#f7f1e1" stroke="#1e3a8a" strokeWidth="1.8" fillOpacity="0.92" />
              <polyline points="-44,-26 0,4 44,-26" fill="none" stroke="#1e3a8a" strokeWidth="1.6" />
              <circle cx="0" cy="4" r="13" fill="#d92d20" stroke="#7f1d1d" strokeWidth="1.5" />
              <text x="0" y="8" textAnchor="middle" fill="#fffaf5" fontSize="9.5" fontWeight="700" fontFamily="'JetBrains Mono', monospace">
                ZK
              </text>
            </g>
          </g>

          {/* Subtle Blueprint Sheet Annotation */}
          <text
            x="-230"
            y="-250"
            fill="rgba(186,230,253,0.45)"
            fontSize="11"
            fontFamily="'JetBrains Mono', monospace"
            letterSpacing="2"
          >
            SHEET 02 // LASNA ORACLE SCHEMATIC · 5318007
          </text>
        </g>
      </svg>
    </div>
  );
};
