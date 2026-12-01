import React from "react";
import type { ThemeId } from "../types/theme";

interface BroadcastTickerProps {
  theme: ThemeId;
}

const TICKER_LINES: Record<ThemeId, string[]> = {
  sonar: [
    "LASNA HYDROPHONE ARMED · ZERO OFF-CHAIN KEEPERS",
    "SEMAPHORE v4 GROTH16 · VERIFIED ON BASE SEPOLIA",
    "SEALED BETS SINK WITHOUT A WALLET TRAIL",
    "BLOCKHASH XOR SALT · NOBODY KNOWS THE LANDING",
    "DEPOSIT ADDRESS ≠ RELAYER ≠ STEALTH PAYOUT",
    "LOSING PICKS REMAIN DARK FOREVER",
    "THREE DESTINATIONS · ONE AUTONOMOUS ORACLE",
    "TESTNET ONLY · BASE SEPOLIA · ETHEREUM SEPOLIA · UNICHAIN SEPOLIA · LASNA",
  ],
  heist: [
    "WAX-SEALED GROTH16 ENVELOPES · NO FINGERPRINTS LEFT",
    "LASNA DISPATCHES THE THROW IN ~2 SECONDS",
    "FOUR UNLINKABLE WALLETS · ONE CLEAN EXIT",
    "VAULT DOOR SWINGS OPEN ONLY FOR THE WINNING CHAIN",
    "SEALED PICKS STAY LOCKED IF YOU MISS",
    "ORIGIN BASE SEPOLIA · TARGET ETHEREUM SEPOLIA",
    "NO KEEPERS · NO BOTS · PURE REACTIVE OMNI CALLBACKS",
    "FREE TESTNETS ONLY · AUDIT EVERY HASH BELOW",
  ],
  static: [
    "CARRIER SIGNAL SCRAMBLED · SEMAPHORE v4 GROTH16",
    "LASNA INTERCEPTS ROUNDCLOSED IN ~2 SECONDS",
    "TUNE THE DESTINATION · NEVER BROADCAST YOUR WALLET",
    "STEALTH BEACON DROPPED TO A ONE-TIME ADDRESS",
    "LOSING CHANNELS STAY PURE STATIC FOREVER",
    "DEPOSITOR ≠ PROVER RELAYER ≠ CLAIM RECIPIENT",
    "BASE SEPOLIA ORIGIN · ETHEREUM SEPOLIA TARGET",
    "TESTNET TRANSMISSION · REACTIVE OMNI 5318007",
  ],
};

export const BroadcastTicker: React.FC<BroadcastTickerProps> = ({ theme }) => {
  const lines = TICKER_LINES[theme];
  const repeated = [...lines, ...lines];

  return (
    <div className={`ticker-wrap ticker-wrap--${theme}`} aria-label="In-world broadcast ticker">
      <div className="ticker-band">
        <div className="ticker-track mono">
          {repeated.map((line, i) => (
            <span key={i} className="ticker-item">
              <span>{line}</span>
              <span className="ticker-sep" aria-hidden="true">
                ✦
              </span>
            </span>
          ))}
        </div>
      </div>
    </div>
  );
};
