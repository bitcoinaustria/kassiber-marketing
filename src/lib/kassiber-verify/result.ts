// What a proof says, in words for the person who received the report.

export interface Claims {
  version: number;
  claim: { kind: "report" | "funds" | "owned"; code?: string; year?: number | null; deposit?: string; vout?: number; message?: string; chain?: { network: string } };
  result: Record<string, any>;
  release: { version: string; commit: string; key: string } | null;
}
export interface Fact { ok: boolean; title: string; lines: string[]; table?: string[][] }

/** A sum of exact decimals such as "1238E-2", rounded like the report. */
export function sum(values: string[]): string {
  const parts = values.map(value => {
    const match = /^(-?\d+)(?:\.(\d+))?(?:E([+-]?\d+))?$/.exec(value);
    if (!match) throw new Error("unreadable amount");
    const places = (match[2]?.length ?? 0) - Number(match[3] ?? 0);
    if (Math.abs(places) > 60) throw new Error("unreadable amount");
    return { digits: BigInt(match[1] + (match[2] ?? "")), places };
  });
  const places = Math.max(2, ...parts.map(part => part.places));
  let total = 0n;
  for (const part of parts) total += part.digits * 10n ** BigInt(places - part.places);
  const unit = 10n ** BigInt(places - 2);
  const size = total < 0n ? -total : total;
  let cents = size / unit;
  const rest = 2n * (size % unit);
  // Half a cent goes to the even neighbour.
  if (rest > unit || (rest === unit && cents % 2n === 1n)) cents += 1n;
  const text = cents.toString().padStart(3, "0");
  const sign = total < 0n && cents > 0n ? "−" : "";
  return sign + text.slice(0, -2).replace(/\B(?=(\d{3})+$)/g, ",") + "." + text.slice(-2);
}

const bitcoin = (sats: number) => {
  const text = String(sats).padStart(9, "0");
  return (text.slice(0, -8) + "." + text.slice(-8)).replace(/\.?0+$/, "") + " BTC";
};
// A transaction ID in the order explorers and wallets write it.
const shown = (hash: string) => (hash.match(/../g) ?? []).reverse().join("");
const links = (count: number) => `${count} linked transactions`;

export function facts({ claim, result, release }: Claims): Fact[] {
  const list: Fact[] = [release
    ? { ok: true, title: "Signed Kassiber", lines: [`Version ${release.version} calculated this`] }
    : { ok: false, title: "Not signed", lines: ["A development build, not one of our releases"] }];
  if (claim.kind === "report") {
    const rows: Record<string, string>[] = result.summary;
    const years = [...new Set(rows.map(row => row.year))].sort();
    const line = (name: string, rows: Record<string, string>[]) =>
      [name, ...["proceeds", "cost_basis", "gain_loss"].map(key => sum(rows.map(row => row[key])))];
    const table = years.map(year => line(String(year), rows.filter(row => row.year === year)));
    if (years.length > 1) table.push(line("Total", rows));
    list.push({ ok: true, title: "The figures are right", lines: ["Compare them with your report:"],
      table: [["", "Proceeds", "Cost basis", "Gain or loss"], ...table] });
  }
  if (claim.kind === "funds") {
    list.push({ ok: true, title: "In the blockchain", lines: [
      links(result.transactions) + (result.since ? `, since ${result.since}` : ""),
      `Deposit ${bitcoin(result.sats)}`, shown(claim.deposit ?? "")] });
    const gaps = [];
    if (result.stated) gaps.push(`Links stated by the holder: ${result.stated}`);
    if (result.open) gaps.push(`Unexplained inputs: ${result.open}`);
    if (gaps.length) list.push({ ok: false, title: "Not in the blockchain", lines: gaps });
  }
  if (claim.kind === "owned") {
    list.push({ ok: true, title: "The holder has the keys", lines: [bitcoin(result.sats), claim.message ?? ""] });
  }
  if (claim.chain && claim.chain.network !== "mainnet") {
    list.push({ ok: false, title: "Test network, not real bitcoin", lines: [] });
  }
  if (claim.kind !== "owned") {
    list.push({ ok: true, title: "Unchanged", lines: ["Nothing was edited since the export"] });
  }
  return list;
}

export const limits = {
  report: "Not checkable: whether a wallet is missing.",
  funds: "Not checkable: statements about people and documents.",
  owned: "Not checkable: whether the coins are still there.",
};
