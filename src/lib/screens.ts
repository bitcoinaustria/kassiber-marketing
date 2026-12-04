// Every screenshot is the real desktop app, rendered headlessly from the
// bundled demo book (scripts/capture-screens.sh). `hero` names the tab the
// homepage window uses for it; the gallery page shows all of them.
export type Screen = { file: string; title: string; alt: string; caption: string; hero?: string; icon?: string };

// Stroke icons in the app sidebar's style (24 px box, 1.8 stroke).
const ICON = {
  overview: "M12 14l4-4M3.34 19a10 10 0 1 1 17.32 0",
  imports: "M12 5v14M5 12h14",
  transactions: "M8 6h13M8 12h13M8 18h13M3.5 6h.01M3.5 12h.01M3.5 18h.01",
  reports: "M3 3v18h18M8 17v-4M13 17V8M18 17v-6",
};

export const SCREENS: Screen[] = [
  { file: "overview", title: "Overview", hero: "Overview", icon: ICON.overview, alt: "Overview: Bitcoin balance, BTC price, realized and unrealized gains, BTC activity chart with cost basis, recent transactions and holdings by source", caption: "Holdings, cost basis, and gains on one screen." },
  { file: "add", title: "Imports", hero: "Imports", icon: ICON.imports, alt: "Add connection: watch-only wallet exports, descriptors, nodes, merchants, exchanges and files", caption: "Import descriptors and nodes, never private keys." },
  { file: "transactions", title: "Transactions", hero: "Transactions", icon: ICON.transactions, alt: "Transactions: incoming, outgoing, transfers and swaps, a quarterly flow chart, and the book's transaction table", caption: "Every wallet and layer feeds one local book." },
  { file: "transfers", title: "Transfers", alt: "Transfers: linked moves between the book's own wallets, each with its source, destination and type", caption: "Own-wallet moves match as moves, not sales." },
  { file: "xfer-swap", title: "Swaps", alt: "A Liquid to Bitcoin swap paired as one move, with its transaction graph", caption: "A Liquid-to-Bitcoin swap paired as one move." },
  { file: "graph-full", title: "Transaction graph", alt: "Transaction graph: inputs and outputs drawn as a glass flow, with values and wallet ownership", caption: "Trace inputs and outputs across your own wallets." },
  { file: "reports", title: "Reports", hero: "Reports", icon: ICON.reports, alt: "Reports: proceeds, cost basis and gains for the year, the rules applied, and export packages", caption: "Every report traces back to its lots and rates." },
  { file: "egress", title: "Network monitor", alt: "Network monitor: every outbound request with destination, operation, size and allowlist entry", caption: "Every outbound connection, logged and blockable." },
];
