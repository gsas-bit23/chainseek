import React from "react";
import { ProofOfLoop } from "../components/ProofOfLoop";
import { PageTransition } from "../components/PageTransition";

export const ProofPage: React.FC = () => {
  return (
    <PageTransition className="page-shell">
      <ProofOfLoop />
    </PageTransition>
  );
};
