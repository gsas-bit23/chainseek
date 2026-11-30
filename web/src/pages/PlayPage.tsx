import React from "react";
import { Link } from "react-router-dom";
import { motion, useReducedMotion } from "motion/react";
import { ArrowRight, Check, X } from "lucide-react";
import { TARGET_CHAINS } from "../config/chains";
import { useAppState } from "../context/AppStateContext";
import { RoundTimeline } from "../components/RoundTimeline";
import { PlayConsole } from "../components/PlayConsole";
import { PageTransition } from "../components/PageTransition";

type FlowStepStatus = "done" | "current" | "upcoming";

interface FlowStep {
  num: string;
  label: string;
  status: FlowStepStatus;
}

export const PlayPage: React.FC = () => {
  const { game, theme } = useAppState();
  const prefersReduced = useReducedMotion() ?? false;

  const winningChain =
    game.round.winningChainIdx !== null && game.round.winningChainIdx >= 0
      ? TARGET_CHAINS[game.round.winningChainIdx]
      : null;

  const isConnected = game.mode === "sandbox" || !!game.walletAddr;
  const isJoined = isConnected && game.joinedRound;
  const hasBet = isConnected && !!game.latestBet;
  const isFinalized = isConnected && hasBet && game.round.state === "Finalized";

  let activeStepIdx = 0;
  if (!isConnected) {
    activeStepIdx = 0;
  } else if (!isJoined && game.round.state === "Open") {
    activeStepIdx = 1;
  } else if (!hasBet && game.round.state === "Open") {
    activeStepIdx = 2;
  } else {
    activeStepIdx = 3;
  }

  const flowSteps: FlowStep[] = [
    {
      num: "01",
      label: game.mode === "sandbox" ? "Sandbox" : "Connect",
      status: isConnected ? "done" : "current",
    },
    {
      num: "02",
      label: "Join",
      status: isJoined ? "done" : activeStepIdx === 1 ? "current" : "upcoming",
    },
    {
      num: "03",
      label: "Bet",
      status: hasBet ? "done" : activeStepIdx === 2 ? "current" : "upcoming",
    },
    {
      num: "04",
      label: "Claim",
      status: isFinalized ? "done" : activeStepIdx === 3 ? "current" : "upcoming",
    },
  ];

  return (
    <PageTransition className="page-shell">
      <section className="page-minimal-section">
        <div className="landing-container">
          <div className="page-top-bar">
            <div>
              <h1 className="page-top-bar__title">Play</h1>
              <p className="page-top-bar__sub">
                {game.mode === "live" ? "Base Sepolia testnet" : "Browser ZK Sandbox — no gas"}{" "}
                <Link to="/docs/how-it-works" className="page-top-bar__link mono" data-magnetic="true">
                  How it works <ArrowRight size={12} />
                </Link>
              </p>
            </div>

            <div className="arena-mode-pill mono">
              <button
                type="button"
                className={`arena-mode-pill__btn ${game.mode === "live" ? "is-active" : ""}`}
                onClick={() => game.setMode("live")}
                data-magnetic="true"
              >
                Live
              </button>
              <button
                type="button"
                className={`arena-mode-pill__btn ${game.mode === "sandbox" ? "is-active" : ""}`}
                onClick={() => game.setMode("sandbox")}
                data-magnetic="true"
              >
                Sandbox
              </button>
            </div>
          </div>

          {/* 4-Step Player Flow: Connect -> Join -> Bet -> Claim */}
          <ol className="play-flow" aria-label="Play steps">
            {flowSteps.map((step) => (
              <li
                key={step.num}
                className={`play-flow__step is-${step.status}`}
                aria-current={step.status === "current" ? "step" : undefined}
              >
                <span className="play-flow__badge mono">
                  {step.status === "done" ? <Check size={12} /> : step.num}
                </span>
                <span className="play-flow__label">{step.label}</span>
              </li>
            ))}
          </ol>

          {game.error && (
            <motion.div
              className="error-banner"
              initial={{ opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              role="alert"
            >
              <span>{game.error}</span>
              <button
                type="button"
                className="error-banner__close"
                onClick={game.clearError}
                aria-label="Dismiss error"
              >
                <X size={14} />
              </button>
            </motion.div>
          )}

          <RoundTimeline
            roundId={game.round.roundId}
            state={game.round.state}
            theme={theme}
            winningChainName={winningChain?.name ?? null}
          />

          <PlayConsole game={game} theme={theme} reducedMotion={prefersReduced} />
        </div>
      </section>
    </PageTransition>
  );
};
