import React, { useEffect, useRef } from "react";
import type { ChainSeekGameController } from "../types/theme";

interface SonarAbyssStageProps {
  game: ChainSeekGameController;
  reducedMotion: boolean;
  variant?: "hero" | "compact";
}

interface SinkingOrb {
  chainIdx: number;
  progress: number;
  verified: boolean;
}

interface WaterWave {
  radius: number;
  alpha: number;
}

export const SonarAbyssStage: React.FC<SonarAbyssStageProps> = ({
  game,
  reducedMotion,
  variant = "hero",
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const { round, selectedChain, pulses } = game;

  const stateRef = useRef({
    selectedChain,
    winningChainIdx: round.winningChainIdx,
    roundState: round.state,
    reducedMotion,
    orbs: [{ chainIdx: 0, progress: 1, verified: true }] as SinkingOrb[],
    waves: [] as WaterWave[],
  });

  useEffect(() => {
    stateRef.current.selectedChain = selectedChain;
    stateRef.current.winningChainIdx = round.winningChainIdx;
    stateRef.current.roundState = round.state;
    stateRef.current.reducedMotion = reducedMotion;
  }, [selectedChain, round.winningChainIdx, round.state, reducedMotion]);

  useEffect(() => {
    if (pulses.betSeq > 0) {
      stateRef.current.orbs.push({
        chainIdx: pulses.betChainIdx,
        progress: 0,
        verified: false,
      });
      if (stateRef.current.orbs.length > 5) stateRef.current.orbs.shift();
    }
  }, [pulses.betSeq, pulses.betChainIdx]);

  useEffect(() => {
    if (pulses.closeSeq > 0 || round.state === "Closed") {
      stateRef.current.waves.push({ radius: 24, alpha: 0.85 });
      stateRef.current.waves.push({ radius: 0, alpha: 0.55 });
    }
  }, [pulses.closeSeq, round.state]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let rafId = 0;
    let hidden = document.hidden;
    let angle = -Math.PI * 0.35;
    let pingR = 90;
    let t = 0;

    const particles = Array.from({ length: 56 }, (_, i) => ({
      x: ((i * 97 + 13) % 100) / 100,
      y: ((i * 53 + 19) % 100) / 100,
      r: 0.7 + (i % 3) * 0.55,
      vy: 0.00014 + (i % 4) * 0.00007,
      phase: i * 1.17,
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
        cancelAnimationFrame(rafId);
        rafId = requestAnimationFrame(draw);
      }
    };
    document.addEventListener("visibilitychange", onVisibility);

    const draw = () => {
      const rect = canvas.getBoundingClientRect();
      const w = rect.width;
      const h = rect.height;
      if (w <= 0 || h <= 0) return;

      const st = stateRef.current;
      const isWide = w >= 860;
      const hubX = isWide ? w * 0.7 : w * 0.52;
      const hubY = isWide ? h * 0.46 : h * 0.34;
      const maxR = Math.min(w * (isWide ? 0.44 : 0.75), h * 0.62);

      if (!st.reducedMotion) {
        t += 0.015;
        angle = (angle + 0.011) % (Math.PI * 2);
        pingR = (pingR + 1.15) % Math.max(maxR * 1.15, 280);
      } else {
        angle = -Math.PI * 0.28;
        pingR = maxR * 0.56;
      }

      // 1. Deep ocean void gradient
      const bg = ctx.createRadialGradient(hubX, hubY, 20, hubX, hubY, Math.max(w, h) * 0.92);
      bg.addColorStop(0, "#07253a");
      bg.addColorStop(0.38, "#03121f");
      bg.addColorStop(0.75, "#020810");
      bg.addColorStop(1, "#010409");
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);

      // Active close-round displacement ripple
      const activeWave = st.waves[0];

      // 2. Bathymetric seafloor contour lines across lower half
      ctx.save();
      const contourCount = 11;
      for (let row = 0; row < contourCount; row++) {
        const baseY = h * (0.54 + row * 0.044);
        ctx.beginPath();
        for (let x = 0; x <= w; x += 18) {
          const dx1 = x - w * 0.56;
          const dx2 = x - w * 0.82;
          const trenchDip =
            Math.exp(-(dx1 * dx1) / (w * w * 0.012)) * (32 - row * 1.6) +
            Math.exp(-(dx2 * dx2) / (w * w * 0.012)) * (26 - row * 1.3);
          let drift = Math.sin(x * 0.012 + t * 0.75 + row * 0.9) * 3.2;
          if (activeWave) {
            const dist = Math.hypot(x - hubX, baseY - hubY);
            const band = Math.exp(-Math.pow((dist - activeWave.radius) / 54, 2));
            drift += Math.sin((dist - activeWave.radius) * 0.14) * 14 * band * activeWave.alpha;
          }
          const y = baseY + trenchDip + drift;
          if (x === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.strokeStyle = `rgba(34, 211, 238, ${0.045 + (row === 3 || row === 6 ? 0.045 : 0)})`;
        ctx.lineWidth = row === 3 ? 1.2 : 0.85;
        ctx.stroke();
      }
      ctx.restore();

      // 3. Concentric sonar rings & crosshair axes
      ctx.save();
      for (let i = 1; i <= 5; i++) {
        const r = (maxR / 5) * i;
        ctx.beginPath();
        ctx.arc(hubX, hubY, r, 0, Math.PI * 2);
        ctx.strokeStyle = i === 5 ? "rgba(34, 211, 238, 0.18)" : "rgba(34, 211, 238, 0.11)";
        ctx.lineWidth = 1;
        ctx.setLineDash(i % 2 === 0 ? [4, 7] : []);
        ctx.stroke();
      }
      ctx.setLineDash([]);

      // Subtle compass crosshairs
      ctx.strokeStyle = "rgba(34, 211, 238, 0.08)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(hubX - maxR * 1.08, hubY);
      ctx.lineTo(hubX + maxR * 1.08, hubY);
      ctx.moveTo(hubX, hubY - maxR * 1.08);
      ctx.lineTo(hubX, hubY + maxR * 1.08);
      ctx.stroke();

      // Degree ticks on outer ring
      for (let deg = 0; deg < 360; deg += 15) {
        const rad = (deg * Math.PI) / 180;
        const inner = deg % 45 === 0 ? maxR - 10 : maxR - 5;
        ctx.beginPath();
        ctx.moveTo(hubX + Math.cos(rad) * inner, hubY + Math.sin(rad) * inner);
        ctx.lineTo(hubX + Math.cos(rad) * maxR, hubY + Math.sin(rad) * maxR);
        ctx.strokeStyle = deg % 45 === 0 ? "rgba(34, 211, 238, 0.34)" : "rgba(34, 211, 238, 0.14)";
        ctx.stroke();
      }
      ctx.restore();

      // 4. Expanding emerald acoustic ping ring
      const pingAlpha = Math.max(0, 1 - pingR / Math.max(maxR * 1.15, 280)) * 0.42;
      ctx.beginPath();
      ctx.arc(hubX, hubY, pingR, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(16, 185, 129, ${pingAlpha})`;
      ctx.lineWidth = 1.6;
      ctx.stroke();

      // 5. Rotating conic sonar sweep wedge
      ctx.save();
      ctx.translate(hubX, hubY);
      const sweepSpan = 0.78;
      for (let s = 0; s < 16; s++) {
        const a0 = angle - (sweepSpan * (s + 1)) / 16;
        const a1 = angle - (sweepSpan * s) / 16;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.arc(0, 0, maxR * 1.05, a0, a1);
        ctx.closePath();
        ctx.fillStyle = `rgba(34, 211, 238, ${(1 - s / 16) * 0.14})`;
        ctx.fill();
      }
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(Math.cos(angle) * maxR * 1.05, Math.sin(angle) * maxR * 1.05);
      ctx.strokeStyle = "rgba(125, 249, 255, 0.78)";
      ctx.lineWidth = 1.6;
      ctx.stroke();
      ctx.restore();

      // 6. Destination sonar echoes (Base Sepolia & Ethereum Sepolia bearings)
      const echoes = [
        {
          idx: 0,
          label: "BASE · 84532",
          x: hubX - maxR * 0.36,
          y: hubY + maxR * 0.44,
          color: "#38bdf8",
        },
        {
          idx: 1,
          label: "SEPOLIA · 11155111",
          x: hubX + maxR * 0.34,
          y: hubY - maxR * 0.34,
          color: "#a78bfa",
        },
      ];

      for (const echo of echoes) {
        const isWinner = st.winningChainIdx === echo.idx;
        const echoAngle = Math.atan2(echo.y - hubY, echo.x - hubX);
        const diff = (angle - echoAngle + Math.PI * 4) % (Math.PI * 2);
        const sweepBoost = diff < 0.8 ? (1 - diff / 0.8) * 0.75 : 0;

        // Dashed vector from Lasna oracle hub to target
        ctx.beginPath();
        ctx.moveTo(hubX, hubY);
        ctx.lineTo(echo.x, echo.y);
        ctx.strokeStyle = isWinner
          ? "rgba(251, 191, 36, 0.42)"
          : `rgba(34, 211, 238, ${0.12 + sweepBoost * 0.22})`;
        ctx.lineWidth = isWinner ? 1.5 : 1;
        ctx.setLineDash([4, 6]);
        ctx.stroke();
        ctx.setLineDash([]);

        // Echo bloom
        const glowR = (isWinner ? 58 : 42) + sweepBoost * 24;
        const glow = ctx.createRadialGradient(echo.x, echo.y, 2, echo.x, echo.y, glowR);
        if (isWinner) {
          glow.addColorStop(0, "rgba(251, 191, 36, 0.55)");
          glow.addColorStop(0.5, "rgba(245, 158, 11, 0.16)");
          glow.addColorStop(1, "rgba(0,0,0,0)");
        } else {
          glow.addColorStop(0, `${echo.color}66`);
          glow.addColorStop(0.55, `${echo.color}16`);
          glow.addColorStop(1, "rgba(0,0,0,0)");
        }
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(echo.x, echo.y, glowR, 0, Math.PI * 2);
        ctx.fill();

        // Echo ring + core
        ctx.beginPath();
        ctx.arc(echo.x, echo.y, 8 + sweepBoost * 4, 0, Math.PI * 2);
        ctx.strokeStyle = isWinner ? "#fbbf24" : echo.color;
        ctx.lineWidth = 1.6;
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(echo.x, echo.y, 3.2, 0, Math.PI * 2);
        ctx.fillStyle = isWinner ? "#fef08a" : "#e0f2fe";
        ctx.fill();

        if (isWide) {
          ctx.font = "500 10.5px 'JetBrains Mono', monospace";
          ctx.fillStyle = isWinner
            ? "rgba(253, 224, 71, 0.85)"
            : `rgba(186, 230, 253, ${0.42 + sweepBoost * 0.45})`;
          ctx.fillText(echo.label, echo.x + 15, echo.y + 4);
        }
      }

      // 7. Close-round caustic waves
      for (let i = st.waves.length - 1; i >= 0; i--) {
        const wave = st.waves[i];
        ctx.beginPath();
        ctx.arc(hubX, hubY, wave.radius, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(56, 189, 248, ${wave.alpha * 0.5})`;
        ctx.lineWidth = 2.2;
        ctx.stroke();

        if (!st.reducedMotion) {
          wave.radius += 3.4;
          wave.alpha *= 0.984;
          if (wave.alpha < 0.03 || wave.radius > Math.max(w, h) * 0.95) {
            st.waves.splice(i, 1);
          }
        }
      }

      // 8. Center Lasna Oracle Hub
      ctx.beginPath();
      ctx.arc(hubX, hubY, 16, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(3, 18, 30, 0.92)";
      ctx.fill();
      ctx.strokeStyle = "#10b981";
      ctx.lineWidth = 1.8;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(hubX, hubY, 4.5, 0, Math.PI * 2);
      ctx.fillStyle = "#34d399";
      ctx.fill();

      if (isWide) {
        ctx.font = "500 10px 'JetBrains Mono', monospace";
        ctx.fillStyle = "rgba(52, 211, 153, 0.75)";
        ctx.fillText("LASNA ORACLE · 5318007", hubX + 24, hubY + 4);
      }

      // 9. Floating bioluminescent marine snow
      for (const p of particles) {
        if (!st.reducedMotion) {
          p.y -= p.vy;
          if (p.y < 0) p.y = 1;
        }
        const px = p.x * w + Math.sin(t + p.phase) * 9;
        const py = p.y * h;
        ctx.beginPath();
        ctx.arc(px, py, p.r, 0, Math.PI * 2);
        ctx.fillStyle = "rgba(103, 232, 249, 0.22)";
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

  return (
    <div
      className={`hero-stage hero-stage--sonar ${variant === "compact" ? "hero-stage--compact" : ""}`}
      aria-hidden="true"
    >
      <canvas ref={canvasRef} className="hero-stage__canvas" />
    </div>
  );
};
