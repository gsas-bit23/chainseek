import React from "react";
import { Link, useLocation } from "react-router-dom";
import { ArrowLeft, BookOpen } from "lucide-react";
import { PageTransition } from "../components/PageTransition";

export const NotFoundPage: React.FC = () => {
  const location = useLocation();

  return (
    <PageTransition className="page-shell">
      <section className="not-found-section">
        <div className="landing-container">
          <div className="not-found-card">
            <h1 className="not-found-card__title">Page not found</h1>
            <p className="not-found-card__desc">
              That link doesn&apos;t lead anywhere on ChainSeek.
            </p>
            <div className="not-found-card__path mono">
              <span>{location.pathname}</span>
            </div>
            <div className="not-found-card__actions">
              <Link to="/" className="btn btn--secondary">
                <ArrowLeft size={16} strokeWidth={1.75} /> Back to home
              </Link>
              <Link to="/docs" className="btn btn--ghost">
                <BookOpen size={16} strokeWidth={1.75} /> Read docs
              </Link>
            </div>
          </div>
        </div>
      </section>
    </PageTransition>
  );
};
