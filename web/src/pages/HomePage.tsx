import React from "react";
import { Link } from "react-router-dom";
import { motion, useReducedMotion } from "motion/react";
import { ArrowRight, BookOpen, EyeOff, Fingerprint, ShieldCheck } from "lucide-react";
import { useAppState } from "../context/AppStateContext";
import { LiveStatsStrip } from "../components/LiveStatsStrip";
import { PageTransition } from "../components/PageTransition";
import { SonarAbyssStage } from "../themes/SonarAbyssStage";
import { PaperHeistStage } from "../themes/PaperHeistStage";
import { SignalStaticStage } from "../themes/SignalStaticStage";

const EASE = [0.16, 1, 0.3, 1] as const;

const QUICK_STEPS = [
  { icon: Fingerprint, label: "Join anonymously" },
  { icon: ShieldCheck, label: "Seal your bet" },
  { icon: EyeOff, label: "Claim fresh" },
];

export const HomePage: React.FC = () => {
  const { game, theme } = useAppState();
  const prefersReduced = useReducedMotion() ?? false;

  return (
    <PageTransition>
      {/* SPACIOUS MINIMAL HERO */}
      <section className="hero-cinema hero-cinema--minimal">
        {theme === "sonar" && <SonarAbyssStage game={game} reducedMotion={prefersReduced} variant="hero" />}
        {theme === "heist" && <PaperHeistStage game={game} reducedMotion={prefersReduced} variant="hero" />}
        {theme === "static" && <SignalStaticStage game={game} reducedMotion={prefersReduced} variant="hero" />}

        <div className="hero-cinema__grad-left" aria-hidden="true" />
        <div className="hero-cinema__grad-bottom" aria-hidden="true" />
        <div className="hero-cinema__grad-top" aria-hidden="true" />

        <div className="landing-container hero-minimal__inner">
          <div className="hero-minimal__copy">
            <h1 className="hero-headline hero-headline--minimal">
              <motion.span
                className="hero-headline__line"
                initial={prefersReduced ? false : { opacity: 0, y: 26 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.75, ease: EASE, delay: 0.05 }}
              >
                Guess the chain.
              </motion.span>
              <motion.span
                className="hero-headline__accent serif-accent"
                initial={prefersReduced ? false : { opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.75, ease: EASE, delay: 0.16 }}
              >
                Stay invisible.
              </motion.span>
            </h1>

            <motion.p
              initial={prefersReduced ? false : { opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.7, ease: EASE, delay: 0.26 }}
              className="hero-subline"
            >
              Anonymous cross-chain treasure hunt with Semaphore v4 and Reactive Network.
            </motion.p>

            <motion.div
              initial={prefersReduced ? false : { opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.7, ease: EASE, delay: 0.34 }}
              className="hero-ctas"
            >
              <Link to="/play" className="btn btn--primary btn--lg" data-magnetic="true">
                Play <ArrowRight size={16} />
              </Link>
              <Link to="/docs" className="btn btn--outline btn--lg" data-magnetic="true">
                <BookOpen size={15} /> Read docs
              </Link>
            </motion.div>
          </div>
        </div>
      </section>

      {/* COMPACT LIVE STATS ROW (real hook values only) */}
      <LiveStatsStrip round={game.round} mode={game.mode} />

      {/* 3 QUIET ICON TILES → /docs/how-it-works */}
      <section className="home-tiles-section" aria-label="How it works">
        <div className="landing-container">
          <div className="home-tiles-grid">
            {QUICK_STEPS.map((item, idx) => {
              const Icon = item.icon;
              return (
                <Link
                  key={item.label}
                  to="/docs/how-it-works"
                  className="home-tile hud"
                  data-magnetic="true"
                >
                  <div className="home-tile__left">
                    <span className="home-tile__icon">
                      <Icon size={18} strokeWidth={1.7} />
                    </span>
                    <span className="home-tile__num mono">0{idx + 1}</span>
                    <span className="home-tile__label">{item.label}</span>
                  </div>
                  <ArrowRight size={15} className="home-tile__arrow" />
                </Link>
              );
            })}
          </div>
        </div>
      </section>
    </PageTransition>
  );
};
