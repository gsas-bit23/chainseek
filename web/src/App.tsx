import React, { useCallback, useEffect, useState } from "react";
import {
  AnimatePresence,
  MotionConfig,
  motion,
  useReducedMotion,
  useScroll,
  useSpring,
  useTransform,
} from "motion/react";
import { formatEther } from "viem";
import { Compass, Radio, ShieldCheck, Tv, Wallet, X } from "lucide-react";
import {
  REACTIVE_SYSTEM_CONTRACT,
  SEMAPHORE_V4_BASE_SEPOLIA,
  TARGET_CHAINS,
} from "./config/chains";
import { useChainSeekGame } from "./hooks/useChainSeekGame";
import { MagneticCursor } from "./components/MagneticCursor";
import { ThemeSwitcher } from "./components/ThemeSwitcher";
import { RoundTimeline } from "./components/RoundTimeline";
import { PlayConsole } from "./components/PlayConsole";
import { ProofOfLoop } from "./components/ProofOfLoop";
import { SonarAbyssStage } from "./themes/SonarAbyssStage";
import { PaperHeistStage } from "./themes/PaperHeistStage";
import { SignalStaticStage } from "./themes/SignalStaticStage";
import { THEME_LIST, type ThemeId } from "./types/theme";

const THEME_STORAGE_KEY = "chainseek_theme";

function normalizeTheme(raw: string | null | undefined): ThemeId | null {
  if (!raw) return null;
  const v = raw.trim().toLowerCase();
  if (v === "sonar" || v === "sonar-abyss" || v === "sonar_abyss") return "sonar";
  if (v === "heist" || v === "paper-heist" || v === "paper_heist") return "heist";
  if (v === "static" || v === "signal-static" || v === "signal_static") return "static";
  return null;
}

function getInitialTheme(): ThemeId {
  if (typeof window === "undefined") return "sonar";
  try {
    const params = new URLSearchParams(window.location.search);
    const fromQuery = normalizeTheme(params.get("theme"));
    if (fromQuery) return fromQuery;

    const fromStorage =
      normalizeTheme(localStorage.getItem(THEME_STORAGE_KEY)) ||
      normalizeTheme(localStorage.getItem("theme"));
    if (fromStorage) return fromStorage;
  } catch {}
  return "sonar";
}

const BRAND_ICON: Record<ThemeId, React.ReactNode> = {
  sonar: <Radio size={20} />,
  heist: <Compass size={20} />,
  static: <Tv size={20} />,
};

const HERO_COPY: Record<ThemeId, { eyebrow: string; title: string; lead: string }> = {
  sonar: {
    eyebrow: "SONAR ABYSS // SEMAPHORE v4 GROTH16 + REACTIVE OMNI",
    title: "Sink a Zero-Knowledge Bet into the Deep.",
    lead: "Join anonymously on Base Sepolia, prove your hidden chain pick in-browser via Semaphore v4 Groth16, and let Reactive Lasna light up the winning ocean trench automatically.",
  },
  heist: {
    eyebrow: "BLUEPRINT DOSSIER // ZERO-KNOWLEDGE MULTI-CHAIN HEIST",
    title: "Crack the Winning Vault Without Leaving a Print.",
    lead: "Slide a wax-sealed Groth16 envelope into Base Sepolia, Ethereum Sepolia, or Reactive Lasna. Autonomous Omni callbacks swing open the winning vault door and pay an unlinkable address.",
  },
  static: {
    eyebrow: "CRT BROADCAST // AUTONOMOUS CROSS-CHAIN SIGNAL HUNT",
    title: "Tune the Hidden Channel. Lock the Stealth Beacon.",
    lead: "Broadcast an encrypted Semaphore v4 cipher across static-filled testnets. Reactive Lasna intercepts RoundClosed in ~2 seconds and locks the treasure beacon onto the winning carrier.",
  },
};

export function App() {
  const prefersReduced = useReducedMotion() ?? false;
  const [theme, setThemeState] = useState<ThemeId>(getInitialTheme);
  const game = useChainSeekGame();

  const { scrollYProgress } = useScroll();
  const smoothProgress = useSpring(scrollYProgress, { stiffness: 240, damping: 32, restDelta: 0.001 });
  const heroParallaxY = useTransform(scrollYProgress, [0, 0.35], prefersReduced ? [0, 0] : [0, -18]);

  const setTheme = useCallback((next: ThemeId) => {
    setThemeState(next);
    try {
      localStorage.setItem(THEME_STORAGE_KEY, next);
    } catch {}
  }, []);

  const cycleTheme = useCallback(() => {
    const idx = THEME_LIST.findIndex((t) => t.id === theme);
    const next = THEME_LIST[(idx + 1) % THEME_LIST.length].id;
    setTheme(next);
  }, [setTheme, theme]);

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
    document.body.setAttribute("data-theme", theme);
  }, [theme]);

  const winningChain =
    game.round.winningChainIdx !== null && game.round.winningChainIdx >= 0
      ? TARGET_CHAINS[game.round.winningChainIdx]
      : null;

  const hero = HERO_COPY[theme];

  return (
    <MotionConfig reducedMotion="user">
      <div className={`theme-root theme-root--${theme}`} data-theme={theme}>
        {/* Scroll-linked top telemetry bar */}
        <motion.div
          className="scroll-progress"
          style={{ scaleX: smoothProgress, transformOrigin: "0% 50%" }}
          aria-hidden="true"
        />

        {/* Ambient theme backdrop layer */}
        <div className={`theme-backdrop theme-backdrop--${theme}`} aria-hidden="true" />

        {/* Magnetic custom cursor (auto-disabled on touch or prefers-reduced-motion) */}
        <MagneticCursor theme={theme} reducedMotion={prefersReduced} />

        {/* Sticky always-visible header with Theme Switcher */}
        <header className="site-header">
          <div className="testnet-strip">
            <div className="container testnet-strip__inner">
              <span>
                <strong>TESTNET ONLY</strong> · Reactive Omni Buildathon (Set It &amp; Forget It) · Base Sepolia +
                Ethereum Sepolia + Reactive Lasna
              </span>
              <a href="#proof-of-loop" className="mono testnet-strip__jump" data-magnetic="true">
                Jump to Live Round #2 Proof ↓
              </a>
            </div>
          </div>

          <div className="container nav-bar">
            <div className="nav-brand">
              <div className="nav-brand__badge">{BRAND_ICON[theme]}</div>
              <div>
                <div className="nav-brand__title">ChainSeek</div>
                <div className="nav-brand__sub">Semaphore v4 ZK · Reactive Omni</div>
              </div>
            </div>

            <div className="nav-center">
              <ThemeSwitcher theme={theme} setTheme={setTheme} cycleTheme={cycleTheme} />
            </div>

            <div className="nav-actions">
              <motion.button
                type="button"
                className={`btn btn--sm ${game.mode === "sandbox" ? "btn--accent" : "btn--ghost"}`}
                onClick={() => game.setMode(game.mode === "sandbox" ? "live" : "sandbox")}
                whileTap={{ scale: 0.96 }}
                data-magnetic="true"
              >
                {game.mode === "sandbox" ? "Sandbox ZK" : "Live Sepolia"}
              </motion.button>
              <motion.button
                type="button"
                className="btn btn--sm btn--primary"
                onClick={() => void game.connectWallet()}
                whileTap={{ scale: 0.96 }}
                data-magnetic="true"
              >
                <Wallet size={14} />
                {game.walletAddr
                  ? `${game.walletAddr.slice(0, 6)}...${game.walletAddr.slice(-4)}`
                  : "Connect"}
              </motion.button>
            </div>
          </div>
        </header>

        {/* Animated Theme Transition Surface */}
        <AnimatePresence mode="wait">
          <motion.main
            key={theme}
            className="container main-content"
            initial={
              prefersReduced
                ? { opacity: 0.98 }
                : { opacity: 0, clipPath: "inset(0% 0% 8% 0% round 18px)", y: 12 }
            }
            animate={
              prefersReduced
                ? { opacity: 1 }
                : { opacity: 1, clipPath: "inset(0% 0% 0% 0% round 0px)", y: 0 }
            }
            exit={
              prefersReduced
                ? { opacity: 0.98 }
                : { opacity: 0, clipPath: "inset(6% 0% 0% 0% round 18px)", y: -10 }
            }
            transition={{ duration: prefersReduced ? 0.01 : 0.36, ease: [0.22, 1, 0.36, 1] }}
          >
            {/* Hero Intro + Key Telemetry Stats */}
            <motion.section className="hero-header" style={{ y: heroParallaxY }}>
              <div className="hero-header__copy">
                <div className="kicker-tag">{hero.eyebrow}</div>
                <h1 className="hero-title">{hero.title}</h1>
                <p className="hero-lead">{hero.lead}</p>
              </div>

              <div className="stats-strip">
                <div className="stat-card">
                  <span className="stat-card__label">Active Round</span>
                  <strong className="stat-card__value">
                    #{game.round.roundId} · {game.round.state}
                  </strong>
                </div>
                <div className="stat-card">
                  <span className="stat-card__label">Prize Pot</span>
                  <strong className="stat-card__value">{formatEther(game.round.potWei)} ETH</strong>
                </div>
                <div className="stat-card">
                  <span className="stat-card__label">Anonymity / Bets</span>
                  <strong className="stat-card__value">
                    {game.round.memberCount} IDs · {game.round.betCount} Sealed
                  </strong>
                </div>
                <div className="stat-card">
                  <span className="stat-card__label">ZK Verifier</span>
                  <strong className="stat-card__value stat-card__value--accent">
                    <ShieldCheck size={15} /> {game.round.zkMode ? "Semaphore v4" : "Commit-Reveal"}
                  </strong>
                </div>
              </div>
            </motion.section>

            {game.error && (
              <motion.div
                className="error-banner"
                initial={{ opacity: 0, y: -6 }}
                animate={{ opacity: 1, y: 0 }}
              >
                <span>{game.error}</span>
                <button type="button" className="error-banner__close" onClick={game.clearError} aria-label="Dismiss">
                  <X size={14} />
                </button>
              </motion.div>
            )}

            {/* Bespoke Animated Theme Stage */}
            {theme === "sonar" && <SonarAbyssStage game={game} reducedMotion={prefersReduced} />}
            {theme === "heist" && <PaperHeistStage game={game} reducedMotion={prefersReduced} />}
            {theme === "static" && <SignalStaticStage game={game} reducedMotion={prefersReduced} />}

            {/* Autonomous Round Timeline */}
            <RoundTimeline
              roundId={game.round.roundId}
              state={game.round.state}
              theme={theme}
              winningChainName={winningChain?.name ?? null}
            />

            {/* Full Interactive Game Console (identical logic across themes) */}
            <PlayConsole game={game} theme={theme} reducedMotion={prefersReduced} />

            {/* Live Round #2 Judge Proof of Loop */}
            <ProofOfLoop theme={theme} reducedMotion={prefersReduced} />

            {/* Footer */}
            <footer className="site-footer">
              <div>
                Built during the <strong>Reactive Omni Buildathon (Nov–Dec 2026)</strong> · Track: Set It and Forget It
                (4789)
              </div>
              <div className="mono site-footer__meta">
                Semaphore v4: {SEMAPHORE_V4_BASE_SEPOLIA.slice(0, 10)}... · Omni System:{" "}
                {REACTIVE_SYSTEM_CONTRACT.slice(0, 10)}...
              </div>
            </footer>
          </motion.main>
        </AnimatePresence>
      </div>
    </MotionConfig>
  );
}

export default App;
