import React from "react";
import { Link } from "react-router-dom";
import { motion, useReducedMotion } from "motion/react";
import { ArrowRight, BookOpen, EyeOff, Fingerprint, ShieldCheck } from "lucide-react";
import { useAppState } from "../context/AppStateContext";
import { LiveStatsStrip } from "../components/LiveStatsStrip";
import { PageTransition } from "../components/PageTransition";

const EASE = [0.16, 1, 0.3, 1] as const;

const QUICK_STEPS = [
  {
    icon: Fingerprint,
    label: "Join anonymously",
    desc: "Deposit a uniform stake with a local Semaphore v4 identity commitment.",
    to: "/docs/how-it-works",
  },
  {
    icon: ShieldCheck,
    label: "Seal your bet",
    desc: "Prove membership in-browser with Groth16 and hide your chain pick.",
    to: "/docs/how-it-works",
  },
  {
    icon: EyeOff,
    label: "Claim fresh",
    desc: "Winners reveal via relayer and withdraw to a fresh, unlinkable address.",
    to: "/docs/how-it-works",
  },
];

export const HomePage: React.FC = () => {
  const { game } = useAppState();
  const prefersReduced = useReducedMotion() ?? false;

  return (
    <PageTransition>
      {/* HERO */}
      <section className="home-hero">
        <div className="home-hero__glow" aria-hidden="true" />
        <div className="landing-container">
          <div className="home-hero__inner">
            <motion.div
              className="hero-eyebrow"
              initial={prefersReduced ? false : { opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45, ease: EASE }}
            >
              <span className="hero-eyebrow__dot" aria-hidden="true" />
              <span>Base Sepolia · Ethereum Sepolia · Unichain Sepolia</span>
            </motion.div>

            <motion.h1
              className="hero-headline"
              initial={prefersReduced ? false : { opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, ease: EASE, delay: 0.06 }}
            >
              <span className="hero-headline__line">Guess the chain.</span>
              <span className="hero-headline__accent">Stay invisible.</span>
            </motion.h1>

            <motion.p
              className="hero-subline"
              initial={prefersReduced ? false : { opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, ease: EASE, delay: 0.12 }}
            >
              Anonymous cross-chain treasure hunt with Semaphore v4 and Reactive Network.
            </motion.p>

            <motion.div
              className="hero-ctas"
              initial={prefersReduced ? false : { opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, ease: EASE, delay: 0.18 }}
            >
              <Link to="/play" className="btn btn--primary btn--lg">
                Play <ArrowRight size={16} strokeWidth={1.75} />
              </Link>
              <Link to="/docs" className="btn btn--secondary btn--lg">
                <BookOpen size={16} strokeWidth={1.75} /> Read docs
              </Link>
            </motion.div>
          </div>
        </div>
      </section>

      {/* LIVE STATS STRIP */}
      <LiveStatsStrip round={game.round} mode={game.mode} />

      {/* THREE STEP TILES */}
      <section className="home-tiles-section" aria-label="How it works">
        <div className="landing-container">
          <div className="home-tiles-grid">
            {QUICK_STEPS.map((item, idx) => {
              const Icon = item.icon;
              return (
                <Link key={item.label} to={item.to} className="home-tile">
                  <div className="home-tile__top">
                    <span className="home-tile__icon" aria-hidden="true">
                      <Icon size={20} strokeWidth={1.75} />
                    </span>
                    <span className="home-tile__num mono">0{idx + 1}</span>
                  </div>
                  <div className="home-tile__body">
                    <span className="home-tile__label">{item.label}</span>
                    <p className="home-tile__desc">{item.desc}</p>
                  </div>
                  <span className="home-tile__foot">
                    How it works <ArrowRight size={16} strokeWidth={1.75} />
                  </span>
                </Link>
              );
            })}
          </div>
        </div>
      </section>
    </PageTransition>
  );
};
