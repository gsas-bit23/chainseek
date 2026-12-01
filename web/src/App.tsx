import React, { useEffect } from "react";
import { Link, NavLink, Navigate, Route, Routes, useLocation } from "react-router-dom";
import {
  AnimatePresence,
  MotionConfig,
  motion,
  useReducedMotion,
  useScroll,
  useSpring,
} from "motion/react";
import { Compass, Radio, Tv, Wallet } from "lucide-react";
import { AppStateProvider, useAppState } from "./context/AppStateContext";
import { MagneticCursor } from "./components/MagneticCursor";
import { ThemeSwitcher } from "./components/ThemeSwitcher";
import { HomePage } from "./pages/HomePage";
import { PlayPage } from "./pages/PlayPage";
import { ProofPage } from "./pages/ProofPage";
import { NotFoundPage } from "./pages/NotFoundPage";
import { DocsLayout } from "./pages/docs/DocsLayout";
import { DocsOverviewPage } from "./pages/docs/DocsOverviewPage";
import { DocsHowItWorksPage } from "./pages/docs/DocsHowItWorksPage";
import { DocsPrivacyPage } from "./pages/docs/DocsPrivacyPage";
import { DocsChainsPage } from "./pages/docs/DocsChainsPage";
import { DocsContractsPage } from "./pages/docs/DocsContractsPage";
import { DocsFaqPage } from "./pages/docs/DocsFaqPage";
import { DocsMainnetPage } from "./pages/docs/DocsMainnetPage";
import type { ThemeId } from "./types/theme";

const BRAND_ICON: Record<ThemeId, React.ReactNode> = {
  sonar: <Radio size={16} />,
  heist: <Compass size={16} />,
  static: <Tv size={16} />,
};

const NAV_LINKS: Array<{ to: string; label: string; end?: boolean }> = [
  { to: "/", label: "Home", end: true },
  { to: "/play", label: "Play" },
  { to: "/proof", label: "Proof" },
  { to: "/docs", label: "Docs" },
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

  // Keep DocsLayout mounted smoothly while switching between /docs/* pages.
  const routeGroupKey = location.pathname.startsWith("/docs") ? "/docs" : location.pathname;

  return (
    <MotionConfig reducedMotion="user">
      <div className={`theme-root theme-root--${theme} grain`} data-theme={theme}>
        {/* Scroll-linked top hairline */}
        <motion.div
          className="scroll-progress"
          style={{ scaleX: smoothProgress, transformOrigin: "0% 50%" }}
          aria-hidden="true"
        />

        {/* Ambient theme texture */}
        <div className={`theme-backdrop theme-backdrop--${theme}`} aria-hidden="true" />

        {/* Magnetic cursor (disabled on touch and prefers-reduced-motion) */}
        <MagneticCursor theme={theme} reducedMotion={prefersReduced} />

        {/* SLIM STICKY HEADER */}
        <header className="site-header">
          <div className="landing-container nav-bar">
            <Link to="/" className="nav-brand" data-magnetic="true">
              <span className="nav-brand__badge">{BRAND_ICON[theme]}</span>
              <span className="nav-brand__title">ChainSeek</span>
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
                  title={
                    game.mode === "sandbox"
                      ? "Switch to Live Base Sepolia mode"
                      : "Switch to Browser ZK Sandbox (no gas)"
                  }
                  data-magnetic="true"
                >
                  {game.mode === "sandbox" ? "Sandbox" : "Live"}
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

          {/* Compact mobile/tablet route strip */}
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
            <Routes location={location} key={routeGroupKey}>
              <Route path="/" element={<HomePage />} />
              <Route path="/play" element={<PlayPage />} />
              <Route path="/proof" element={<ProofPage />} />

              {/* Path-based Documentation */}
              <Route path="/docs" element={<DocsLayout />}>
                <Route index element={<DocsOverviewPage />} />
                <Route path="how-it-works" element={<DocsHowItWorksPage />} />
                <Route path="privacy" element={<DocsPrivacyPage />} />
                <Route path="chains" element={<DocsChainsPage />} />
                <Route path="contracts" element={<DocsContractsPage />} />
                <Route path="mainnet" element={<DocsMainnetPage />} />
                <Route path="faq" element={<DocsFaqPage />} />
                <Route path="*" element={<Navigate to="/docs" replace />} />
              </Route>

              {/* Bookmark redirects */}
              <Route path="/chains" element={<Navigate to="/docs/chains" replace />} />
              <Route path="/how-it-works" element={<Navigate to="/docs/how-it-works" replace />} />

              <Route path="*" element={<NotFoundPage />} />
            </Routes>
          </AnimatePresence>
        </main>

        {/* MINIMAL FOOTER */}
        <footer className="site-footer">
          <div className="landing-container site-footer__inner">
            <div className="site-footer__left">
              <Link to="/" className="site-footer__title">
                ChainSeek
              </Link>
              <span className="site-footer__dot" aria-hidden="true">
                ·
              </span>
              <span className="site-footer__tag mono">Testnets only</span>
            </div>
            <nav className="site-footer__nav mono" aria-label="Footer navigation">
              {NAV_LINKS.map((item) => (
                <Link key={item.to} to={item.to} className="site-footer__nav-link" data-magnetic="true">
                  {item.label}
                </Link>
              ))}
            </nav>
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
