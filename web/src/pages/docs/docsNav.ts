export interface DocSectionMeta {
  path: string;
  title: string;
  shortTitle: string;
  summary: string;
  end?: boolean;
}

export const DOC_SECTIONS: DocSectionMeta[] = [
  {
    path: "/docs",
    title: "Overview",
    shortTitle: "Overview",
    summary: "What ChainSeek is, the cross-chain hide-and-seek loop, and quick links.",
    end: true,
  },
  {
    path: "/docs/how-it-works",
    title: "How It Works",
    shortTitle: "How It Works",
    summary: "The four beats from anonymous deposit to reactive throw and fresh payout.",
  },
  {
    path: "/docs/privacy",
    title: "Privacy & ZK",
    shortTitle: "Privacy",
    summary: "Semaphore v4 Groth16 proving, nullifiers, unlinkable payouts, and honest limits.",
  },
  {
    path: "/docs/chains",
    title: "Chains & Roles",
    shortTitle: "Chains",
    summary: "Base Sepolia, Ethereum Sepolia, Unichain Sepolia, and the Reactive Lasna oracle: roles and explorers.",
  },
  {
    path: "/docs/contracts",
    title: "Contracts & Proof of Loop",
    shortTitle: "Contracts",
    summary: "Live testnet addresses, canonical infra, the relayer, and the latest live round's full trace.",
  },
  {
    path: "/docs/mainnet",
    title: "Mainnet Roadmap",
    shortTitle: "Mainnet",
    summary: "A plan, not a live product: phases, possible Reactive mainnet destinations, hardening, and risks.",
  },
  {
    path: "/docs/faq",
    title: "FAQ",
    shortTitle: "FAQ",
    summary: "Practical answers on testnets, sealed bets, losing picks, and Sandbox vs Live mode.",
  },
];
