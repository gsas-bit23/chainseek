import React from "react";
import { Link, useLocation } from "react-router-dom";
import { ArrowLeft, ArrowRight, BookOpen } from "lucide-react";
import { useAppState } from "../context/AppStateContext";
import { PageTransition } from "../components/PageTransition";
import type { ThemeId } from "../types/theme";

const COPY: Record<ThemeId, { title: string; accent: string }> = {
  sonar: { title: "No sonar echo.", accent: "Dead water." },
  heist: { title: "Blueprint missing.", accent: "Wrong vault." },
  static: { title: "Dead frequency.", accent: "Pure static." },
};

export const NotFoundPage: React.FC = () => {
  const { theme } = useAppState();
  const location = useLocation();
  const c = COPY[theme];

  return (
    <PageTransition className="page-shell">
      <section className="not-found-section">
        <div className="landing-container">
          <div className="not-found-card hud hud--accent">
            <div className="not-found-card__code mono">404</div>
            <h1 className="not-found-card__title">
              {c.title} <span className="serif-accent">{c.accent}</span>
            </h1>
            <div className="not-found-card__path mono">
              <span>{location.pathname}</span>
            </div>
            <div className="not-found-card__actions">
              <Link to="/" className="btn btn--primary" data-magnetic="true">
                <ArrowLeft size={15} /> Home
              </Link>
              <Link to="/play" className="btn btn--outline" data-magnetic="true">
                Play <ArrowRight size={15} />
              </Link>
              <Link to="/docs" className="btn btn--ghost" data-magnetic="true">
                <BookOpen size={14} /> Docs
              </Link>
            </div>
          </div>
        </div>
      </section>
    </PageTransition>
  );
};
