import React from "react";
import { Link, NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { ArrowLeft, ArrowRight, BookOpen, ExternalLink } from "lucide-react";
import { PageTransition } from "../../components/PageTransition";
import { DOC_SECTIONS } from "./docsNav";

export const DocsLayout: React.FC = () => {
  const location = useLocation();
  const navigate = useNavigate();

  const normalizedPath =
    location.pathname.length > 1 && location.pathname.endsWith("/")
      ? location.pathname.slice(0, -1)
      : location.pathname;

  const currentIdx = DOC_SECTIONS.findIndex((s) => s.path === normalizedPath);
  const prevDoc = currentIdx > 0 ? DOC_SECTIONS[currentIdx - 1] : null;
  const nextDoc = currentIdx >= 0 && currentIdx < DOC_SECTIONS.length - 1 ? DOC_SECTIONS[currentIdx + 1] : null;

  return (
    <PageTransition className="page-shell">
      <div className="landing-container docs-shell">
        {/* Mobile / tablet compact section nav */}
        <div className="docs-mobile-nav">
          <div className="docs-mobile-nav__row">
            <label htmlFor="docs-section-select" className="docs-mobile-nav__label mono">
              <BookOpen size={13} /> Docs
            </label>
            <select
              id="docs-section-select"
              className="docs-mobile-nav__select"
              value={currentIdx >= 0 ? DOC_SECTIONS[currentIdx].path : "/docs"}
              onChange={(e) => navigate(e.target.value)}
            >
              {DOC_SECTIONS.map((s) => (
                <option key={s.path} value={s.path}>
                  {s.title}
                </option>
              ))}
            </select>
          </div>
          <nav className="docs-mobile-pills" aria-label="Documentation sections">
            {DOC_SECTIONS.map((s) => (
              <NavLink
                key={s.path}
                to={s.path}
                end={s.end}
                className={({ isActive }) => `docs-mobile-pill mono${isActive ? " is-active" : ""}`}
              >
                {s.shortTitle}
              </NavLink>
            ))}
          </nav>
        </div>

        <div className="docs-grid">
          {/* Desktop sticky sidebar */}
          <aside className="docs-sidebar" aria-label="Documentation navigation">
            <div className="docs-sidebar__sticky">
              <div className="docs-sidebar__heading mono">
                <BookOpen size={13} />
                <span>Documentation</span>
              </div>

              <nav className="docs-sidebar__nav">
                {DOC_SECTIONS.map((s) => (
                  <NavLink
                    key={s.path}
                    to={s.path}
                    end={s.end}
                    className={({ isActive }) => `docs-sidebar__link${isActive ? " is-active" : ""}`}
                    data-magnetic="true"
                  >
                    <span>{s.title}</span>
                  </NavLink>
                ))}
              </nav>

              <div className="docs-sidebar__divider" />

              <div className="docs-sidebar__quick">
                <span className="docs-sidebar__quick-title mono">Quick links</span>
                <Link to="/play" className="docs-sidebar__quick-link" data-magnetic="true">
                  Open Play Arena <ArrowRight size={13} />
                </Link>
                <Link to="/proof" className="docs-sidebar__quick-link" data-magnetic="true">
                  Latest Round Proof <ArrowRight size={13} />
                </Link>
                <a
                  href="https://github.com/gsas-bit23/chainseek"
                  target="_blank"
                  rel="noreferrer"
                  className="docs-sidebar__quick-link"
                  data-magnetic="true"
                >
                  GitHub Repo <ExternalLink size={12} />
                </a>
              </div>
            </div>
          </aside>

          {/* Main documentation article */}
          <article className="docs-content">
            <Outlet />

            {(prevDoc || nextDoc) && (
              <nav className="docs-pager" aria-label="Documentation pagination">
                {prevDoc ? (
                  <Link to={prevDoc.path} className="docs-pager__card" data-magnetic="true">
                    <span className="docs-pager__dir mono">
                      <ArrowLeft size={12} /> Previous
                    </span>
                    <strong className="docs-pager__title">{prevDoc.title}</strong>
                  </Link>
                ) : (
                  <div />
                )}
                {nextDoc ? (
                  <Link to={nextDoc.path} className="docs-pager__card docs-pager__card--next" data-magnetic="true">
                    <span className="docs-pager__dir mono">
                      Next <ArrowRight size={12} />
                    </span>
                    <strong className="docs-pager__title">{nextDoc.title}</strong>
                  </Link>
                ) : (
                  <div />
                )}
              </nav>
            )}
          </article>
        </div>
      </div>
    </PageTransition>
  );
};
