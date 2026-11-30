import React, { useEffect } from "react";
import { Link, NavLink, Route, Routes, useLocation } from "react-router-dom";
import {
  AnimatePresence,
  MotionConfig,
  motion,
  useReducedMotion,
  useScroll,
  useSpring,
} from "motion/react";
import { Compass, Radio, Tv, Wallet } from "lucide-react";
import { REACTIVE_SYSTEM_CONTRACT, SEMAPHORE_V4_BASE_SEPOLIA } from "./config/chains";
import { AppStateProvider, useAppState } from "./context/AppStateContext";
import { MagneticCursor } from "./components/MagneticCursor";
import { ThemeSwitcher } from "./components/ThemeSwitcher";
import { HomePage } from "./pages/HomePage";
import { PlayPage } from "./pages/PlayPage";
import { ChainsPage } from "./pages/ChainsPage";
import { HowItWorksPage } from "./pages/HowItWorksPage";
import { ProofPage } from "./pages/ProofPage";
import { NotFoundPage } from "./pages/NotFoundPage";
import type { ThemeId } from "./types/theme";

const BRAND_ICON: Record<ThemeId, React.ReactNode> = {
  sonar: <Radio size={17} />,
  heist: <Compass size={17} />,
  static: <Tv size={17} />,
};

const NAV_LINKS: Array<{ to: string; label: string; end?: boolean }> = [
  { to: "/", label: "Hunt", end: true },
  { to: "/chains", label: "Chains" },
  { to: "/how-it-works", label: "How it works" },
  { to: "/play", label: "Play" },
  { to: "/proof", label: "Proof" },
];

function AppShell() {
  const { game, theme, setTheme, cycleTheme } = useAppState();
  const prefersReduced = useReducedMotion() ?? false;
  const location = useLocation();

  const { scrollYProgress } = useScroll();
  const smoothProgress = useSpring(scrollYProgress, {
    stiffness: 240,
    damping: 32,
    restDelta: 0.001,
  });

  // Reset scroll position to top on every route transition.
  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: "instant" as ScrollBehavior });
  }, [location.pathname]);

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

        {/* STICKY CINEMATIC HEADER */}
        <header className="site-header">
          <div className="transmission-bar">
            <div className="landing-container transmission-bar__inner mono">
              <span className="transmission-bar__text">
                <span className="transmission-dot" aria-hidden="true" />
                TESTNET TRANSMISSION · BASE SEPOLIA · ETHEREUM SEPOLIA · REACTIVE LASNA
              </span>
              <Link to="/proof" className="transmission-bar__link" data-magnetic="true">
                Round #2 Proof →
              </Link>
            </div>
          </div>

          <div className="landing-container nav-bar">
            <Link to="/" className="nav-brand" data-magnetic="true">
              <span className="nav-brand__badge">{BRAND_ICON[theme]}</span>
              <span className="nav-brand__copy">
                <span className="nav-brand__title">ChainSeek</span>
                <span className="nav-brand__sub mono">ZK Cross-Chain Hunt</span>
              </span>
            </Link>

            <nav className="nav-links" aria-label="Primary navigation">
              {NAV_LINKS.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  className={({ isActive }) => `nav-links__item mono${isActive ? " is-active" : ""}`}
                  data-magnetic="true"
                >
                  {item.label}
                </NavLink>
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

          {/* Compact mobile/tablet route strip (visible when inline nav collapses <= 1180px) */}
          <nav className="nav-mobile-strip" aria-label="Mobile navigation">
            <div className="landing-container nav-mobile-strip__inner">
              {NAV_LINKS.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  className={({ isActive }) => `nav-links__item mono${isActive ? " is-active" : ""}`}
                >
                  {item.label}
                </NavLink>
              ))}
            </div>
          </nav>
        </header>

        {/* ROUTED PAGE CONTENT */}
        <main className="landing-main">
          <AnimatePresence mode="wait">
            <Routes location={location} key={location.pathname}>
              <Route path="/" element={<HomePage />} />
              <Route path="/play" element={<PlayPage />} />
              <Route path="/chains" element={<ChainsPage />} />
              <Route path="/how-it-works" element={<HowItWorksPage />} />
              <Route path="/proof" element={<ProofPage />} />
              <Route path="*" element={<NotFoundPage />} />
            </Routes>
          </AnimatePresence>
        </main>

        {/* PERSISTENT FOOTER */}
        <footer className="site-footer">
          <div className="landing-container site-footer__inner">
            <div className="site-footer__brand">
              <Link to="/" className="site-footer__title">
                ChainSeek
              </Link>
              <p className="site-footer__credit">
                Built during the <strong>Reactive Omni Buildathon (Nov–Dec 2026)</strong> · Track: Set It and
                Forget It (4789). Free testnets only.
              </p>
              <nav className="site-footer__nav mono" aria-label="Footer navigation">
                {NAV_LINKS.map((item) => (
                  <Link key={item.to} to={item.to} className="site-footer__nav-link" data-magnetic="true">
                    {item.label}
                  </Link>
                ))}
              </nav>
            </div>
            <div className="mono site-footer__meta">
              <span>
                Semaphore v4: {SEMAPHORE_V4_BASE_SEPOLIA.slice(0, 12)}…{SEMAPHORE_V4_BASE_SEPOLIA.slice(-6)}
              </span>
              <span>
                Omni System: {REACTIVE_SYSTEM_CONTRACT.slice(0, 12)}…{REACTIVE_SYSTEM_CONTRACT.slice(-6)}
              </span>
            </div>
          </div>
        </footer>
      </div>
    </MotionConfig>
  );
}

export function App() {
  return (
    <AppStateProvider>
      <AppShell />
    </AppStateProvider>
  );
}

export default App;
