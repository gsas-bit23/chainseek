import React from "react";
import { ArrowUpRight, Radio } from "lucide-react";
import { DEPLOYED } from "../config/chains";
import type { ThemeId } from "../types/theme";
import { Reveal } from "./Reveal";
import { SectionHeading } from "./SectionHeading";

interface ChainsSectionProps {
  theme: ThemeId;
}

interface TerritoryCard {
  index: string;
  codename: string;
  name: string;
  chainId: string;
  roleBadge: string;
  tagline: string;
  description: string;
  contractLabel: string;
  contractAddress: string;
  explorerUrl: string;
  isOracle?: boolean;
}

const CARDS: TerritoryCard[] = [
  {
    index: "01",
    codename: "DESTINATION · ORIGIN",
    name: "Base Sepolia",
    chainId: "84532",
    roleBadge: "Betting Target + Game Origin",
    tagline: "Where the pot pools—and where the first shadow drops.",
    description:
      "Hosts ChainSeekGame, the canonical Semaphore v4 Groth16 verifier, and TreasureVault [0]. Deposits enter here, sealed proofs verify here, and some throws land right back on this floor.",
    contractLabel: "TreasureVault [0]",
    contractAddress: DEPLOYED.vaultBase,
    explorerUrl: `https://sepolia.basescan.org/address/${DEPLOYED.vaultBase}`,
  },
  {
    index: "02",
    codename: "DESTINATION · FAR WIRE",
    name: "Ethereum Sepolia",
    chainId: "11155111",
    roleBadge: "Cross-Chain Betting Target",
    tagline: "The distant vault across the open wire.",
    description:
      "Hosts TreasureVault [1] on Ethereum's L1 testnet. When the reactive dice select index 1, an authenticated Omni callback crosses the wire to the vault here. (Its beacon currently runs out of callback gas on Sepolia; the round still settles. See the docs.)",
    contractLabel: "TreasureVault [1]",
    contractAddress: DEPLOYED.vaultEth,
    explorerUrl: `https://sepolia.etherscan.io/address/${DEPLOYED.vaultEth}`,
  },
  {
    index: "03",
    codename: "DESTINATION · NEW WIRE",
    name: "Unichain Sepolia",
    chainId: "1301",
    roleBadge: "Cross-Chain Betting Target",
    tagline: "The newest vault on the board.",
    description:
      "Hosts TreasureVault [3] behind Unichain Sepolia's official Reactive callback proxy. When the dice select index 3, the authenticated callback lands the treasure beacon on a one-time stealth address here.",
    contractLabel: "TreasureVault [3]",
    contractAddress: DEPLOYED.vaultUnichain,
    explorerUrl: `https://sepolia.uniscan.xyz/address/${DEPLOYED.vaultUnichain}`,
  },
  {
    index: "ORACLE",
    codename: "REACTIVE DISPATCHER · NOT A BET TARGET",
    name: "Reactive Lasna",
    chainId: "5318007",
    roleBadge: "Autonomous Reactive Oracle",
    tagline: "The blind croupier that hides the throw.",
    description:
      "Hosts ChainSeekReactive on Reactive Network Omni. It listens for RoundClosed on Base Sepolia, computes the winning destination and one-time stealth address from blockhash ⊕ salt, and fires both callbacks with zero off-chain bots.",
    contractLabel: "ChainSeekReactive (RSC)",
    contractAddress: DEPLOYED.rscAddress,
    explorerUrl: `https://lasna.reactscan.net/address/${DEPLOYED.rscAddress}`,
    isOracle: true,
  },
];

const COPY: Record<ThemeId, { eyebrow: string; titleMain: string; titleAccent: string; desc: string }> = {
  sonar: {
    eyebrow: "The hunting ground",
    titleMain: "Three trenches.",
    titleAccent: "One silent oracle.",
    desc: "Seekers bet on which destination chain catches the treasure transaction. Reactive Lasna does not take bets—it listens from the deep, computes the hidden landing, and triggers the callbacks autonomously.",
  },
  heist: {
    eyebrow: "Target dossiers",
    titleMain: "Three vaults.",
    titleAccent: "One unseen dispatcher.",
    desc: "Mark Base Sepolia, Ethereum Sepolia, or Unichain Sepolia on your sealed blueprint. Reactive Lasna stays above the board—hosting the autonomous reactive contract that cracks the lock and routes the drop.",
  },
  static: {
    eyebrow: "Active frequencies",
    titleMain: "Three channels.",
    titleAccent: "One ghost relay.",
    desc: "Predict which carrier locks the treasure beacon. Reactive Lasna is the relay tower—intercepting RoundClosed on-chain and beaming authenticated callbacks to the winning chain.",
  },
};

export const ChainsSection: React.FC<ChainsSectionProps> = ({ theme }) => {
  const c = COPY[theme];

  return (
    <section id="chains" className="landing-section landing-section--bordered">
      <div className="landing-container">
        <Reveal>
          <SectionHeading
            index="01"
            eyebrow={c.eyebrow}
            title={
              <>
                {c.titleMain}{" "}
                <span className="serif-accent">{c.titleAccent}</span>
              </>
            }
            description={c.desc}
          />
        </Reveal>

        <div className="territory-grid">
          {CARDS.map((card, i) => (
            <Reveal key={card.name} delay={i * 0.08} className="territory-reveal">
              <article
                className={`territory-card hud ${card.isOracle ? "territory-card--oracle hud--accent" : ""}`}
              >
                <div className="territory-card__top mono">
                  <span className="territory-card__idx">
                    {card.isOracle ? (
                      <span className="territory-card__oracle-badge">
                        <Radio size={12} /> {card.index}
                      </span>
                    ) : (
                      card.index
                    )}
                  </span>
                  <span className="territory-card__chain">CHAIN {card.chainId}</span>
                </div>

                <div className="territory-card__codename mono">{card.codename}</div>
                <h3 className="territory-card__name">{card.name}</h3>
                <p className="territory-card__tagline serif-accent">{card.tagline}</p>
                <p className="territory-card__body">{card.description}</p>

                <div className="territory-card__foot">
                  <div>
                    <div className="territory-card__role mono">{card.roleBadge}</div>
                    <div className="territory-card__addr mono">
                      {card.contractLabel} · {card.contractAddress.slice(0, 8)}…{card.contractAddress.slice(-6)}
                    </div>
                  </div>
                  <a
                    href={card.explorerUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="territory-card__link mono"
                    aria-label={`Inspect ${card.name} contract on block explorer`}
                    data-magnetic="true"
                  >
                    Explorer <ArrowUpRight size={14} />
                  </a>
                </div>
              </article>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
};
