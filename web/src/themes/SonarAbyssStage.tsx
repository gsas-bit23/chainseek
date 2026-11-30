import React, { useEffect, useRef } from "react";
import { motion } from "motion/react";
import { ExternalLink, Radio, Sparkles, Waves } from "lucide-react";
import { TARGET_CHAINS } from "../config/chains";
import type { ChainSeekGameController } from "../types/theme";

interface SonarAbyssStageProps {
  game: ChainSeekGameController;
  reducedMotion: boolean;
}

interface SinkingOrb {
  chainIdx: number;
  progress: number; // 0 (surface) -> 1 (trench floor, morphs into dark ZK silhouette)
  verified: boolean;
}

interface WaterWave {
  radius: number;
  alpha: number;
}

const TRENCH_DEPTHS = ["-8,453m", "-11,155m", "-5,318m"];
const TRENCH_NAMES = ["ABYSSAL TRENCH α", "HADAL RIFT β", "REACTIVE FISSURE γ"];

export const SonarAbyssStage: React.FC<SonarAbyssStageProps> = ({ game, reducedMotion }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const { round, selectedChain, pulses } = game;

  const stateRef = useRef({
    selectedChain,
    winningChainIdx: round.winningChainIdx,
    roundState: round.state,
    hasBet: !!game.latestBet || round.betCount > 0,
    reducedMotion,
    orbs: [
      // Seed one verified dark ZK silhouette in the selected trench so the effect is immediately readable
      { chainIdx: 0, progress: 1, verified: true },
    ] as SinkingOrb[],
    waves: [] as WaterWave[],
  });

  useEffect(() => {
    stateRef.current.selectedChain = selectedChain;
    stateRef.current.winningChainIdx = round.winningChainIdx;
    stateRef.current.roundState = round.state;
    stateRef.current.hasBet = !!game.latestBet || round.betCount > 0;
    stateRef.current.reducedMotion = reducedMotion;
  }, [selectedChain, round.winningChainIdx, round.state, round.betCount, game.latestBet, reducedMotion]);

  // Spawn a sinking luminous orb when a bet is submitted or previewed
  useEffect(() => {
    if (pulses.betSeq > 0) {
      stateRef.current.orbs.push({
        chainIdx: pulses.betChainIdx,
        progress: 0,
        verified: false,
      });
      if (stateRef.current.orbs.length > 5) {
        stateRef.current.orbs.shift();
      }
    }
  }, [pulses.betSeq, pulses.betChainIdx]);

  // Spawn an abyssal water-displacement ripple on round close
  useEffect(() => {
    if (pulses.closeSeq > 0 || round.state === "Closed") {
      stateRef.current.waves.push({ radius: 18, alpha: 0.95 });
      stateRef.current.waves.push({ radius: 0, alpha: 0.65 });
    }
  }, [pulses.closeSeq, round.state]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let rafId = 0;
    let hidden = document.hidden;
    let angle = -Math.PI / 2;
    let pingR = 0;
    let t = 0;

    // Static marine snow particles
    const particles = Array.from({ length: 42 }, (_, i) => ({
      x: ((i * 97) % 100) / 100,
      y: ((i * 53 + 17) % 100) / 100,
      r: 0.8 + (i % 3) * 0.55,
      vy: 0.00018 + (i % 4) * 0.00009,
      phase: i * 1.1,
    }));

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.max(1, Math.floor(rect.width * dpr));
      canvas.height = Math.max(1, Math.floor(rect.height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();

    const ro = new ResizeObserver(resize);
    ro.observe(canvas);

    const onVisibility = () => {
      hidden = document.hidden;
      if (!hidden && !stateRef.current.reducedMotion) {
        rafId = requestAnimationFrame(draw);
      }
    };
    document.addEventListener("visibilitychange", onVisibility);

    const draw = () => {
      const rect = canvas.getBoundingClientRect();
      const w = rect.width;
      const h = rect.height;
      const st = stateRef.current;

      if (!st.reducedMotion) {
        t += 0.016;
        angle = (angle + 0.017) % (Math.PI * 2);
        pingR = (pingR + 1.55) % Math.max(w * 0.52, 340);
      } else {
        angle = -Math.PI * 0.32;
        pingR = 145;
      }

      // 1. Abyssal ocean gradient background
      const bg = ctx.createRadialGradient(w * 0.5, h * 0.34, 10, w * 0.5, h * 0.55, Math.max(w, h) * 0.8);
      bg.addColorStop(0, "#051a29");
      bg.addColorStop(0.5, "#030d17");
      bg.addColorStop(1, "#010408");
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);

      const hubX = w * 0.5;
      const hubY = h * 0.22;
      const trenchY = h * 0.57;
      const trenchXs = [w * 0.18, w * 0.5, w * 0.82];

      // Active water displacement amplitude
      let activeWaveR = -1;
      let activeWaveAlpha = 0;
      if (st.waves.length > 0) {
        activeWaveR = st.waves[0].radius;
        activeWaveAlpha = st.waves[0].alpha;
      }

      // 2. Bathymetric contour topography lines (warped by invisible close-round current!)
      ctx.save();
      for (let row = 0; row < 9; row++) {
        const baseY = h * (0.48 + row * 0.062);
        ctx.beginPath();
        for (let x = 0; x <= w; x += 14) {
          // Dip down into the 3 trenches
          let dip = 0;
          for (let ti = 0; ti < 3; ti++) {
            const dx = x - trenchXs[ti];
            dip += Math.exp(-(dx * dx) / (w * w * 0.009)) * (26 - row * 1.4);
          }
          // Subtle ocean drift + close-round water displacement ripple
          let ripple = Math.sin(x * 0.02 + t * 1.1 + row) * 2.1;
          if (activeWaveR > 0) {
            const dist = Math.hypot(x - hubX, baseY - hubY);
            const band = Math.exp(-Math.pow((dist - activeWaveR) / 42, 2));
            ripple += Math.sin((dist - activeWaveR) * 0.16) * 14 * band * activeWaveAlpha;
          }
          const y = baseY + dip + ripple;
          if (x === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.strokeStyle = `rgba(34, 211, 238, ${0.065 + (row === 3 ? 0.06 : 0)})`;
        ctx.lineWidth = row === 3 ? 1.25 : 0.85;
        ctx.stroke();
      }
      ctx.restore();

      // 3. Sonar concentric range rings around Lasna Omni hub
      const maxR = Math.min(w * 0.48, h * 0.78);
      for (let i = 1; i <= 4; i++) {
        ctx.beginPath();
        ctx.arc(hubX, hubY, (maxR / 4) * i, 0, Math.PI * 2);
        ctx.strokeStyle = "rgba(34, 211, 238, 0.11)";
        ctx.lineWidth = 1;
        ctx.setLineDash(i % 2 === 0 ? [4, 6] : []);
        ctx.stroke();
      }
      ctx.setLineDash([]);

      // Expanding acoustic ping ring
      const pingAlpha = Math.max(0, 1 - pingR / Math.max(w * 0.52, 340)) * 0.45;
      ctx.beginPath();
      ctx.arc(hubX, hubY, pingR, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(16, 185, 129, ${pingAlpha})`;
      ctx.lineWidth = 1.6;
      ctx.stroke();

      // 4. Rotating conic sonar sweep wedge
      ctx.save();
      ctx.translate(hubX, hubY);
      const sweepSpan = 0.68;
      for (let s = 0; s < 14; s++) {
        const a0 = angle - (sweepSpan * (s + 1)) / 14;
        const a1 = angle - (sweepSpan * s) / 14;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.arc(0, 0, maxR * 1.12, a0, a1);
        ctx.closePath();
        ctx.fillStyle = `rgba(34, 211, 238, ${(1 - s / 14) * 0.13})`;
        ctx.fill();
      }
      // Leading bright sonar needle
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(Math.cos(angle) * maxR * 1.12, Math.sin(angle) * maxR * 1.12);
      ctx.strokeStyle = "rgba(103, 232, 249, 0.75)";
      ctx.lineWidth = 1.6;
      ctx.stroke();
      ctx.restore();

      // 5. Close-round water current caustic waves
      for (let i = st.waves.length - 1; i >= 0; i--) {
        const wave = st.waves[i];
        ctx.beginPath();
        ctx.arc(hubX, hubY, wave.radius, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(56, 189, 248, ${wave.alpha * 0.55})`;
        ctx.lineWidth = 2.6;
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(hubX, hubY, Math.max(0, wave.radius - 14), 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(16, 185, 129, ${wave.alpha * 0.32})`;
        ctx.lineWidth = 1.2;
        ctx.stroke();

        if (!st.reducedMotion) {
          wave.radius += 3.8;
          wave.alpha *= 0.982;
          if (wave.alpha < 0.03 || wave.radius > Math.max(w, h) * 0.95) {
            st.waves.splice(i, 1);
          }
        }
      }

      // 6. The 3 Glowing Ocean Trenches
      for (let i = 0; i < 3; i++) {
        const tx = trenchXs[i];
        const ty = trenchY;
        const chain = TARGET_CHAINS[i];
        const isWinner = st.winningChainIdx === i;
        const isSelected = st.selectedChain === i;

        // Angle from hub to trench — brighten when sonar sweep passes over it
        const trenchAngle = Math.atan2(ty - hubY, tx - hubX);
        let diff = (angle - trenchAngle + Math.PI * 4) % (Math.PI * 2);
        const sweepBoost = diff < 0.7 ? (1 - diff / 0.7) * 0.65 : 0;

        // Callback telemetry beam from Lasna Hub to trench
        ctx.beginPath();
        ctx.moveTo(hubX, hubY);
        ctx.lineTo(tx, ty);
        ctx.strokeStyle = isWinner
          ? "rgba(251, 191, 36, 0.68)"
          : isSelected
            ? "rgba(34, 211, 238, 0.35)"
            : `rgba(34, 211, 238, ${0.12 + sweepBoost * 0.25})`;
        ctx.lineWidth = isWinner ? 2.2 : 1;
        ctx.setLineDash(isWinner ? [] : [4, 6]);
        ctx.stroke();
        ctx.setLineDash([]);

        // Trench chasm bioluminescent glow
        const glowR = isWinner ? 86 + Math.sin(t * 3) * 8 : 62 + sweepBoost * 22;
        const trenchGlow = ctx.createRadialGradient(tx, ty, 4, tx, ty, glowR);
        if (isWinner) {
          trenchGlow.addColorStop(0, "rgba(251, 191, 36, 0.62)");
          trenchGlow.addColorStop(0.45, "rgba(245, 158, 11, 0.22)");
          trenchGlow.addColorStop(1, "rgba(245, 158, 11, 0)");
        } else {
          trenchGlow.addColorStop(0, `${chain.color}55`);
          trenchGlow.addColorStop(0.55, `${chain.color}18`);
          trenchGlow.addColorStop(1, "rgba(0,0,0,0)");
        }
        ctx.fillStyle = trenchGlow;
        ctx.beginPath();
        ctx.ellipse(tx, ty, glowR, glowR * 0.48, 0, 0, Math.PI * 2);
        ctx.fill();

        // Deep trench fissure oval
        ctx.beginPath();
        ctx.ellipse(tx, ty, 52, 17, 0, 0, Math.PI * 2);
        ctx.fillStyle = "#01050a";
        ctx.fill();
        ctx.strokeStyle = isWinner
          ? "#fbbf24"
          : isSelected
            ? "#67e8f9"
            : `rgba(56, 189, 248, ${0.42 + sweepBoost * 0.5})`;
        ctx.lineWidth = isWinner ? 2.4 : isSelected ? 2 : 1.3;
        ctx.stroke();

        // Winning trench rising golden caustic light shafts!
        if (isWinner) {
          ctx.save();
          const beamGrad = ctx.createLinearGradient(tx, ty, tx, ty - 140);
          beamGrad.addColorStop(0, "rgba(251, 191, 36, 0.36)");
          beamGrad.addColorStop(1, "rgba(251, 191, 36, 0)");
          ctx.fillStyle = beamGrad;
          ctx.beginPath();
          ctx.moveTo(tx - 32, ty);
          ctx.lineTo(tx - 64, ty - 140);
          ctx.lineTo(tx + 64, ty - 140);
          ctx.lineTo(tx + 32, ty);
          ctx.closePath();
          ctx.fill();
          ctx.restore();
        }
      }

      // 7. Sealed Bet Orbs: luminous light sinks into chosen trench -> morphs into dark ZK silhouette!
      for (const orb of st.orbs) {
        const tx = trenchXs[orb.chainIdx] ?? trenchXs[0];
        if (!st.reducedMotion && orb.progress < 1) {
          orb.progress = Math.min(1, orb.progress + 0.014);
          if (orb.progress >= 1) orb.verified = true;
        } else if (st.reducedMotion) {
          orb.progress = 1;
          orb.verified = true;
        }
        const oy = h * 0.14 + (trenchY - h * 0.14) * (1 - Math.pow(1 - orb.progress, 2));

        if (!orb.verified) {
          // Descending bright light + trail
          const trail = ctx.createLinearGradient(tx, oy - 48, tx, oy);
          trail.addColorStop(0, "rgba(103, 232, 249, 0)");
          trail.addColorStop(1, "rgba(103, 232, 249, 0.85)");
          ctx.strokeStyle = trail;
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.moveTo(tx, oy - 48);
          ctx.lineTo(tx, oy);
          ctx.stroke();

          ctx.beginPath();
          ctx.arc(tx, oy, 8, 0, Math.PI * 2);
          ctx.fillStyle = "#e0f2fe";
          ctx.shadowColor = "#22d3ee";
          ctx.shadowBlur = 18;
          ctx.fill();
          ctx.shadowBlur = 0;
        } else {
          // Dark ZK silhouette nested inside the trench once Groth16 proof verifies
          const pulse = 1 + Math.sin(t * 2.5) * 0.12;
          ctx.beginPath();
          ctx.arc(tx, trenchY, 12 * pulse, 0, Math.PI * 2);
          ctx.strokeStyle = "rgba(34, 211, 238, 0.55)";
          ctx.lineWidth = 1.4;
          ctx.setLineDash([3, 3]);
          ctx.stroke();
          ctx.setLineDash([]);

          ctx.beginPath();
          ctx.arc(tx, trenchY, 8.5, 0, Math.PI * 2);
          ctx.fillStyle = "#02060c";
          ctx.fill();
          ctx.strokeStyle = "#22d3ee";
          ctx.lineWidth = 1.8;
          ctx.stroke();

          // Tiny inner eye/nullifier glint
          ctx.beginPath();
          ctx.arc(tx, trenchY, 2.2, 0, Math.PI * 2);
          ctx.fillStyle = "#22d3ee";
          ctx.fill();
        }
      }

      // 8. Center Reactive Lasna Omni Hub node
      ctx.beginPath();
      ctx.arc(hubX, hubY, 22, 0, Math.PI * 2);
      ctx.fillStyle = "#04121f";
      ctx.fill();
      ctx.strokeStyle = "#10b981";
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(hubX, hubY, 6, 0, Math.PI * 2);
      ctx.fillStyle = "#34d399";
      ctx.fill();

      // 9. Floating bioluminescent marine snow
      for (const p of particles) {
        if (!st.reducedMotion) {
          p.y -= p.vy;
          if (p.y < 0) p.y = 1;
        }
        const px = p.x * w + Math.sin(t + p.phase) * 8;
        const py = p.y * h;
        ctx.beginPath();
        ctx.arc(px, py, p.r, 0, Math.PI * 2);
        ctx.fillStyle = "rgba(103, 232, 249, 0.24)";
        ctx.fill();
      }

      if (!hidden && !st.reducedMotion) {
        rafId = requestAnimationFrame(draw);
      }
    };

    draw();
    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [reducedMotion]);

  const winningChain =
    round.winningChainIdx !== null && round.winningChainIdx >= 0
      ? TARGET_CHAINS[round.winningChainIdx]
      : null;

  return (
    <section className="stage-shell stage-shell--sonar" aria-label="Sonar Abyss cross-chain stage">
      <div className="stage-topbar">
        <div className="stage-topbar__left">
          <span className="live-dot live-dot--cyan" />
          <span className="mono stage-kicker">SONAR ABYSS // LASNA OMNI HYDROPHONE 5318007</span>
        </div>
        <div className="stage-topbar__controls">
          <motion.button
            type="button"
            className="stage-micro-btn"
            onClick={() => game.triggerDemoPulse("bet")}
            whileTap={{ scale: 0.95 }}
            data-magnetic="true"
          >
            <Sparkles size={12} /> Drop ZK Orb
          </motion.button>
          <motion.button
            type="button"
            className="stage-micro-btn"
            onClick={() => game.triggerDemoPulse("close")}
            whileTap={{ scale: 0.95 }}
            data-magnetic="true"
          >
            <Waves size={12} /> Ripple Current
          </motion.button>
        </div>
      </div>

      <div className="sonar-viewport">
        <canvas ref={canvasRef} className="sonar-canvas" />

        {/* Hub Label */}
        <div className="sonar-hub-label mono">
          <Radio size={12} /> OMNI RSC · LASNA
        </div>

        {/* Interactive Trench Hotspots */}
        <div className="sonar-trenches">
          {TARGET_CHAINS.map((c, idx) => {
            const isSelected = selectedChain === c.idx;
            const isWinner = round.winningChainIdx === c.idx;
            return (
              <motion.button
                key={c.chainId}
                type="button"
                className={`sonar-trench-card ${isSelected ? "is-selected" : ""} ${isWinner ? "is-winner" : ""}`}
                onClick={() => game.setSelectedChain(c.idx)}
                whileHover={reducedMotion ? undefined : { y: -4 }}
                whileTap={{ scale: 0.97 }}
                data-magnetic="true"
              >
                <div className="sonar-trench-card__top mono">
                  <span>{TRENCH_NAMES[idx]}</span>
                  <span>{TRENCH_DEPTHS[idx]}</span>
                </div>
                <div className="sonar-trench-card__name">{c.name}</div>
                <div className="sonar-trench-card__meta mono">
                  <span>CHAIN {c.chainId}</span>
                  {isWinner ? (
                    <span className="trench-tag trench-tag--gold">TREASURE LIT</span>
                  ) : isSelected ? (
                    <span className="trench-tag trench-tag--cyan">ZK SILHOUETTE</span>
                  ) : (
                    <span className="trench-tag">ARMED</span>
                  )}
                </div>
              </motion.button>
            );
          })}
        </div>
      </div>

      {/* Bottom Sonar Readout */}
      <div className="stage-readout">
        {winningChain ? (
          <div className="stage-readout__win">
            <span className="status-chip status-chip--gold">TREASURE ILLUMINATED</span>
            <strong>{winningChain.name}</strong>
            {round.treasureStealth && (
              <a
                href={`${winningChain.explorerBase}/address/${round.treasureStealth}`}
                target="_blank"
                rel="noreferrer"
                className="mono readout-link"
                data-magnetic="true"
              >
                Stealth: {round.treasureStealth.slice(0, 12)}...{round.treasureStealth.slice(-8)}{" "}
                <ExternalLink size={12} />
              </a>
            )}
          </div>
        ) : (
          <div className="stage-readout__idle mono">
            {round.state === "Open"
              ? "Click any abyssal trench to aim your Semaphore v4 sealed drop. Verified proofs sink into dark silhouettes."
              : "Round closed — invisible abyssal current carrying seed to Reactive Lasna RSC..."}
          </div>
        )}
      </div>
    </section>
  );
};
