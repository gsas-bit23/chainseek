import React from "react";
import { Link } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import type { ThemeId } from "../types/theme";
import { Reveal } from "./Reveal";

interface FinalCtaProps {
  theme: ThemeId;
  secondaryTo?: string;
  secondaryLabel?: string;
}

const COPY: Record<ThemeId, { main: string; accent: string; note: string }> = {
  sonar: {
    main: "The next ping is already ",
    accent: "underway.",
    note: "Testnet only · Generate a real Groth16 proof in your browser or connect on Base Sepolia.",
  },
  heist: {
    main: "The vault blueprints are ",
    accent: "on the table.",
    note: "Testnet only · Seal a zero-knowledge envelope in Sandbox mode or live on Base Sepolia.",
  },
  static: {
    main: "The hidden carrier is ",
    accent: "live on air.",
    note: "Testnet only · Broadcast a real Semaphore v4 proof in-browser or connect on Base Sepolia.",
  },
};

export const FinalCta: React.FC<FinalCtaProps> = ({
  theme,
  secondaryTo = "/proof",
  secondaryLabel = "Inspect latest round",
}) => {
  const c = COPY[theme];

  return (
    <section className="final-cta-section">
      <div className="landing-container">
        <Reveal>
          <div className="final-cta hud hud--accent">
            <div className="final-cta__grid-bg" aria-hidden="true" />
            <div className="final-cta__inner">
              <h2 className="final-cta__title">
                {c.main}
                <span className="serif-accent">{c.accent}</span>
              </h2>
              <div className="final-cta__right">
                <p className="final-cta__note mono">{c.note}</p>
                <div className="final-cta__actions">
                  <Link to="/play" className="btn btn--primary btn--lg" data-magnetic="true">
                    Enter the hunt <ArrowRight size={16} />
                  </Link>
                  <Link to={secondaryTo} className="btn btn--outline btn--lg" data-magnetic="true">
                    {secondaryLabel} <ArrowRight size={15} />
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </Reveal>
      </div>
    </section>
  );
};
