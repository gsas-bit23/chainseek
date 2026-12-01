import React from "react";
import { Check, CircleDot, Lock, Radio, Sparkles, Trophy } from "lucide-react";
import type { RoundStateLabel } from "../types/theme";

interface RoundTimelineProps {
  roundId: number;
  state: RoundStateLabel;
  winningChainName: string | null;
}

const STEPS: { key: string; label: string; icon: React.ReactNode }[] = [
  { key: "Open", label: "Bets", icon: <Lock size={16} strokeWidth={1.75} /> },
  { key: "Closed", label: "Closed", icon: <CircleDot size={16} strokeWidth={1.75} /> },
  { key: "React", label: "Lasna", icon: <Radio size={16} strokeWidth={1.75} /> },
  { key: "Settled", label: "Settled", icon: <Sparkles size={16} strokeWidth={1.75} /> },
  { key: "Finalized", label: "Finalized", icon: <Trophy size={16} strokeWidth={1.75} /> },
];

function stateToIndex(state: RoundStateLabel): number {
  if (state === "Open") return 0;
  if (state === "Closed") return 2;
  if (state === "Settled") return 3;
  return 4;
}

export const RoundTimeline: React.FC<RoundTimelineProps> = ({ roundId, state, winningChainName }) => {
  const activeIdx = stateToIndex(state);

  return (
    <div className="round-timeline timeline" aria-label={`Round ${roundId} lifecycle`}>
      <div className="timeline__header">
        <span className="timeline__title mono">Round #{roundId}</span>
        <span className="timeline__status">
          {winningChainName ? `Winner: ${winningChainName}` : state}
        </span>
      </div>
      <div className="timeline__track">
        {STEPS.map((s, idx) => {
          const isDone = idx < activeIdx || (state === "Finalized" && idx === 4);
          const isCurrent = idx === activeIdx && state !== "Finalized";
          return (
            <div
              key={s.key}
              className={`timeline__step ${isDone ? "is-done" : ""} ${isCurrent ? "is-current" : ""}`}
            >
              <div className="timeline__node">
                {isDone ? <Check size={16} strokeWidth={1.75} /> : s.icon}
              </div>
              <div className="timeline__label">{s.label}</div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
