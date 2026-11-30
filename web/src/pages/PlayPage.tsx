import React from "react";
import { motion, useReducedMotion } from "motion/react";
import { X } from "lucide-react";
import { TARGET_CHAINS } from "../config/chains";
import { useAppState } from "../context/AppStateContext";
import { SectionHeading } from "../components/SectionHeading";
import { Reveal } from "../components/Reveal";
import { RoundTimeline } from "../components/RoundTimeline";
import { PlayConsole } from "../components/PlayConsole";
import { PageTransition } from "../components/PageTransition";

export const PlayPage: React.FC = () => {
  const { game, theme } = useAppState();
  const prefersReduced = useReducedMotion() ?? false;

  const winningChain =
    game.round.winningChainIdx !== null && game.round.winningChainIdx >= 0
      ? TARGET_CHAINS[game.round.winningChainIdx]
      : null;

  return (
    <PageTransition className="page-shell">
      <section className="landing-section landing-section--page arena-section">
        <div className="landing-container">
          <Reveal className="arena-head">
            <SectionHeading
              index="03"
              eyebrow="Interactive Arena"
              title={
                <>
                  Enter the hunt. <span className="serif-accent">Prove without a trace.</span>
                </>
              }
              description="Connect a Base Sepolia wallet to play live against ChainSeekGame, or switch to Browser ZK Sandbox to generate a real Semaphore v4 Groth16 proof in WASM with zero gas."
            />
            <div className="arena-mode-bar">
              <div className="arena-mode-pill mono">
                <button
                  type="button"
                  className={`arena-mode-pill__btn ${game.mode === "live" ? "is-active" : ""}`}
                  onClick={() => game.setMode("live")}
                  data-magnetic="true"
                >
                  Live Sepolia
                </button>
                <button
                  type="button"
                  className={`arena-mode-pill__btn ${game.mode === "sandbox" ? "is-active" : ""}`}
                  onClick={() => game.setMode("sandbox")}
                  data-magnetic="true"
                >
                  Browser ZK Sandbox
                </button>
              </div>
            </div>
          </Reveal>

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
