import React, { useEffect, useState } from "react";
import { motion, useMotionValue, useSpring } from "motion/react";
import type { ThemeId } from "../types/theme";

interface MagneticCursorProps {
  theme: ThemeId;
  reducedMotion: boolean;
}

export const MagneticCursor: React.FC<MagneticCursorProps> = ({ theme, reducedMotion }) => {
  const [enabled, setEnabled] = useState(false);
  const [visible, setVisible] = useState(false);
  const [snapped, setSnapped] = useState(false);
  const [pressed, setPressed] = useState(false);

  const rawX = useMotionValue(-120);
  const rawY = useMotionValue(-120);
  const rawW = useMotionValue(28);
  const rawH = useMotionValue(28);

  const x = useSpring(rawX, { stiffness: 420, damping: 32, mass: 0.45 });
  const y = useSpring(rawY, { stiffness: 420, damping: 32, mass: 0.45 });
  const width = useSpring(rawW, { stiffness: 320, damping: 26 });
  const height = useSpring(rawH, { stiffness: 320, damping: 26 });

  useEffect(() => {
    if (reducedMotion || typeof window === "undefined") {
      setEnabled(false);
      return;
    }
    const fine = window.matchMedia("(pointer: fine)").matches && window.innerWidth >= 768;
    setEnabled(fine);
    if (!fine) return;

    const handleMove = (e: MouseEvent) => {
      setVisible(true);
      const target = (e.target as HTMLElement | null)?.closest(
        'button:not(:disabled), a[href], [data-magnetic="true"], input[type="checkbox"]'
      ) as HTMLElement | null;

      if (target) {
        const rect = target.getBoundingClientRect();
        const cx = rect.left + rect.width / 2;
        const cy = rect.top + rect.height / 2;
        // Pull magnetically toward the interactive element center while keeping slight cursor responsiveness
        const pullX = cx + (e.clientX - cx) * 0.28;
        const pullY = cy + (e.clientY - cy) * 0.28;
        rawX.set(pullX);
        rawY.set(pullY);
        rawW.set(Math.min(Math.max(rect.width + 12, 34), 220));
        rawH.set(Math.min(Math.max(rect.height + 10, 32), 72));
        setSnapped(true);
      } else {
        rawX.set(e.clientX);
        rawY.set(e.clientY);
        rawW.set(28);
        rawH.set(28);
        setSnapped(false);
      }
    };

    const handleLeave = () => setVisible(false);
    const handleDown = () => setPressed(true);
    const handleUp = () => setPressed(false);

    window.addEventListener("mousemove", handleMove, { passive: true });
    document.addEventListener("mouseleave", handleLeave);
    window.addEventListener("mousedown", handleDown);
    window.addEventListener("mouseup", handleUp);

    return () => {
      window.removeEventListener("mousemove", handleMove);
      document.removeEventListener("mouseleave", handleLeave);
      window.removeEventListener("mousedown", handleDown);
      window.removeEventListener("mouseup", handleUp);
    };
  }, [rawH, rawW, rawX, rawY, reducedMotion]);

  if (!enabled || reducedMotion) return null;

  return (
    <motion.div
      aria-hidden="true"
      className={`magnetic-cursor magnetic-cursor--${theme} ${snapped ? "is-snapped" : ""} ${pressed ? "is-pressed" : ""}`}
      style={{
        x,
        y,
        width,
        height,
        translateX: "-50%",
        translateY: "-50%",
        opacity: visible ? 1 : 0,
      }}
    >
      <span className="magnetic-cursor__dot" />
    </motion.div>
  );
};
