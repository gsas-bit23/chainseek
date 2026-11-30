import React from "react";
import { motion } from "motion/react";
import { Check, CircleDot, Lock, Radio, Sparkles, Trophy } from "lucide-react";
import type { RoundStateLabel, ThemeId } from "../types/theme";

interface RoundTimelineProps {
  roundId: number;
  state: RoundStateLabel;
  theme: ThemeId;
  winningChainName: string | null;
}

const STEPS: { key: string; label: string; icon: React.ReactNode }[] = [
  { key: "Open", label: "Bets", icon: <Lock size={13} /> },
  { key: "Closed", label: "Closed", icon: <CircleDot size={13} /> },
  { key: "React", label: "Lasna", icon: <Radio size={13} /> },
  { key: "Settled", label: "Settled", icon: <Sparkles size={13} /> },
  { key: "Finalized", label: "Claimed", icon: <Trophy size={13} /> },
];

function stateToIndex(state: RoundStateLabel): number {
  if (state === "Open") return 0;
  if (state === "Closed") return 2;
  if (state === "Settled") return 3;
  return 4;
}

export const RoundTimeline: React.FC<RoundTimelineProps> = ({ roundId, state, theme, winningChainName }) => {
  const activeIdx = stateToIndex(state);

  return (
    <div className={`timeline hud timeline--${theme}`} aria-label={`Round ${roundId} lifecycle`}>
      <div className="timeline__header mono">
        <span className="timeline__title">Round #{roundId}</span>
        <span className="timeline__status">
          {winningChainName ? `Winner: ${winningChainName}` : state}
        </span>
      </div>
      <div className="timeline__track">
        {STEPS.map((s, idx) => {
          const isDone = idx < activeIdx || (state === "Finalized" && idx === 4);
          const isCurrent = idx === activeIdx && state !== "Finalized";
          return (
            <motion.div
              key={s.key}
              className={`timeline__step ${isDone ? "is-done" : ""} ${isCurrent ? "is-current" : ""}`}
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: idx * 0.03 }}
            >
              <div className="timeline__node">
                {isDone ? <Check size={13} /> : s.icon}
                {isCurrent && <span className="timeline__pulse" />}
              </div>
              <div className="timeline__label">{s.label}</div>
            </motion.div>
          );
        })}
      </div>
    </div>
  );
};
