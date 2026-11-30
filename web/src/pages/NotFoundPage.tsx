import React from "react";
import { Link, useLocation } from "react-router-dom";
import { ArrowLeft, ArrowRight, Radio } from "lucide-react";
import { useAppState } from "../context/AppStateContext";
import { PageTransition } from "../components/PageTransition";
import type { ThemeId } from "../types/theme";

const COPY: Record<
  ThemeId,
  {
    code: string;
    eyebrow: string;
    titleMain: string;
    titleAccent: string;
    line: string;
  }
> = {
  sonar: {
    code: "404",
    eyebrow: "HYDROPHONE · NO RETURN PING",
    titleMain: "Nothing down here.",
    titleAccent: "Dead water.",
    line: "This bearing returned zero sonar echo. Surface back to the hunt or jump straight into the live arena.",
  },
  heist: {
    code: "404",
    eyebrow: "DOSSIER · REDACTED PAGE",
    titleMain: "Blueprint missing.",
    titleAccent: "Wrong vault.",
    line: "Whoever cleared this folder didn't leave a forwarding address. Head back to headquarters or enter the arena.",
  },
  static: {
    code: "404",
    eyebrow: "CARRIER LOST · DEAD FREQUENCY",
    titleMain: "Nothing on this band.",
    titleAccent: "Pure static.",
    line: "No active treasure broadcast is transmitting on this path. Retune to the home frequency or launch the arena.",
  },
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
            <div className="not-found-card__eyebrow mono">
              <Radio size={13} />
              <span>{c.eyebrow}</span>
            </div>
            <div className="not-found-card__code mono">{c.code}</div>
            <h1 className="not-found-card__title">
              {c.titleMain} <span className="serif-accent">{c.titleAccent}</span>
            </h1>
            <p className="not-found-card__line">{c.line}</p>
            <div className="not-found-card__path mono">
              REQUESTED PATH: <span>{location.pathname}</span>
            </div>
            <div className="not-found-card__actions">
              <Link to="/" className="btn btn--primary btn--lg" data-magnetic="true">
                <ArrowLeft size={16} /> Back to Hunt
              </Link>
              <Link to="/play" className="btn btn--outline btn--lg" data-magnetic="true">
                Open Play Arena <ArrowRight size={15} />
              </Link>
            </div>
          </div>
        </div>
      </section>
    </PageTransition>
  );
};
