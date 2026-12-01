import React, { useId } from "react";
import type { ThemeId } from "../types/theme";

export interface ChainSeekLogoProps {
  theme: ThemeId;
  size?: number;
  className?: string;
  decorative?: boolean;
  /** Compact mode simplifies rings/offsets for tiny sizes (auto-enabled when size <= 20). */
  compact?: boolean;
}

/**
 * Shared geometric mark primitives in a 64x64 viewBox:
 * Two thick rounded-cap arcs forming a broken "C" (split on the left, open on the right)
 * with the hidden treasure dot tucked slightly inside the right-side opening.
 */
export const LOGO_UPPER_ARC =
  "M 14.1 24.5 A 18.5 21.8 0 0 1 42.6 14.6 Q 45.2 16.9 45.2 19.8 L 45.2 21.8";
export const LOGO_LOWER_ARC =
  "M 14.1 39.5 A 18.5 21.8 0 0 0 42.6 49.4 Q 45.2 47.1 45.2 44.2 L 45.2 42.2";
export const LOGO_DOT_CX = 42.8;
export const LOGO_DOT_CY = 32;
export const LOGO_STROKE_WIDTH = 8.4;

export const ChainSeekLogo: React.FC<ChainSeekLogoProps> = ({
  theme,
  size = 32,
  className,
  decorative = false,
  compact,
}) => {
  const uid = useId().replace(/:/g, "");
  const isTiny = compact ?? size <= 20;
  const isNavSize = !isTiny && size <= 40;

  const accessibilityProps = decorative
    ? ({ "aria-hidden": true, focusable: "false" } as const)
    : ({ role: "img", "aria-label": "ChainSeek" } as const);

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 64 64"
      width={size}
      height={size}
      fill="none"
      className={className ? `chainseek-logo ${className}` : "chainseek-logo"}
      data-logo-theme={theme}
      {...accessibilityProps}
    >
      {!decorative && <title>ChainSeek</title>}

      <defs>
        {theme === "sonar" && (
          <>
            <filter
              id={`${uid}-sonar-glow`}
              x="-80%"
              y="-80%"
              width="260%"
              height="260%"
            >
              <feGaussianBlur stdDeviation="2.4" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
            <radialGradient id={`${uid}-sonar-halo`} cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#67E8F9" stopOpacity="0.65" />
              <stop offset="45%" stopColor="#22D3EE" stopOpacity="0.22" />
              <stop offset="100%" stopColor="#22D3EE" stopOpacity="0" />
            </radialGradient>
          </>
        )}

        {theme === "heist" && (
          <radialGradient id={`${uid}-coin-face`} cx="36%" cy="32%" r="72%">
            <stop offset="0%" stopColor="#FFF2B2" />
            <stop offset="42%" stopColor="#F4D35E" />
            <stop offset="100%" stopColor="#C99623" />
          </radialGradient>
        )}

        {theme === "static" && (
          <radialGradient id={`${uid}-static-halo`} cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#39FF14" stopOpacity="0.55" />
            <stop offset="55%" stopColor="#39FF14" stopOpacity="0.16" />
            <stop offset="100%" stopColor="#39FF14" stopOpacity="0" />
          </radialGradient>
        )}
      </defs>

      {/* ==================== SONAR ABYSS ==================== */}
      {theme === "sonar" && (
        <>
          {!isTiny && (
            <g className="chainseek-logo__rings">
              <circle
                className="chainseek-logo__ring chainseek-logo__ring--1"
                cx={LOGO_DOT_CX}
                cy={LOGO_DOT_CY}
                r={7.5}
                stroke="#22D3EE"
                strokeWidth={isNavSize ? 1.15 : 0.9}
                strokeOpacity={isNavSize ? 0.44 : 0.4}
              />
              <circle
                className="chainseek-logo__ring chainseek-logo__ring--2"
                cx={LOGO_DOT_CX}
                cy={LOGO_DOT_CY}
                r={12}
                stroke="#22D3EE"
                strokeWidth={isNavSize ? 1.05 : 0.85}
                strokeOpacity={isNavSize ? 0.28 : 0.26}
              />
              <circle
                className="chainseek-logo__ring chainseek-logo__ring--3"
                cx={LOGO_DOT_CX}
                cy={LOGO_DOT_CY}
                r={16.5}
                stroke="#22D3EE"
                strokeWidth={isNavSize ? 0.95 : 0.75}
                strokeOpacity={isNavSize ? 0.16 : 0.16}
              />
            </g>
          )}

          {/* Broken C arcs */}
          <g
            stroke="#22D3EE"
            strokeWidth={LOGO_STROKE_WIDTH}
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d={LOGO_UPPER_ARC} />
            <path d={LOGO_LOWER_ARC} />
          </g>

          {/* Soft sonar halo + glowing treasure dot */}
          {!isTiny && (
            <circle
              cx={LOGO_DOT_CX}
              cy={LOGO_DOT_CY}
              r={8.2}
              fill={`url(#${uid}-sonar-halo)`}
            />
          )}
          <circle
            cx={LOGO_DOT_CX}
            cy={LOGO_DOT_CY}
            r={isTiny ? 4.0 : 3.5}
            fill="#22D3EE"
            filter={isTiny ? undefined : `url(#${uid}-sonar-glow)`}
          />
        </>
      )}

      {/* ==================== PAPER HEIST ==================== */}
      {theme === "heist" && (
        <>
          {/* Broken C arcs in blueprint heist crimson */}
          <g
            stroke="#E53935"
            strokeWidth={LOGO_STROKE_WIDTH}
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d={LOGO_UPPER_ARC} />
            <path d={LOGO_LOWER_ARC} />
          </g>

          {/* Gold treasure coin */}
          <g>
            <circle
              cx={LOGO_DOT_CX}
              cy={LOGO_DOT_CY}
              r={4.3}
              fill={`url(#${uid}-coin-face)`}
              stroke="#B27D16"
              strokeWidth={1.0}
            />
            {!isTiny && (
              <>
                <circle
                  cx={LOGO_DOT_CX}
                  cy={LOGO_DOT_CY}
                  r={2.9}
                  stroke="#B88318"
                  strokeWidth={0.65}
                  strokeOpacity={0.65}
                />
                <circle
                  cx={LOGO_DOT_CX - 1.25}
                  cy={LOGO_DOT_CY - 1.25}
                  r={0.85}
                  fill="#FFFBEB"
                  fillOpacity={0.85}
                />
              </>
            )}
          </g>
        </>
      )}

      {/* ==================== SIGNAL STATIC ==================== */}
      {theme === "static" && (
        <>
          {/* Subtle chromatic-aberration offsets underneath primary neon green */}
          {!isTiny && (
            <>
              <g
                transform={isNavSize ? "translate(0.95, 0.35)" : "translate(0.85, 0.3)"}
                stroke="#00F0FF"
                strokeWidth={LOGO_STROKE_WIDTH}
                strokeLinecap="round"
                strokeLinejoin="round"
                opacity={0.55}
              >
                <path d={LOGO_UPPER_ARC} />
                <path d={LOGO_LOWER_ARC} />
                <circle
                  cx={LOGO_DOT_CX}
                  cy={LOGO_DOT_CY}
                  r={3.7}
                  fill="#00F0FF"
                  stroke="none"
                />
              </g>
              <g
                transform={isNavSize ? "translate(-0.95, -0.35)" : "translate(-0.85, -0.3)"}
                stroke="#FF2BD6"
                strokeWidth={LOGO_STROKE_WIDTH}
                strokeLinecap="round"
                strokeLinejoin="round"
                opacity={0.52}
              >
                <path d={LOGO_UPPER_ARC} />
                <path d={LOGO_LOWER_ARC} />
                <circle
                  cx={LOGO_DOT_CX}
                  cy={LOGO_DOT_CY}
                  r={3.7}
                  fill="#FF2BD6"
                  stroke="none"
                />
              </g>
              <circle
                cx={LOGO_DOT_CX}
                cy={LOGO_DOT_CY}
                r={7.5}
                fill={`url(#${uid}-static-halo)`}
              />
            </>
          )}

          {/* Primary readable neon-green broken C + dot */}
          <g
            stroke="#39FF14"
            strokeWidth={LOGO_STROKE_WIDTH}
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d={LOGO_UPPER_ARC} />
            <path d={LOGO_LOWER_ARC} />
          </g>
          <circle
            cx={LOGO_DOT_CX}
            cy={LOGO_DOT_CY}
            r={isTiny ? 4.0 : 3.7}
            fill="#39FF14"
          />
        </>
      )}
    </svg>
  );
};
