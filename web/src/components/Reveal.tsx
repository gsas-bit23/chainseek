import React from "react";
import { motion, useReducedMotion } from "motion/react";

interface RevealProps {
  children: React.ReactNode;
  delay?: number;
  className?: string;
  y?: number;
}

export const Reveal: React.FC<RevealProps> = ({ children, delay = 0, className, y = 20 }) => {
  const prefersReduced = useReducedMotion() ?? false;

  return (
    <motion.div
      className={className}
      initial={prefersReduced ? false : { opacity: 0, y }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: prefersReduced ? 0.01 : 0.65, ease: [0.16, 1, 0.3, 1], delay: prefersReduced ? 0 : delay }}
    >
      {children}
    </motion.div>
  );
};
