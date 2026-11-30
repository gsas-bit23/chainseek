import React from "react";
import { motion, useReducedMotion } from "motion/react";

const EASE = [0.16, 1, 0.3, 1] as const;

interface PageTransitionProps {
  children: React.ReactNode;
  className?: string;
}

export const PageTransition: React.FC<PageTransitionProps> = ({ children, className }) => {
  const prefersReduced = useReducedMotion() ?? false;

  return (
    <motion.div
      className={className}
      initial={prefersReduced ? { opacity: 0.99 } : { opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      exit={prefersReduced ? { opacity: 0.99 } : { opacity: 0, y: -8 }}
      transition={{ duration: prefersReduced ? 0.01 : 0.24, ease: EASE }}
    >
      {children}
    </motion.div>
  );
};
