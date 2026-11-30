import React from "react";
import { useAppState } from "../context/AppStateContext";
import { HowItWorks } from "../components/HowItWorks";
import { FinalCta } from "../components/FinalCta";
import { PageTransition } from "../components/PageTransition";

export const HowItWorksPage: React.FC = () => {
  const { theme } = useAppState();

  return (
    <PageTransition className="page-shell">
      <HowItWorks theme={theme} />
      <FinalCta theme={theme} secondaryTo="/proof" secondaryLabel="Inspect Round #2" />
    </PageTransition>
  );
};
