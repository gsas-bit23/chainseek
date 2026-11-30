import React, { useEffect, useRef } from "react";
import type { ChainSeekGameController } from "../types/theme";

interface SignalStaticStageProps {
  game: ChainSeekGameController;
  reducedMotion: boolean;
  variant?: "hero" | "compact";
}

export const SignalStaticStage: React.FC<SignalStaticStageProps> = ({
  game,
  reducedMotion,
  variant = "hero",
}) => {
  const noiseCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const scopeCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const { round, pulses } = game;

  const stateRef = useRef({
    winningChainIdx: round.winningChainIdx,
    reducedMotion,
    glitchUntil: 0,
  });

  useEffect(() => {
    stateRef.current.winningChainIdx = round.winningChainIdx;
    stateRef.current.reducedMotion = reducedMotion;
  }, [round.winningChainIdx, reducedMotion]);

  useEffect(() => {
    if ((pulses.betSeq > 0 || pulses.closeSeq > 0 || pulses.revealSeq > 0) && !reducedMotion) {
      stateRef.current.glitchUntil = performance.now() + 550;
    }
  }, [pulses.betSeq, pulses.closeSeq, pulses.revealSeq, reducedMotion]);

  // Low-cost CRT phosphor snow backdrop
  useEffect(() => {
    const canvas = noiseCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d", { alpha: false });
    if (!ctx) return;

    const nw = 192;
    const nh = 108;
    canvas.width = nw;
    canvas.height = nh;
    const img = ctx.createImageData(nw, nh);
    const data = img.data;

    let rafId = 0;
    let lastTick = 0;
    let hidden = document.hidden;

    const renderNoise = (ts: number) => {
      if (!stateRef.current.reducedMotion && ts - lastTick < 55) {
        rafId = requestAnimationFrame(renderNoise);
        return;
      }
      lastTick = ts;

      for (let i = 0; i < data.length; i += 4) {
        const v = Math.random() * 28;
        const spark = Math.random() > 0.965 ? 34 : 3;
        data[i] = v * 0.55;
        data[i + 1] = Math.min(255, v * 0.88 + spark);
        data[i + 2] = v * 0.72;
        data[i + 3] = 255;
      }
      ctx.putImageData(img, 0, 0);

      // Subtle CRT rolling sync band
      const barY = Math.floor((ts * 0.025) % nh);
      ctx.fillStyle = "rgba(57, 255, 20, 0.09)";
      ctx.fillRect(0, barY, nw, 3);

      if (!hidden && !stateRef.current.reducedMotion) {
        rafId = requestAnimationFrame(renderNoise);
      }
    };

    const onVisibility = () => {
      hidden = document.hidden;
      if (!hidden && !stateRef.current.reducedMotion) {
        cancelAnimationFrame(rafId);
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

  // Crisp right-side oscilloscope signal carriers & frequency grid
  useEffect(() => {
    const canvas = scopeCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let rafId = 0;
    let hidden = document.hidden;
    let phase = 0;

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
        rafId = requestAnimationFrame(drawScope);
      }
    };
    document.addEventListener("visibilitychange", onVisibility);

    const drawScope = (ts: number) => {
      const rect = canvas.getBoundingClientRect();
      const w = rect.width;
      const h = rect.height;
      if (w <= 0 || h <= 0) return;

      const st = stateRef.current;
      const glitch = ts < st.glitchUntil;
      if (!st.reducedMotion) {
        phase += 0.025;
      }

      ctx.clearRect(0, 0, w, h);

      const isWide = w >= 860;
      const cx = isWide ? w * 0.72 : w * 0.5;
      const cy = isWide ? h * 0.48 : h * 0.36;
      const radius = Math.min(w * (isWide ? 0.34 : 0.65), h * 0.44);

      // Subtle CRT phosphor reticle rings
      ctx.save();
      for (let i = 1; i <= 3; i++) {
        ctx.beginPath();
        ctx.arc(cx, cy, (radius / 3) * i, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(57, 255, 20, ${0.08 + i * 0.03})`;
        ctx.lineWidth = 1;
        ctx.setLineDash(i === 2 ? [5, 7] : []);
        ctx.stroke();
      }
      ctx.setLineDash([]);

      // Two horizontal carrier waveforms (CH-01 Base Sepolia, CH-02 Ethereum Sepolia)
      const waveStart = isWide ? w * 0.6 : w * 0.08;
      const waveEnd = w * 0.96;
      const tracks = [
        { y: cy - 72, freq: 0.022, amp: 24, color: "rgba(57, 255, 20, 0.76)", label: "CH-01 // BASE SEPOLIA" },
        { y: cy + 28, freq: 0.017, amp: 18, color: "rgba(0, 240, 255, 0.62)", label: "CH-02 // ETH SEPOLIA" },
      ];

      for (let ti = 0; ti < tracks.length; ti++) {
        const tr = tracks[ti];
        const jitter = glitch ? (Math.random() - 0.5) * 14 : 0;

        // Glow trace
        ctx.beginPath();
        for (let x = waveStart; x <= waveEnd; x += 6) {
          const norm = (x - waveStart) / (waveEnd - waveStart);
          const env = Math.sin(norm * Math.PI);
          const y =
            tr.y +
            jitter +
            Math.sin(x * tr.freq + phase * (ti === 0 ? 1.4 : -1.1)) * tr.amp * env +
            Math.cos(x * tr.freq * 2.7 - phase * 2.1) * (tr.amp * 0.32) * env;
          if (x === waveStart) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.strokeStyle = tr.color;
        ctx.lineWidth = 1.75;
        ctx.shadowColor = tr.color;
        ctx.shadowBlur = 12;
        ctx.stroke();
        ctx.shadowBlur = 0;

        if (isWide) {
          ctx.font = "500 10.5px 'JetBrains Mono', monospace";
          ctx.textAlign = "right";
          ctx.fillStyle = tr.color;
          ctx.fillText(tr.label, waveEnd, tr.y - 34);
          ctx.textAlign = "left";
        }
      }

      // Vertical tuning cursor sweeping across carriers
      const sweepX = waveStart + ((Math.sin(phase * 0.35) * 0.5 + 0.5) * (waveEnd - waveStart));
      ctx.beginPath();
      ctx.moveTo(sweepX, cy - 125);
      ctx.lineTo(sweepX, cy + 125);
      ctx.strokeStyle = "rgba(57, 255, 20, 0.24)";
      ctx.lineWidth = 1;
      ctx.setLineDash([3, 5]);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.restore();

      if (!hidden && !st.reducedMotion) {
        rafId = requestAnimationFrame(drawScope);
      }
    };

    drawScope(0);
    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [reducedMotion]);

  return (
    <div
      className={`hero-stage hero-stage--static ${variant === "compact" ? "hero-stage--compact" : ""}`}
      aria-hidden="true"
    >
      <canvas ref={noiseCanvasRef} className="hero-stage__noise" />
      <canvas ref={scopeCanvasRef} className="hero-stage__canvas" />
      <div className="hero-stage__scanlines" />
      <div className="hero-stage__vignette" />
    </div>
  );
};
