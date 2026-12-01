import React, { useEffect } from "react";
import { Link, NavLink, Navigate, Route, Routes, useLocation } from "react-router-dom";
import { AnimatePresence, MotionConfig } from "motion/react";
import { Wallet } from "lucide-react";
import { AppStateProvider, useAppState } from "./context/AppStateContext";
import { ChainSeekLogo } from "./components/ChainSeekLogo";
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

const NAV_LINKS: Array<{ to: string; label: string; end?: boolean }> = [
  { to: "/", label: "Home", end: true },
  { to: "/play", label: "Play" },
  { to: "/proof", label: "Proof" },
  { to: "/docs", label: "Docs" },
];

function AppShell() {
  const { game, theme, setTheme, cycleTheme } = useAppState();
  const location = useLocation();

  // Reset scroll position to top on every route transition.
  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: "instant" as ScrollBehavior });
  }, [location.pathname]);

  // Keep DocsLayout mounted smoothly while switching between /docs/* pages.
  const routeGroupKey = location.pathname.startsWith("/docs") ? "/docs" : location.pathname;

  return (
    <MotionConfig reducedMotion="user">
      <div className="theme-root" data-theme={theme}>
        {/* STICKY TOP BAR */}
        <header className="site-header">
          <div className="landing-container nav-bar">
            <Link to="/" className="nav-brand">
              <span className="nav-brand__badge" aria-hidden="true">
                <ChainSeekLogo theme={theme} size={32} decorative />
              </span>
              <span className="nav-brand__title">ChainSeek</span>
            </Link>

            <nav className="nav-links" aria-label="Primary navigation">
              {NAV_LINKS.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  className={({ isActive }) => `nav-links__item${isActive ? " is-active" : ""}`}
                >
                  {item.label}
                </NavLink>
              ))}
            </nav>

            <div className="nav-right">
              <ThemeSwitcher theme={theme} setTheme={setTheme} cycleTheme={cycleTheme} />

              <div className="nav-actions">
                <button
                  type="button"
                  className="btn btn--sm btn--primary"
                  onClick={() => void game.connectWallet()}
                >
                  <Wallet size={16} strokeWidth={1.75} />
                  {game.walletAddr
                    ? `${game.walletAddr.slice(0, 6)}...${game.walletAddr.slice(-4)}`
                    : "Connect"}
                </button>
              </div>
            </div>
          </div>

          {/* Mobile route strip */}
          <nav className="nav-mobile-strip" aria-label="Mobile navigation">
            <div className="landing-container nav-mobile-strip__inner">
              {NAV_LINKS.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  className={({ isActive }) => `nav-links__item${isActive ? " is-active" : ""}`}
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
              <Link to="/" className="site-footer__brand">
                <span className="nav-brand__badge" aria-hidden="true">
                  <ChainSeekLogo theme={theme} size={32} decorative />
                </span>
                <span className="site-footer__title">ChainSeek</span>
              </Link>
              <span className="site-footer__dot" aria-hidden="true">
                ·
              </span>
              <span className="site-footer__tag">Testnets only</span>
            </div>
            <nav className="site-footer__nav" aria-label="Footer navigation">
              {NAV_LINKS.map((item) => (
                <Link key={item.to} to={item.to} className="site-footer__nav-link">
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
