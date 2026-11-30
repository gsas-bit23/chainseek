import React from "react";
import { useAppState } from "../context/AppStateContext";
import { ChainsSection } from "../components/ChainsSection";
import { FinalCta } from "../components/FinalCta";
import { PageTransition } from "../components/PageTransition";

export const ChainsPage: React.FC = () => {
  const { theme } = useAppState();

  return (
    <PageTransition className="page-shell">
      <ChainsSection theme={theme} />
      <FinalCta theme={theme} secondaryTo="/how-it-works" secondaryLabel="How it works" />
    </PageTransition>
  );
};
