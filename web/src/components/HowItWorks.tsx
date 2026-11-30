import React from "react";
import { EyeOff, Fingerprint, Radio, ShieldCheck } from "lucide-react";
import type { ThemeId } from "../types/theme";
import { Reveal } from "./Reveal";
import { SectionHeading } from "./SectionHeading";

interface HowItWorksProps {
  theme: ThemeId;
}

const BEATS = [
  {
    num: "01",
    icon: Fingerprint,
    title: "Join anonymously",
    body: "Enter the round with a uniform 0.0005 ETH stake and a fresh Semaphore v4 identity commitment—never tying your deposit to a future guess.",
  },
  {
    num: "02",
    icon: ShieldCheck,
    title: "Place a sealed ZK bet",
    body: "Prove group membership in-browser with Groth16 and commit your hidden chain pick plus a fresh payout address from any unrelated relayer.",
  },
  {
    num: "03",
    icon: Radio,
    title: "The reactive throw lands",
    body: "When the round closes, Reactive Lasna intercepts RoundClosed, rolls the target from blockhash ⊕ salt, and lands the treasure tx on the winning chain.",
  },
  {
    num: "04",
    icon: EyeOff,
    title: "Claim and vanish",
    body: "Only winners reveal—from any clean wallet—splitting the pot into a fresh unlinkable address while every losing guess stays sealed forever.",
  },
];

const SUB: Record<ThemeId, { eyebrow: string; accent: string }> = {
  sonar: { eyebrow: "How the hunt runs", accent: "Vanish." },
  heist: { eyebrow: "The four-step job", accent: "Walk clean." },
  static: { eyebrow: "Broadcast sequence", accent: "Cut the wire." },
};

export const HowItWorks: React.FC<HowItWorksProps> = ({ theme }) => {
  const s = SUB[theme];

  return (
    <section id="how" className="landing-section">
      <div className="landing-container">
        <Reveal>
          <SectionHeading
            index="02"
            eyebrow={s.eyebrow}
            title={
              <>
                Join. Seal. Throw. <span className="serif-accent">{s.accent}</span>
              </>
            }
            description="Four cryptographic beats. No off-chain bots, no central server holding your pick, and no on-chain bridge between who entered and who got paid."
          />
        </Reveal>

        <div className="beats-grid">
          {BEATS.map((beat, i) => {
            const Icon = beat.icon;
            return (
              <Reveal key={beat.num} delay={i * 0.07} className="beat-reveal">
                <div className="beat-card">
                  <div className="beat-card__top">
                    <Icon size={22} strokeWidth={1.5} className="beat-card__icon" />
                    <span className="beat-card__num mono">{beat.num}</span>
                  </div>
                  <div className="beat-card__content">
                    <h3 className="beat-card__title">{beat.title}</h3>
                    <p className="beat-card__body">{beat.body}</p>
                  </div>
                </div>
              </Reveal>
            );
          })}
        </div>
      </div>
    </section>
  );
};
