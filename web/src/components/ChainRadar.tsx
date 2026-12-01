import React from "react";
import { PLAYABLE_CHAINS, TARGET_CHAINS, type TargetChainInfo } from "../config/chains";

interface ChainRadarProps {
  roundState: "Open" | "Closed" | "Settled" | "Finalized";
  selectedChainIdx: number | null;
  winningChainIdx: number | null;
  stealthAddress: string | null;
  onSelectChain: (idx: number) => void;
}

export const ChainRadar: React.FC<ChainRadarProps> = ({
  roundState,
  selectedChainIdx,
  winningChainIdx,
  stealthAddress,
  onSelectChain,
}) => {
  const cx = 190;
  const cy = 190;
  const orbitR = 124;

  const getCoords = (chain: TargetChainInfo) => {
    const rad = (chain.angleDeg * Math.PI) / 180;
    return {
      x: cx + orbitR * Math.cos(rad),
      y: cy + orbitR * Math.sin(rad),
    };
  };

  const winningChain =
    winningChainIdx !== null && winningChainIdx >= 0 ? TARGET_CHAINS[winningChainIdx] : null;
  const isScanning = roundState === "Open" || roundState === "Closed";

  return (
    <div className="radar-wrap">
      <svg viewBox="0 0 380 380" className="radar-svg" role="img" aria-label="Cross-chain treasure radar">
        <defs>
          <radialGradient id="radarGlow" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="rgba(16,185,129,0.22)" />
            <stop offset="70%" stopColor="rgba(16,185,129,0.05)" />
            <stop offset="100%" stopColor="rgba(16,185,129,0)" />
          </radialGradient>
          <linearGradient id="sweepGrad" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="rgba(16,185,129,0.0)" />
            <stop offset="100%" stopColor="rgba(16,185,129,0.45)" />
          </linearGradient>
        </defs>

        {/* Background rings */}
        <circle cx={cx} cy={cy} r={168} fill="url(#radarGlow)" stroke="rgba(148,163,184,0.16)" strokeWidth="1" />
        <circle cx={cx} cy={cy} r={124} fill="none" stroke="rgba(148,163,184,0.18)" strokeDasharray="4 4" />
        <circle cx={cx} cy={cy} r={72} fill="none" stroke="rgba(148,163,184,0.14)" />
        <line x1={cx} y1={22} x2={cx} y2={358} stroke="rgba(148,163,184,0.09)" />
        <line x1={22} y1={cy} x2={358} y2={cy} stroke="rgba(148,163,184,0.09)" />

        {/* Rotating radar sweep while hunting */}
        {isScanning && (
          <g className="radar-sweep" style={{ transformOrigin: `${cx}px ${cy}px` }}>
            <path
              d={`M ${cx} ${cy} L ${cx} ${cy - 166} A 166 166 0 0 1 ${cx + 118} ${cy - 117} Z`}
              fill="url(#sweepGrad)"
            />
          </g>
        )}

        {/* Callback beams from Reactive Lasna hub to destination chains */}
        {PLAYABLE_CHAINS.map((c) => {
          const { x, y } = getCoords(c);
          const isWinner = winningChainIdx === c.idx;
          return (
            <line
              key={`beam-${c.chainId}`}
              x1={cx}
              y1={cy}
              x2={x}
              y2={y}
              stroke={isWinner ? c.color : "rgba(148,163,184,0.22)"}
              strokeWidth={isWinner ? 3 : 1.2}
              strokeDasharray={isWinner ? undefined : "3 5"}
            />
          );
        })}

        {/* Center Hub: Reactive Lasna RSC */}
        <g>
          <circle cx={cx} cy={cy} r={32} fill="#0b1324" stroke="#10b981" strokeWidth="2" />
          <text x={cx} y={cy - 4} textAnchor="middle" fill="#10b981" fontSize="10" fontWeight="700">
            OMNI RSC
          </text>
          <text x={cx} y={cy + 10} textAnchor="middle" fill="#94a3b8" fontSize="9">
            Lasna 5318007
          </text>
        </g>

        {/* Destination Chain Nodes */}
        {PLAYABLE_CHAINS.map((c) => {
          const { x, y } = getCoords(c);
          const isSelected = selectedChainIdx === c.idx;
          const isWinner = winningChainIdx === c.idx;

          return (
            <g
              key={c.chainId}
              className="radar-node"
              onClick={() => onSelectChain(c.idx)}
              style={{ cursor: "pointer" }}
            >
              {isWinner && (
                <circle
                  cx={x}
                  cy={y}
                  r={38}
                  fill="none"
                  stroke={c.color}
                  strokeWidth="2.5"
                  className="pulse-ring"
                />
              )}
              <circle
                cx={x}
                cy={y}
                r={28}
                fill={isWinner ? c.color : "#0f172a"}
                fillOpacity={isWinner ? 0.25 : 0.95}
                stroke={isWinner ? c.color : isSelected ? "#f8fafc" : c.color}
                strokeWidth={isWinner ? 3 : isSelected ? 2.5 : 1.6}
              />
              <text x={x} y={y - 3} textAnchor="middle" fill="#f8fafc" fontSize="10" fontWeight="700">
                {c.shortName}
              </text>
              <text x={x} y={y + 11} textAnchor="middle" fill="#94a3b8" fontSize="8.5">
                {c.chainId}
              </text>
              {isSelected && (
                <text x={x} y={y + 42} textAnchor="middle" fill="#38bdf8" fontSize="9" fontWeight="600">
                  YOUR HIDDEN PICK
                </text>
              )}
              {isWinner && (
                <text x={x} y={y - 36} textAnchor="middle" fill="#fbbf24" fontSize="10" fontWeight="700">
                  TREASURE LANDED
                </text>
              )}
            </g>
          );
        })}
      </svg>

      <div className="radar-caption">
        {winningChain ? (
          <div className="treasure-banner">
            <div>
              <span className="tag tag-gold">TREASURE DETECTED</span>
              <strong>{winningChain.name}</strong> (Chain {winningChain.chainId})
            </div>
            {stealthAddress && (
              <div className="mono small">
                Stealth Address:{" "}
                <a
                  href={`${winningChain.explorerBase}/address/${stealthAddress}`}
                  target="_blank"
                  rel="noreferrer"
                >
                  {stealthAddress.slice(0, 12)}...{stealthAddress.slice(-8)}
                </a>
              </div>
            )}
          </div>
        ) : (
          <div className="muted small">
            {roundState === "Open"
              ? "Radar armed. Click a destination chain to seal your anonymous ZK bet."
              : "Round closed — awaiting Reactive Lasna RSC callback dispatch..."}
          </div>
        )}
      </div>
    </div>
  );
};
