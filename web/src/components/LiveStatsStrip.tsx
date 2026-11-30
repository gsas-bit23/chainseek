import React from "react";
import { formatEther } from "viem";
import type { RoundView } from "../types/theme";

interface LiveStatsStripProps {
  round: RoundView;
  mode: "sandbox" | "live";
}

interface StatCell {
  label: string;
  value: string;
  accent?: "primary" | "secondary" | "gold";
}

export const LiveStatsStrip: React.FC<LiveStatsStripProps> = ({ round, mode }) => {
  const cells: StatCell[] = [];

  if (typeof round.roundId === "number" && round.roundId > 0 && round.state) {
    cells.push({
      label: mode === "live" ? "Round" : "Sandbox",
      value: `#${round.roundId} · ${round.state}`,
      accent: round.state === "Open" ? "secondary" : "primary",
    });
  }

  if (typeof round.potWei === "bigint") {
    cells.push({
      label: "Pot",
      value: `${formatEther(round.potWei)} ETH`,
      accent: "gold",
    });
  }

  if (typeof round.memberCount === "number") {
    cells.push({
      label: "Members",
      value: `${round.memberCount}`,
    });
  }

  if (typeof round.betCount === "number") {
    cells.push({
      label: "Bets",
      value: `${round.betCount}`,
    });
  }

  if (cells.length === 0) return null;

  return (
    <section className="live-stats" aria-label="Live round stats">
      <div className="landing-container">
        <div
          className="live-stats__grid"
          style={{ gridTemplateColumns: `repeat(${cells.length}, minmax(0, 1fr))` }}
        >
          {cells.map((cell) => (
            <div key={cell.label} className="live-stats__cell">
              <span className="live-stats__label mono">{cell.label}</span>
              <strong
                className={`live-stats__value ${
                  cell.accent ? `live-stats__value--${cell.accent}` : ""
                }`}
              >
                {cell.value}
              </strong>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
};
