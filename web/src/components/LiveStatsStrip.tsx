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
      label: mode === "live" ? "Live round" : "Sandbox round",
      value: `#${round.roundId} · ${round.state}`,
      accent: round.state === "Open" ? "secondary" : "primary",
    });
  }

  if (typeof round.potWei === "bigint") {
    cells.push({
      label: "Prize pot",
      value: `${formatEther(round.potWei)} ETH`,
      accent: "gold",
    });
  }

  if (typeof round.memberCount === "number") {
    cells.push({
      label: "Anonymity set",
      value: `${round.memberCount} ${round.memberCount === 1 ? "ID" : "IDs"}`,
    });
  }

  if (typeof round.betCount === "number") {
    cells.push({
      label: "Sealed bets",
      value: `${round.betCount}`,
    });
  }

  if (typeof round.zkMode === "boolean") {
    cells.push({
      label: "Proof mode",
      value: round.zkMode ? "Semaphore v4" : "Commit-Reveal",
      accent: "primary",
    });
  }

  if (cells.length === 0) return null;

  return (
    <section className="live-stats" aria-label="Live protocol telemetry">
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
