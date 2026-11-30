import React from "react";
import { Link } from "react-router-dom";
import { motion, useReducedMotion } from "motion/react";
import { ArrowRight, Radio } from "lucide-react";
import { useAppState } from "../context/AppStateContext";
import { BroadcastTicker } from "../components/BroadcastTicker";
import { LiveStatsStrip } from "../components/LiveStatsStrip";
import { ChainTeaser } from "../components/ChainTeaser";
import { FinalCta } from "../components/FinalCta";
import { PageTransition } from "../components/PageTransition";
import { SonarAbyssStage } from "../themes/SonarAbyssStage";
import { PaperHeistStage } from "../themes/PaperHeistStage";
import { SignalStaticStage } from "../themes/SignalStaticStage";
import type { ThemeId } from "../types/theme";

const EASE = [0.16, 1, 0.3, 1] as const;

const HERO_THEME_META: Record<
  ThemeId,
  {
    eyebrow: string;
    broadcastLabel: string;
    broadcastTitle: string;
    broadcastBody: string;
  }
> = {
  sonar: {
    eyebrow: "HYDROPHONE LIVE · SEMAPHORE v4 + REACTIVE OMNI",
    broadcastLabel: "Hydrophone",
    broadcastTitle: "Listening on Base Sepolia.",
    broadcastBody:
      "When RoundClosed fires, Reactive Lasna rolls the landing trench and dispatches both callbacks automatically—no off-chain keepers in sight.",
  },
  heist: {
    eyebrow: "DOSSIER 02 · ZERO-KNOWLEDGE CROSS-CHAIN HEIST",
    broadcastLabel: "Dispatch",
    broadcastTitle: "Vault blueprint is active.",
    broadcastBody:
      "Slide a wax-sealed Groth16 envelope onto your target chain. Only winners crack the ledger—collecting to a clean address nobody can trace back.",
  },
  static: {
    eyebrow: "CARRIER INTERCEPT · REACTIVE OMNI BROADCAST",
    broadcastLabel: "Intercept",
    broadcastTitle: "Dead air hides the drop.",
    broadcastBody:
      "Broadcast a 248-bit sealed cipher from any relayer wallet. Reactive Lasna locks onto RoundClosed and lights up the winning frequency.",
  },
};

export const HomePage: React.FC = () => {
  const { game, theme } = useAppState();
  const prefersReduced = useReducedMotion() ?? false;
  const heroMeta = HERO_THEME_META[theme];

  return (
    <PageTransition>
      {/* FULL-VIEWPORT CINEMATIC HERO */}
      <section className="hero-cinema">
        {theme === "sonar" && <SonarAbyssStage game={game} reducedMotion={prefersReduced} variant="hero" />}
        {theme === "heist" && <PaperHeistStage game={game} reducedMotion={prefersReduced} variant="hero" />}
        {theme === "static" && <SignalStaticStage game={game} reducedMotion={prefersReduced} variant="hero" />}

        <div className="hero-cinema__grad-left" aria-hidden="true" />
        <div className="hero-cinema__grad-bottom" aria-hidden="true" />
        <div className="hero-cinema__grad-top" aria-hidden="true" />

        <div className="landing-container hero-cinema__inner">
          <div className="hero-cinema__copy">
            <motion.div
              initial={prefersReduced ? false : { opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.75, ease: EASE }}
              className="hero-eyebrow mono"
            >
              <Radio size={13} className="hero-eyebrow__icon" />
              <span>{heroMeta.eyebrow}</span>
            </motion.div>

            <h1 className="hero-headline">
              <motion.span
                className="hero-headline__line"
                initial={prefersReduced ? false : { opacity: 0, y: 34 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.9, ease: EASE, delay: 0.08 }}
              >
                A treasure transaction is hiding.
              </motion.span>
              <motion.span
                className="hero-headline__line"
                initial={prefersReduced ? false : { opacity: 0, y: 34 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.9, ease: EASE, delay: 0.18 }}
              >
                Guess the chain it lands on.
              </motion.span>
              <motion.span
                className="hero-headline__accent serif-accent"
                initial={prefersReduced ? false : { opacity: 0, y: 24 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.9, ease: EASE, delay: 0.3 }}
              >
                Stay invisible.
              </motion.span>
            </h1>

            <motion.p
              initial={prefersReduced ? false : { opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.9, delay: 0.45 }}
              className="hero-story"
            >
              A reactive contract on Lasna throws a live treasure transaction across chains at random. Seekers
              place a sealed Semaphore v4 Groth16 bet on where it lands—winners split the pot and claim to a
              fresh, unlinkable address. Free testnets only: Base Sepolia, Ethereum Sepolia, and Reactive Lasna.
            </motion.p>

            <motion.div
              initial={prefersReduced ? false : { opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.75, ease: EASE, delay: 0.58 }}
              className="hero-ctas"
            >
              <Link to="/play" className="btn btn--primary btn--lg" data-magnetic="true">
                Enter the hunt <ArrowRight size={16} />
              </Link>
              <Link to="/proof" className="btn btn--outline btn--lg" data-magnetic="true">
                See the proof
              </Link>
            </motion.div>
          </div>

          <motion.aside
            initial={prefersReduced ? false : { opacity: 0, x: 18 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.9, ease: EASE, delay: 0.7 }}
            className="hero-broadcast hud hud--accent"
            aria-label="In-world status broadcast"
          >
            <div className="hero-broadcast__head mono">
              <span className="hero-broadcast__live">
                <span className="pulse-dot" aria-hidden="true" />
                {heroMeta.broadcastLabel}
              </span>
              <span className="hero-broadcast__tag">
                ROUND #{game.round.roundId} · {game.round.state.toUpperCase()}
              </span>
            </div>
            <p className="hero-broadcast__title">{heroMeta.broadcastTitle}</p>
            <p className="hero-broadcast__body">{heroMeta.broadcastBody}</p>
            <Link to="/play" className="hero-broadcast__cta mono" data-magnetic="true">
              Open live arena <ArrowRight size={13} />
            </Link>
          </motion.aside>
        </div>
      </section>

      {/* TILTED SCROLLING BROADCAST TICKER */}
      <BroadcastTicker theme={theme} />

      {/* LIVE STATS STRIP (Real hook values only) */}
      <LiveStatsStrip round={game.round} mode={game.mode} />

      {/* COMPACT CHAIN TEASER (Links to /chains and /play) */}
      <ChainTeaser theme={theme} />

      {/* CLOSING CTA */}
      <FinalCta theme={theme} secondaryTo="/chains" secondaryLabel="Explore chains" />
    </PageTransition>
  );
};
