import React, { useEffect, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { ExternalLink, Mail, Route } from "lucide-react";
import { TARGET_CHAINS } from "../config/chains";
import type { ChainSeekGameController } from "../types/theme";

interface PaperHeistStageProps {
  game: ChainSeekGameController;
  reducedMotion: boolean;
}

const VAULT_POSITIONS = [
  { x: 185, y: 270, label: "VAULT 00" },
  { x: 480, y: 270, label: "VAULT 01" },
  { x: 775, y: 270, label: "VAULT 02" },
];

const THIEF_PATHS = [
  "M 480 98 C 385 112, 305 140, 240 166 C 195 184, 185 198, 185 212",
  "M 480 98 C 464 140, 500 170, 480 212",
  "M 480 98 C 575 112, 655 140, 720 166 C 765 184, 775 198, 775 212",
];

export const PaperHeistStage: React.FC<PaperHeistStageProps> = ({ game, reducedMotion }) => {
  const { round, selectedChain, pulses } = game;
  const [envelopeKey, setEnvelopeKey] = useState(1);
  const [envelopeTarget, setEnvelopeTarget] = useState(selectedChain);
  const [pathReplayKey, setPathReplayKey] = useState(1);

  useEffect(() => {
    if (pulses.betSeq > 0) {
      setEnvelopeTarget(pulses.betChainIdx);
      setEnvelopeKey((k) => k + 1);
    }
  }, [pulses.betSeq, pulses.betChainIdx]);

  useEffect(() => {
    if (pulses.closeSeq > 0 || pulses.revealSeq > 0) {
      setPathReplayKey((k) => k + 1);
    }
  }, [pulses.closeSeq, pulses.revealSeq]);

  const winningIdx = round.winningChainIdx;
  const winningChain = winningIdx !== null && winningIdx >= 0 ? TARGET_CHAINS[winningIdx] : null;
  const envPos = VAULT_POSITIONS[envelopeTarget] || VAULT_POSITIONS[0];

  return (
    <section className="stage-shell stage-shell--heist" aria-label="Paper Heist blueprint vaults stage">
      <div className="stage-topbar">
        <div className="stage-topbar__left">
          <span className="heist-stamp">BLUEPRINT // REV.02</span>
          <span className="mono stage-kicker">ARCHITECTURAL VAULT PLAN · SCALE 1:1000</span>
        </div>
        <div className="stage-topbar__controls">
          <motion.button
            type="button"
            className="stage-micro-btn"
            onClick={() => {
              setEnvelopeTarget(selectedChain);
              setEnvelopeKey((k) => k + 1);
            }}
            whileTap={{ scale: 0.95 }}
            data-magnetic="true"
          >
            <Mail size={12} /> Slide Wax Envelope
          </motion.button>
          <motion.button
            type="button"
            className="stage-micro-btn"
            onClick={() => setPathReplayKey((k) => k + 1)}
            whileTap={{ scale: 0.95 }}
            data-magnetic="true"
          >
            <Route size={12} /> Redraw Thief Trail
          </motion.button>
        </div>
      </div>

      <div className="heist-canvas-wrap">
        <svg
          viewBox="0 0 960 390"
          className="heist-svg"
          role="img"
          aria-label="Hand-drawn blueprint of three cross-chain bank vaults"
        >
          <defs>
            {/* Hand-drawn rough pencil displacement filter */}
            <filter id="heist-pencil" x="-8%" y="-8%" width="116%" height="116%">
              <feTurbulence type="fractalNoise" baseFrequency="0.032" numOctaves="3" result="noise" />
              <feDisplacementMap in="SourceGraphic" in2="noise" scale="2.2" xChannelSelector="R" yChannelSelector="G" />
            </filter>
            <pattern id="bp-minor-grid" width="24" height="24" patternUnits="userSpaceOnUse">
              <path d="M 24 0 L 0 0 0 24" fill="none" stroke="rgba(186,230,253,0.12)" strokeWidth="0.7" />
            </pattern>
            <pattern id="bp-major-grid" width="120" height="120" patternUnits="userSpaceOnUse">
              <rect width="120" height="120" fill="url(#bp-minor-grid)" />
              <path d="M 120 0 L 0 0 0 120" fill="none" stroke="rgba(186,230,253,0.24)" strokeWidth="1" />
            </pattern>
          </defs>

          {/* Blueprint engineering grid */}
          <rect width="960" height="390" fill="url(#bp-major-grid)" />

          {/* Corner drafting frame & dimension marks */}
          <g filter="url(#heist-pencil)" stroke="rgba(224,242,254,0.6)" fill="none" strokeWidth="1.5">
            <rect x="16" y="14" width="928" height="362" rx="3" strokeDasharray="8 4" />
            <line x1="16" y1="38" x2="944" y2="38" strokeOpacity="0.35" />
            <text
              x="30"
              y="30"
              fill="rgba(224,242,254,0.8)"
              stroke="none"
              fontSize="11"
              fontFamily="'JetBrains Mono', monospace"
            >
              SHEET 01/03 — CHAINSEEK CROSS-CHAIN VAULT SCHEMATIC
            </text>
            <text
              x="715"
              y="30"
              fill="rgba(253,224,71,0.9)"
              stroke="none"
              fontSize="11"
              fontFamily="'JetBrains Mono', monospace"
            >
              SEMAPHORE v4 + LASNA OMNI
            </text>
          </g>

          {/* Top Dispatch Hub: Reactive Lasna Master Blueprint Node */}
          <g filter="url(#heist-pencil)">
            <motion.rect
              x="375"
              y="50"
              width="210"
              height="48"
              rx="6"
              fill="rgba(13, 39, 77, 0.72)"
              stroke="#e0f2fe"
              strokeWidth="2"
              initial={reducedMotion ? undefined : { pathLength: 0 }}
              animate={{ pathLength: 1 }}
              transition={{ duration: 0.9 }}
            />
            <text
              x="480"
              y="72"
              textAnchor="middle"
              fill="#f8fafc"
              fontSize="13"
              fontWeight="700"
              fontFamily="'Architects Daughter', cursive"
            >
              LASNA OMNI RSC DISPATCH
            </text>
            <text
              x="480"
              y="88"
              textAnchor="middle"
              fill="#bae6fd"
              fontSize="10"
              fontFamily="'JetBrains Mono', monospace"
            >
              0xcb3044...a968 · CHAIN 5318007
            </text>
          </g>

          {/* Faint dashed blueprint sightlines to each vault */}
          {VAULT_POSITIONS.map((v, idx) => (
            <path
              key={`sight-${idx}`}
              d={THIEF_PATHS[idx]}
              fill="none"
              stroke="rgba(186,230,253,0.22)"
              strokeWidth="1.2"
              strokeDasharray="4 6"
            />
          ))}

          {/* Self-drawing dotted crimson-gold thief path to the winning vault */}
          {winningIdx !== null && winningIdx >= 0 && (
            <g key={`thief-${pathReplayKey}-${winningIdx}`} filter="url(#heist-pencil)">
              <motion.path
                d={THIEF_PATHS[winningIdx]}
                fill="none"
                stroke="#f59e0b"
                strokeWidth="3.5"
                strokeLinecap="round"
                strokeDasharray="8 9"
                initial={reducedMotion ? { pathLength: 1 } : { pathLength: 0 }}
                animate={{ pathLength: 1 }}
                transition={{ duration: 1.35, ease: "easeInOut" }}
              />
              {/* Sketched red X marks the spot above the winning vault */}
              <motion.g
                initial={reducedMotion ? { opacity: 1, scale: 1 } : { opacity: 0, scale: 0.4 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ delay: reducedMotion ? 0 : 1.15, type: "spring", stiffness: 260 }}
              >
                <line
                  x1={VAULT_POSITIONS[winningIdx].x - 10}
                  y1={194}
                  x2={VAULT_POSITIONS[winningIdx].x + 10}
                  y2={212}
                  stroke="#ef4444"
                  strokeWidth="3.2"
                  strokeLinecap="round"
                />
                <line
                  x1={VAULT_POSITIONS[winningIdx].x + 10}
                  y1={194}
                  x2={VAULT_POSITIONS[winningIdx].x - 10}
                  y2={212}
                  stroke="#ef4444"
                  strokeWidth="3.2"
                  strokeLinecap="round"
                />
              </motion.g>
            </g>
          )}

          {/* 3 Pencil-Sketched Bank Vaults */}
          {TARGET_CHAINS.map((c, idx) => {
            const pos = VAULT_POSITIONS[idx];
            const isSelected = selectedChain === c.idx;
            const isWinner = winningIdx === c.idx;

            return (
              <g
                key={c.chainId}
                transform={`translate(${pos.x}, ${pos.y})`}
                onClick={() => game.setSelectedChain(c.idx)}
                style={{ cursor: "pointer" }}
                data-magnetic="true"
              >
                {/* Rough hand-drawn target circle if selected */}
                {isSelected && (
                  <motion.ellipse
                    cx="0"
                    cy="2"
                    rx="116"
                    ry="86"
                    fill="none"
                    stroke="#ef4444"
                    strokeWidth="2.4"
                    strokeDasharray="9 5"
                    filter="url(#heist-pencil)"
                    initial={reducedMotion ? { pathLength: 1 } : { pathLength: 0 }}
                    animate={{ pathLength: 1 }}
                    transition={{ duration: 0.65 }}
                  />
                )}

                {/* Vault outer casing (double pencil sketch stroke) */}
                <g filter="url(#heist-pencil)">
                  <motion.rect
                    x="-96"
                    y="-58"
                    width="192"
                    height="122"
                    rx="10"
                    fill={isWinner ? "rgba(245, 158, 11, 0.14)" : "rgba(11, 35, 69, 0.72)"}
                    stroke={isWinner ? "#fde047" : "#e0f2fe"}
                    strokeWidth={isWinner ? "2.8" : "2"}
                    initial={reducedMotion ? { pathLength: 1 } : { pathLength: 0 }}
                    animate={{ pathLength: 1 }}
                    transition={{ duration: 0.8, delay: idx * 0.12 }}
                  />
                  {/* Inner wall border */}
                  <rect
                    x="-84"
                    y="-46"
                    width="168"
                    height="98"
                    rx="6"
                    fill="none"
                    stroke="rgba(186,230,253,0.42)"
                    strokeWidth="1.2"
                  />

                  {/* Mail / Bet Envelope Slot at top of vault */}
                  <rect
                    x="-34"
                    y="-52"
                    width="68"
                    height="10"
                    rx="2"
                    fill="#081b36"
                    stroke="#bae6fd"
                    strokeWidth="1.4"
                  />

                  {/* Vault interior (revealed when winning vault door swings open!) */}
                  <circle cx="0" cy="4" r="35" fill="#07172e" stroke="rgba(253,224,71,0.55)" strokeWidth="1.4" />

                  {isWinner && (
                    /* Sketched gold treasure bars gleaming inside open vault */
                    <g>
                      <polygon
                        points="-18,16 -10,4 12,4 20,16"
                        fill="#f59e0b"
                        stroke="#fef08a"
                        strokeWidth="1.4"
                      />
                      <polygon
                        points="-10,4 -4,-7 10,-7 16,4"
                        fill="#fbbf24"
                        stroke="#fef9c3"
                        strokeWidth="1.4"
                      />
                      <line x1="-22" y1="-16" x2="-14" y2="-10" stroke="#fde047" strokeWidth="1.8" />
                      <line x1="22" y1="-16" x2="14" y2="-10" stroke="#fde047" strokeWidth="1.8" />
                      <line x1="0" y1="-26" x2="0" y2="-16" stroke="#fde047" strokeWidth="1.8" />
                    </g>
                  )}

                  {/* Hinged circular vault door — swings open in sketch animation if winning vault! */}
                  <motion.g
                    style={{ transformOrigin: "-35px 4px" }}
                    initial={{ scaleX: 1, x: 0 }}
                    animate={
                      isWinner
                        ? { scaleX: 0.28, x: -32 }
                        : { scaleX: 1, x: 0 }
                    }
                    transition={{
                      duration: reducedMotion ? 0 : 0.95,
                      delay: reducedMotion ? 0 : 0.9,
                      type: "spring",
                      stiffness: 110,
                      damping: 14,
                    }}
                  >
                    <circle
                      cx="0"
                      cy="4"
                      r="34"
                      fill="#19427a"
                      stroke={isWinner ? "#fde047" : "#f0f9ff"}
                      strokeWidth="2.2"
                    />
                    <circle cx="0" cy="4" r="24" fill="none" stroke="rgba(186,230,253,0.55)" strokeWidth="1.2" />
                    {/* Spoked dial wheel */}
                    <circle cx="0" cy="4" r="10" fill="none" stroke="#f0f9ff" strokeWidth="1.8" />
                    <line x1="-18" y1="4" x2="18" y2="4" stroke="#f0f9ff" strokeWidth="1.8" />
                    <line x1="0" y1="-14" x2="0" y2="22" stroke="#f0f9ff" strokeWidth="1.8" />
                    <circle cx="0" cy="4" r="3.2" fill="#f0f9ff" />
                  </motion.g>

                  {/* Hinges on left edge of vault circle */}
                  <rect x="-41" y="-12" width="7" height="10" fill="#bae6fd" />
                  <rect x="-41" y="10" width="7" height="10" fill="#bae6fd" />
                </g>

                {/* Hand-lettered Blueprint Vault Caption */}
                <text
                  x="0"
                  y="84"
                  textAnchor="middle"
                  fill="#ffffff"
                  fontSize="14"
                  fontWeight="700"
                  fontFamily="'Architects Daughter', cursive"
                >
                  {pos.label}: {c.name}
                </text>
                <text
                  x="0"
                  y="101"
                  textAnchor="middle"
                  fill={isWinner ? "#fde047" : isSelected ? "#fca5a5" : "#bae6fd"}
                  fontSize="10.5"
                  fontFamily="'JetBrains Mono', monospace"
                >
                  {isWinner
                    ? "★ VAULT CRACKED · TREASURE INSIDE"
                    : isSelected
                      ? "● TARGET MARKED (CLICK TO PICK)"
                      : `CHAIN ${c.chainId}`}
                </text>
              </g>
            );
          })}

          {/* Wax-Sealed Envelope Sliding into the Chosen Vault Slot! */}
          <AnimatePresence mode="wait">
            <motion.g
              key={`env-${envelopeKey}-${envelopeTarget}`}
              filter="url(#heist-pencil)"
              initial={
                reducedMotion
                  ? { x: envPos.x, y: envPos.y - 68, opacity: 0.95, scale: 0.92 }
                  : { x: envPos.x - 12, y: 112, opacity: 0, rotate: -9, scale: 1.05 }
              }
              animate={
                reducedMotion
                  ? { x: envPos.x, y: envPos.y - 68, opacity: 0.95, scale: 0.92 }
                  : {
                      x: [envPos.x - 12, envPos.x, envPos.x],
                      y: [118, envPos.y - 76, envPos.y - 54],
                      opacity: [0, 1, 0.96],
                      rotate: [-9, 2, 0],
                      scale: [1.05, 1, 0.82],
                    }
              }
              transition={{ duration: 1.15, ease: "easeInOut" }}
            >
              {/* Hand-drawn paper envelope */}
              <rect
                x="-30"
                y="-19"
                width="60"
                height="38"
                rx="3"
                fill="#fefce8"
                stroke="#1e3a8a"
                strokeWidth="2"
              />
              <polyline points="-30,-19 0,3 30,-19" fill="none" stroke="#1e3a8a" strokeWidth="1.8" />
              {/* Glossy Crimson Wax Seal */}
              <circle cx="0" cy="3" r="9.5" fill="#dc2626" stroke="#7f1d1d" strokeWidth="1.5" />
              <text
                x="0"
                y="6.5"
                textAnchor="middle"
                fill="#fef2f2"
                fontSize="8"
                fontWeight="700"
                fontFamily="'JetBrains Mono', monospace"
              >
                ZK
              </text>
            </motion.g>
          </AnimatePresence>
        </svg>
      </div>

      {/* Bottom Blueprint Legend */}
      <div className="stage-readout">
        {winningChain ? (
          <div className="stage-readout__win">
            <span className="status-chip status-chip--gold">VAULT DOOR OPENED</span>
            <strong>{winningChain.name}</strong>
            {round.treasureStealth && (
              <a
                href={`${winningChain.explorerBase}/address/${round.treasureStealth}`}
                target="_blank"
                rel="noreferrer"
                className="mono readout-link"
                data-magnetic="true"
              >
                Stealth Drop: {round.treasureStealth.slice(0, 12)}...{round.treasureStealth.slice(-8)}{" "}
                <ExternalLink size={12} />
              </a>
            )}
          </div>
        ) : (
          <div className="stage-readout__idle mono">
            Click any penciled vault to mark your heist target. Submitting a Groth16 proof slides your wax-sealed bet into the slot.
          </div>
        )}
      </div>
    </section>
  );
};
