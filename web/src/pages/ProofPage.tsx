import React from "react";
import { useAppState } from "../context/AppStateContext";
import { ProofOfLoop } from "../components/ProofOfLoop";
import { PageTransition } from "../components/PageTransition";

export const ProofPage: React.FC = () => {
  const { theme } = useAppState();

  return (
    <PageTransition className="page-shell">
      <ProofOfLoop theme={theme} />
    </PageTransition>
  );
};
