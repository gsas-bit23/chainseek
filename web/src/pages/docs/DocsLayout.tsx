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
            <label htmlFor="docs-section-select" className="docs-mobile-nav__label">
              <BookOpen size={16} strokeWidth={1.75} /> Docs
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
                className={({ isActive }) => `docs-mobile-pill${isActive ? " is-active" : ""}`}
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
              <div className="docs-sidebar__heading">
                <BookOpen size={16} strokeWidth={1.75} />
                <span>Documentation</span>
              </div>

              <nav className="docs-sidebar__nav">
                {DOC_SECTIONS.map((s) => (
                  <NavLink
                    key={s.path}
                    to={s.path}
                    end={s.end}
                    className={({ isActive }) => `docs-sidebar__link${isActive ? " is-active" : ""}`}
                  >
                    <span>{s.title}</span>
                  </NavLink>
                ))}
              </nav>

              <div className="docs-sidebar__divider" />

              <div className="docs-sidebar__quick">
                <span className="docs-sidebar__quick-title">Quick links</span>
                <Link to="/play" className="docs-sidebar__quick-link">
                  Open Play Arena <ArrowRight size={16} strokeWidth={1.75} />
                </Link>
                <Link to="/proof" className="docs-sidebar__quick-link">
                  Latest Round Proof <ArrowRight size={16} strokeWidth={1.75} />
                </Link>
                <a
                  href="https://github.com/gsas-bit23/chainseek"
                  target="_blank"
                  rel="noreferrer"
                  className="docs-sidebar__quick-link"
                >
                  GitHub Repo <ExternalLink size={16} strokeWidth={1.75} />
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
                  <Link to={prevDoc.path} className="docs-pager__card">
                    <span className="docs-pager__dir">
                      <ArrowLeft size={16} strokeWidth={1.75} /> Previous
                    </span>
                    <strong className="docs-pager__title">{prevDoc.title}</strong>
                  </Link>
                ) : (
                  <div />
                )}
                {nextDoc ? (
                  <Link to={nextDoc.path} className="docs-pager__card docs-pager__card--next">
                    <span className="docs-pager__dir">
                      Next <ArrowRight size={16} strokeWidth={1.75} />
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
