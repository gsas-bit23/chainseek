import React, { useEffect, useRef, useState } from "react";
import { motion } from "motion/react";
import { ExternalLink, RadioTower, Terminal, Zap } from "lucide-react";
import { TARGET_CHAINS } from "../config/chains";
import type { ChainSeekGameController } from "../types/theme";

interface SignalStaticStageProps {
  game: ChainSeekGameController;
  reducedMotion: boolean;
}

const GLYPH_POOL = "0123456789ABCDEF∑§∆ø#¥λΩΨЖ⚡░▒▓";

function randomGlyphs(len: number): string {
  let out = "";
  for (let i = 0; i < len; i++) {
    out += GLYPH_POOL[Math.floor(Math.random() * GLYPH_POOL.length)];
  }
  return out;
}

export const SignalStaticStage: React.FC<SignalStaticStageProps> = ({ game, reducedMotion }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const { round, selectedChain, pulses, latestBet } = game;
  const [cipherText, setCipherText] = useState("∑0x9F∆§4A#λ7E2CΩΨ81B0");
  const [glitching, setGlitching] = useState(false);
  const [wipeKey, setWipeKey] = useState(0);

  // Scrambling encrypted glyphs for active sealed bet
  useEffect(() => {
    if (reducedMotion) {
      setCipherText(
        latestBet ? `0x${latestBet.sealedMessage.slice(0, 18)}...` : "0xZK9F∆§4A#λ7E2CΩΨ81B0"
      );
      return;
    }
    const id = window.setInterval(() => {
      if (document.hidden) return;
      const prefix = latestBet ? `ZK#${latestBet.roundId}·` : "CIPHER·";
      setCipherText(`${prefix}${randomGlyphs(18)}`);
    }, 95);
    return () => window.clearInterval(id);
  }, [latestBet, reducedMotion]);

  // Trigger glitch burst + scanline wipe on close/reveal/demo pulse
  useEffect(() => {
    if (pulses.closeSeq > 0 || pulses.revealSeq > 0 || pulses.betSeq > 0) {
      setWipeKey((k) => k + 1);
      if (!reducedMotion) {
        setGlitching(true);
        const timer = window.setTimeout(() => setGlitching(false), 620);
        return () => window.clearTimeout(timer);
      }
    }
  }, [pulses.closeSeq, pulses.revealSeq, pulses.betSeq, reducedMotion]);

  // Procedural CRT TV static noise canvas (pauses on tab hidden, static frame on reducedMotion)
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d", { alpha: false });
    if (!ctx) return;

    const nw = 180;
    const nh = 96;
    canvas.width = nw;
    canvas.height = nh;
    const img = ctx.createImageData(nw, nh);
    const data = img.data;

    let rafId = 0;
    let lastTick = 0;
    let hidden = document.hidden;

    const renderNoise = (ts: number) => {
      if (!reducedMotion && ts - lastTick < 42) {
        rafId = requestAnimationFrame(renderNoise);
        return;
      }
      lastTick = ts;

      for (let i = 0; i < data.length; i += 4) {
        const v = Math.random() * 58;
        const greenTint = Math.random() > 0.94 ? 38 : 6;
        data[i] = v * 0.72;
        data[i + 1] = Math.min(255, v * 0.92 + greenTint);
        data[i + 2] = v * 0.85;
        data[i + 3] = 255;
      }
      ctx.putImageData(img, 0, 0);

      // Subtle CRT rolling sync bar
      const barY = Math.floor(((ts * 0.04) % nh));
      ctx.fillStyle = "rgba(57, 255, 20, 0.14)";
      ctx.fillRect(0, barY, nw, 4);

      if (!hidden && !reducedMotion) {
        rafId = requestAnimationFrame(renderNoise);
      }
    };

    const onVisibility = () => {
      hidden = document.hidden;
      if (!hidden && !reducedMotion) {
        rafId = requestAnimationFrame(renderNoise);
      }
    };
    document.addEventListener("visibilitychange", onVisibility);

    renderNoise(0);
    return () => {
      cancelAnimationFrame(rafId);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [reducedMotion]);

  const winningIdx = round.winningChainIdx;
  const winningChain = winningIdx !== null && winningIdx >= 0 ? TARGET_CHAINS[winningIdx] : null;

  return (
    <section
      className={`stage-shell stage-shell--static ${glitching ? "is-glitching" : ""}`}
      aria-label="Signal Static CRT channel monitor"
    >
      <div className="stage-topbar">
        <div className="stage-topbar__left">
          <span className="live-dot live-dot--green" />
          <span className="mono stage-kicker crt-chromatic">
            SIGNAL STATIC // CRT MULTI-CHAIN RECEIVER · CH-01..03
          </span>
        </div>
        <div className="stage-topbar__controls">
          <motion.button
            type="button"
            className="stage-micro-btn"
            onClick={() => game.triggerDemoPulse("bet")}
            whileTap={{ scale: 0.95 }}
            data-magnetic="true"
          >
            <Terminal size={12} /> Scramble Cipher
          </motion.button>
          <motion.button
            type="button"
            className="stage-micro-btn"
            onClick={() => game.triggerDemoPulse("reveal")}
            whileTap={{ scale: 0.95 }}
            data-magnetic="true"
          >
            <Zap size={12} /> Glitch Lock-On
          </motion.button>
        </div>
      </div>

      {/* Curved CRT Glass Monitor */}
      <div className="crt-monitor">
        <canvas ref={canvasRef} className="crt-noise-canvas" />
        <div className="crt-scanlines" aria-hidden="true" />
        <div className="crt-vignette" aria-hidden="true" />

        {/* Horizontal Scanline Wipe overlay when lock-on / glitch fires */}
        {!reducedMotion && wipeKey > 0 && (
          <motion.div
            key={`wipe-${wipeKey}`}
            className="crt-scan-wipe"
            initial={{ top: "-12%", opacity: 0.95 }}
            animate={{ top: "112%", opacity: 0 }}
            transition={{ duration: 0.7, ease: "easeInOut" }}
          />
        )}

        {/* CRT On-Screen Display Header */}
        <div className="crt-osd">
          <span className="crt-osd__rec">● REC // OMNI-5318007</span>
          <span className="crt-osd__cipher mono">
            SEALED STREAM: <strong className="crt-chromatic">{cipherText}</strong>
          </span>
          <span className="crt-osd__mode mono">
            {winningChain ? `LOCKED CH-0${winningChain.idx + 1}` : `SCANNING`}
          </span>
        </div>

        {/* 3 Static-Filled Broadcast Channels */}
        <div className="crt-channels">
          {TARGET_CHAINS.map((c, idx) => {
            const isSelected = selectedChain === c.idx;
            const isWinner = winningIdx === c.idx;
            return (
              <motion.button
                key={c.chainId}
                type="button"
                className={`crt-channel ${isSelected ? "is-selected" : ""} ${isWinner ? "is-winner" : ""}`}
                onClick={() => game.setSelectedChain(c.idx)}
                whileHover={reducedMotion ? undefined : { scale: 1.02 }}
                whileTap={{ scale: 0.97 }}
                data-magnetic="true"
              >
                <div className="crt-channel__head mono">
                  <span className="crt-channel__num">CH-0{idx + 1}</span>
                  <span className="crt-channel__bars" aria-hidden="true">
                    <i />
                    <i />
                    <i />
                    <i />
                  </span>
                </div>

                <div className="crt-channel__name crt-chromatic">{c.name}</div>
                <div className="crt-channel__freq mono">FREQ {c.chainId} MHz</div>

                <div className="crt-channel__screen mono">
                  {isWinner ? (
                    <>
                      <span className="crt-lock-badge">
                        <RadioTower size={12} /> SIGNAL LOCKED
                      </span>
                      <span className="crt-lock-sub">TREASURE BEACON ACTIVE</span>
                    </>
                  ) : isSelected ? (
                    <>
                      <span className="crt-cipher-line">{cipherText.slice(0, 16)}</span>
                      <span className="crt-lock-sub">ENCRYPTED ZK BET TUNED</span>
                    </>
                  ) : (
                    <>
                      <span className="crt-static-msg">NO CARRIER // STATIC</span>
                      <span className="crt-lock-sub">CLICK TO TUNE</span>
                    </>
                  )}
                </div>
              </motion.button>
            );
          })}
        </div>
      </div>

      {/* Bottom Broadcast Telemetry */}
      <div className="stage-readout">
        {winningChain ? (
          <div className="stage-readout__win">
            <span className="status-chip status-chip--ok">CARRIER LOCKED // CH-0{winningChain.idx + 1}</span>
            <strong className="crt-chromatic">{winningChain.name}</strong>
            {round.treasureStealth && (
              <a
                href={`${winningChain.explorerBase}/address/${round.treasureStealth}`}
                target="_blank"
                rel="noreferrer"
                className="mono readout-link"
                data-magnetic="true"
              >
                Stealth Beacon: {round.treasureStealth.slice(0, 12)}...{round.treasureStealth.slice(-8)}{" "}
                <ExternalLink size={12} />
              </a>
            )}
          </div>
        ) : (
          <div className="stage-readout__idle mono">
            Tune a static channel to broadcast your Semaphore v4 cipher glyph. Round settlement triggers full-screen glitch lock-on.
          </div>
        )}
      </div>
    </section>
  );
};
