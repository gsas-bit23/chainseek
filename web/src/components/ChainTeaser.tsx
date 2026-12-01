import React from "react";
import { Link } from "react-router-dom";
import { ArrowRight, Radio } from "lucide-react";
import type { ThemeId } from "../types/theme";
import { Reveal } from "./Reveal";
import { SectionHeading } from "./SectionHeading";

interface ChainTeaserProps {
  theme: ThemeId;
}

const TEASER_ITEMS = [
  {
    index: "01",
    name: "Base Sepolia",
    chainId: "84532",
    role: "Destination + Origin",
    summary: "Hosts ChainSeekGame, Semaphore v4 Groth16 verifier, and TreasureVault [0].",
  },
  {
    index: "02",
    name: "Ethereum Sepolia",
    chainId: "11155111",
    role: "Cross-Chain Target",
    summary: "Hosts TreasureVault [1] across the wire—catching index-1 reactive drops.",
  },
  {
    index: "03",
    name: "Unichain Sepolia",
    chainId: "1301",
    role: "Cross-Chain Target",
    summary: "Hosts TreasureVault [3] behind Unichain's Reactive callback proxy.",
  },
  {
    index: "ORACLE",
    name: "Reactive Lasna",
    chainId: "5318007",
    role: "Autonomous Oracle · Not a Bet Target",
    summary: "Listens for RoundClosed, rolls the landing chain, and fires both callbacks.",
    isOracle: true,
  },
];

const COPY: Record<ThemeId, { eyebrow: string; titleMain: string; titleAccent: string }> = {
  sonar: {
    eyebrow: "The hunting ground",
    titleMain: "Three trenches.",
    titleAccent: "One silent oracle.",
  },
  heist: {
    eyebrow: "Target dossiers",
    titleMain: "Three vaults.",
    titleAccent: "One unseen dispatcher.",
  },
  static: {
    eyebrow: "Active frequencies",
    titleMain: "Three channels.",
    titleAccent: "One ghost relay.",
  },
};

export const ChainTeaser: React.FC<ChainTeaserProps> = ({ theme }) => {
  const c = COPY[theme];

  return (
    <section className="landing-section landing-section--bordered chain-teaser-section">
      <div className="landing-container">
        <Reveal className="chain-teaser__head">
          <SectionHeading
            index="01"
            eyebrow={c.eyebrow}
            title={
              <>
                {c.titleMain} <span className="serif-accent">{c.titleAccent}</span>
              </>
            }
          />
          <div className="chain-teaser__actions">
            <Link to="/chains" className="btn btn--outline" data-magnetic="true">
              All chains & contracts <ArrowRight size={15} />
            </Link>
          </div>
        </Reveal>

        <div className="chain-teaser-grid">
          {TEASER_ITEMS.map((item, i) => (
            <Reveal key={item.name} delay={i * 0.06} className="chain-teaser-reveal">
              <div
                className={`chain-teaser-card hud ${
                  item.isOracle ? "chain-teaser-card--oracle hud--accent" : ""
                }`}
              >
                <div className="chain-teaser-card__top mono">
                  {item.isOracle ? (
                    <span className="territory-card__oracle-badge">
                      <Radio size={11} /> {item.index}
                    </span>
                  ) : (
                    <span className="chain-teaser-card__idx">{item.index}</span>
                  )}
                  <span className="chain-teaser-card__chain">CHAIN {item.chainId}</span>
                </div>
                <h3 className="chain-teaser-card__name">{item.name}</h3>
                <div className="chain-teaser-card__role mono">{item.role}</div>
                <p className="chain-teaser-card__summary">{item.summary}</p>
              </div>
            </Reveal>
          ))}
        </div>

        <Reveal delay={0.14} className="chain-teaser__foot">
          <div className="chain-teaser__foot-links">
            <Link to="/play" className="btn btn--primary" data-magnetic="true">
              Enter the hunt <ArrowRight size={15} />
            </Link>
            <Link to="/how-it-works" className="btn btn--ghost" data-magnetic="true">
              How it works <ArrowRight size={14} />
            </Link>
          </div>
        </Reveal>
      </div>
    </section>
  );
};
