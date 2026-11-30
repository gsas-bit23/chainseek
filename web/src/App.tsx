import React, { useCallback, useEffect, useState } from "react";
import {
  AnimatePresence,
  MotionConfig,
  motion,
  useReducedMotion,
  useScroll,
  useSpring,
} from "motion/react";
import { ArrowRight, Compass, Radio, Tv, Wallet, X } from "lucide-react";
import {
  REACTIVE_SYSTEM_CONTRACT,
  SEMAPHORE_V4_BASE_SEPOLIA,
  TARGET_CHAINS,
} from "./config/chains";
import { useChainSeekGame } from "./hooks/useChainSeekGame";
import { MagneticCursor } from "./components/MagneticCursor";
import { ThemeSwitcher } from "./components/ThemeSwitcher";
import { BroadcastTicker } from "./components/BroadcastTicker";
import { LiveStatsStrip } from "./components/LiveStatsStrip";
import { ChainsSection } from "./components/ChainsSection";
import { HowItWorks } from "./components/HowItWorks";
import { RoundTimeline } from "./components/RoundTimeline";
import { PlayConsole } from "./components/PlayConsole";
import { ProofOfLoop } from "./components/ProofOfLoop";
import { FinalCta } from "./components/FinalCta";
import { SectionHeading } from "./components/SectionHeading";
import { Reveal } from "./components/Reveal";
import { SonarAbyssStage } from "./themes/SonarAbyssStage";
import { PaperHeistStage } from "./themes/PaperHeistStage";
import { SignalStaticStage } from "./themes/SignalStaticStage";
import { THEME_LIST, type ThemeId } from "./types/theme";

const THEME_STORAGE_KEY = "chainseek_theme";
const EASE = [0.16, 1, 0.3, 1] as const;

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
  sonar: <Radio size={17} />,
  heist: <Compass size={17} />,
  static: <Tv size={17} />,
};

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

const NAV_LINKS = [
  { href: "#hunt", label: "Hunt" },
  { href: "#chains", label: "Chains" },
  { href: "#how", label: "How it works" },
  { href: "#play", label: "Play" },
  { href: "#proof-of-loop", label: "Proof" },
];

export function App() {
  const prefersReduced = useReducedMotion() ?? false;
  const [theme, setThemeState] = useState<ThemeId>(getInitialTheme);
  const game = useChainSeekGame();

  const { scrollYProgress } = useScroll();
  const smoothProgress = useSpring(scrollYProgress, {
    stiffness: 240,
    damping: 32,
    restDelta: 0.001,
  });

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

  const heroMeta = HERO_THEME_META[theme];

  return (
    <MotionConfig reducedMotion="user">
      <div className={`theme-root theme-root--${theme} grain`} data-theme={theme}>
        {/* Scroll-linked top telemetry hairline */}
        <motion.div
          className="scroll-progress"
          style={{ scaleX: smoothProgress, transformOrigin: "0% 50%" }}
          aria-hidden="true"
        />

        {/* Subtle ambient theme texture */}
        <div className={`theme-backdrop theme-backdrop--${theme}`} aria-hidden="true" />

        {/* Magnetic cursor (disabled on touch and prefers-reduced-motion) */}
        <MagneticCursor theme={theme} reducedMotion={prefersReduced} />

        {/* 1) STICKY CINEMATIC HEADER */}
        <header className="site-header">
          <div className="transmission-bar">
            <div className="landing-container transmission-bar__inner mono">
              <span className="transmission-bar__text">
                <span className="transmission-dot" aria-hidden="true" />
                TESTNET TRANSMISSION · BASE SEPOLIA · ETHEREUM SEPOLIA · REACTIVE LASNA
              </span>
              <a href="#proof-of-loop" className="transmission-bar__link" data-magnetic="true">
                Round #2 Proof ↓
              </a>
            </div>
          </div>

          <div className="landing-container nav-bar">
            <a href="#hunt" className="nav-brand" data-magnetic="true">
              <span className="nav-brand__badge">{BRAND_ICON[theme]}</span>
              <span className="nav-brand__copy">
                <span className="nav-brand__title">ChainSeek</span>
                <span className="nav-brand__sub mono">ZK Cross-Chain Hunt</span>
              </span>
            </a>

            <nav className="nav-links" aria-label="Primary sections">
              {NAV_LINKS.map((item) => (
                <a key={item.href} href={item.href} className="nav-links__item mono" data-magnetic="true">
                  {item.label}
                </a>
              ))}
            </nav>

            <div className="nav-right">
              <ThemeSwitcher theme={theme} setTheme={setTheme} cycleTheme={cycleTheme} />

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
          </div>
        </header>

        {/* Animated Theme Transition Surface */}
        <AnimatePresence mode="wait">
          <motion.main
            key={theme}
            className="landing-main"
            initial={prefersReduced ? { opacity: 0.98 } : { opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={prefersReduced ? { opacity: 0.98 } : { opacity: 0 }}
            transition={{ duration: prefersReduced ? 0.01 : 0.3, ease: EASE }}
          >
            {/* 2) FULL-VIEWPORT CINEMATIC HERO */}
            <section id="hunt" className="hero-cinema">
              {/* Full-bleed animated theme backdrop */}
              {theme === "sonar" && <SonarAbyssStage game={game} reducedMotion={prefersReduced} variant="hero" />}
              {theme === "heist" && <PaperHeistStage game={game} reducedMotion={prefersReduced} variant="hero" />}
              {theme === "static" && <SignalStaticStage game={game} reducedMotion={prefersReduced} variant="hero" />}

              {/* Readability gradients so headline & copy stay razor-sharp in all 3 themes */}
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
                    <a href="#play" className="btn btn--primary btn--lg" data-magnetic="true">
                      Enter the hunt <ArrowRight size={16} />
                    </a>
                    <a href="#proof-of-loop" className="btn btn--outline btn--lg" data-magnetic="true">
                      See the proof
                    </a>
                  </motion.div>
                </div>

                {/* Live in-world broadcast HUD card (desktop xl) */}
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
                  <a href="#play" className="hero-broadcast__cta mono" data-magnetic="true">
                    Open live arena <ArrowRight size={13} />
                  </a>
                </motion.aside>
              </div>
            </section>

            {/* 3) TILTED SCROLLING BROADCAST TICKER */}
            <BroadcastTicker theme={theme} />

            {/* 4) LIVE STATS STRIP (Real hook values only) */}
            <LiveStatsStrip round={game.round} mode={game.mode} />

            {/* 5) DESTINATION / ORACLE CARDS */}
            <ChainsSection theme={theme} />

            {/* 6) HOW IT WORKS — STORY BEATS */}
            <HowItWorks theme={theme} />

            {/* 7) PLAY / ARENA */}
            <section id="play" className="landing-section landing-section--bordered arena-section">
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

            {/* 8) PROOF OF LOOP (Real Round #2 on-chain hashes) */}
            <ProofOfLoop theme={theme} reducedMotion={prefersReduced} />

            {/* 9) FINAL CTA + FOOTER */}
            <FinalCta theme={theme} />

            <footer className="site-footer">
              <div className="landing-container site-footer__inner">
                <div className="site-footer__brand">
                  <div className="site-footer__title">ChainSeek</div>
                  <p className="site-footer__credit">
                    Built during the <strong>Reactive Omni Buildathon (Nov–Dec 2026)</strong> · Track: Set It and
                    Forget It (4789). Free testnets only.
                  </p>
                </div>
                <div className="mono site-footer__meta">
                  <span>Semaphore v4: {SEMAPHORE_V4_BASE_SEPOLIA.slice(0, 12)}…{SEMAPHORE_V4_BASE_SEPOLIA.slice(-6)}</span>
                  <span>Omni System: {REACTIVE_SYSTEM_CONTRACT.slice(0, 12)}…{REACTIVE_SYSTEM_CONTRACT.slice(-6)}</span>
                </div>
              </div>
            </footer>
          </motion.main>
        </AnimatePresence>
      </div>
    </MotionConfig>
  );
}

export default App;
