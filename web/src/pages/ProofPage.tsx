import React from "react";
import { useReducedMotion } from "motion/react";
import { useAppState } from "../context/AppStateContext";
import { ProofOfLoop } from "../components/ProofOfLoop";
import { FinalCta } from "../components/FinalCta";
import { PageTransition } from "../components/PageTransition";

export const ProofPage: React.FC = () => {
  const { theme } = useAppState();
  const prefersReduced = useReducedMotion() ?? false;

  return (
    <PageTransition className="page-shell">
      <ProofOfLoop theme={theme} reducedMotion={prefersReduced} />
      <FinalCta theme={theme} secondaryTo="/chains" secondaryLabel="Explore chains" />
    </PageTransition>
  );
};
