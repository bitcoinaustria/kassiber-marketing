// What a proof says, in words for the person who received the report.

export interface Claims {
  version: number;
  claim: { kind: "report" | "funds" | "continuity"; code: string; year?: number; deposit?: string; vout?: number; chain?: { network: string };
    /** A day named in a message cannot date a signature. */
    on?: string;
    signed?: { on: string; before?: string } };
  result: Record<string, any>;
  /** The key that approved the program, if anyone has signed it. */
  signed_by: string | null;
  /** The proof was found inside the very file it was made for. */
  file: boolean;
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
// The checker has made sure that this is a date.
const day = (date: string) => new Date(`${date}T00:00:00Z`).toLocaleDateString("en-GB",
  { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
// A transaction ID in the order explorers and wallets write it.
const shown = (hash: string) => (hash.match(/../g) ?? []).reverse().join("");

// The verifier assigns each finding to a level. Only translate its codes
// here. Never infer ownership or a multisig threshold from a match.
function walletFacts(claim: Claims["claim"], result: Claims["result"]): Fact[] {
  const headings = { verified: "Verified", corroborated: "Corroborated", declared: "Declared by the sender", unknown: "Unknown" };
  const descriptions = {
    transactions_and_deposit: "The transactions include the deposit shown above.",
    endpoint_signatures: "The required keys signed for every starting output used and every deposit input.",
    wallet_signatures: "At least one wallet supplied the required message signatures.",
    unsigned_match: "A spent output matched wallet keys without a signature.",
    partial_multisig: "Some keys signed for a multisig wallet. Its signing threshold was not met.",
    source_explanation: "How the sender acquired the bitcoin.",
    stated_links: `Links the sender supplied: ${result.stated}`,
    unmatched_output: "A spent output has no wallet match in this proof.",
    untraced_inputs: `Untraced inputs: ${result.open}`,
    signing_time: claim.on && `The message says ${day(claim.on)}. The actual signing time is unknown.`,
    identity_and_continuity: "The proof cannot establish who held the keys or whether control was continuous.",
  };
  type Row = { level: keyof typeof headings; facts: (keyof typeof descriptions)[] };
  return result.assessment.map(({ level, facts }: Row) => ({
    ok: level === "verified", title: headings[level],
    lines: facts.map(code => {
      const line = descriptions[code];
      if (!line || !headings[level]) throw new Error("newer than this checker");
      return line;
    }),
  }));
}

export function facts({ claim, result, signed_by }: Claims): Fact[] {
  const list: Fact[] = [signed_by
    ? { ok: true, title: "Program approved by Kassiber", lines: [] }
    : { ok: false, title: "Program not approved", lines: ["A development build that nobody signed"] }];
  if (claim.kind === "report" && claim.year) {
    const form: Record<string, string> = result.years[0].form;
    // The field for old speculative sales is empty for nearly everyone.
    const fields = Object.entries(form).filter(([code, amount]) => code !== "801" || sum([amount]) !== "0.00");
    list.push({ ok: true, title: "Calculation verified", lines: ["Compare these figures with the report:"],
      table: [[`E 1kv ${claim.year}`, "EUR"], ...fields.map(([code, amount]) => [`KZ ${code}`, sum([amount])])] });
  } else if (claim.kind === "report") {
    const years: Record<string, any>[] = result.years;
    const line = (name: string, rows: Record<string, any>[]) =>
      [name, ...["proceeds", "cost_basis", "gain_loss"].map(key => sum(rows.map(row => row[key])))];
    const table = years.map(year => line(String(year.year), [year]));
    if (years.length > 1) table.push(line("Total", years));
    list.push({ ok: true, title: "Calculation verified", lines: ["Compare these figures with the report:"],
      table: [["", "Proceeds", "Cost basis", "Gain or loss"], ...table] });
    if (Array.isArray(result.figures)) list.push({ ok: false, title: "Printed rows not compared in this browser",
      lines: ["To check the financial rows and tax schedules, choose Verify report offline in Kassiber and open this PDF."] });
    const fees = years.flatMap(year => year.fees ?? []);
    if (fees.length) list.push({ ok: false, title: "Not included: gain from paid network fees", lines: [sum(fees)] });
    // Germany's form stands in its full report.
    const forms = years.filter(year => year.form);
    const services = forms.some(({ form }) => sum([form.services]) !== "0.00");
    const columns = ["proceeds", "cost_basis", "expenses", "gain_loss", ...(services ? ["services"] : [])];
    if (forms.length) list.push({ ok: true, title: "Anlage SO verified", lines: [],
      table: [["", "Proceeds", "Cost", "Expenses", "Gain or loss", ...(services ? ["Services"] : [])],
        ...forms.map(({ year, form }) => [String(year), ...columns.map(key => sum([form[key]]))])] });
  }
  if (claim.kind === "funds" || claim.kind === "continuity") {
    list.push({ ok: true, title: "In the blockchain", lines: [
      `${result.transactions} transactions` + (result.since ? `, since ${result.since}` : ""),
      ...(result.origins > 1 ? [`Starting points: ${result.origins}`] : []),
      `Deposit ${bitcoin(result.sats)} · Output ${claim.vout}`, shown(claim.deposit ?? ""),
      "Compare it with the deposit in the report."] });
    if (claim.kind === "continuity") {
      list.push(...walletFacts(claim, result));
    } else if (claim.signed) {
      // The page builds this text itself: a sender's own words could claim anything.
      const { on, before } = claim.signed;
      list.push({ ok: true, title: "Wallet signatures verified", lines: [
        ...(before ? [`The starting outputs were confirmed before ${day(before)}.`] : []),
        `Signed: Kassiber Proof ${on}, deposit ${shown(claim.deposit ?? "").slice(0, 12)}`,
        "The message date cannot establish when it was signed or who controlled the keys."] });
    }
    const gaps = [];
    if (result.stated) gaps.push(`Links stated by the holder: ${result.stated}`);
    if (result.open) gaps.push(`Untraced inputs: ${result.open}`);
    if (claim.kind === "funds" && gaps.length) list.push({ ok: false, title: "Gaps in the path", lines: gaps });
  }
  if (claim.chain && claim.chain.network !== "mainnet") {
    list.push({ ok: false, title: "Test network, not real bitcoin", lines: [] });
  }
  return list;
}

/** What the result rests on, in one sentence. */
export const basis = ({ claim, result }: Claims) =>
  claim.kind === "report" ? "Kassiber’s tax engine calculated these figures from the sender’s entries."
  : claim.kind === "continuity" ? "This check covers the selected Bitcoin transactions and wallet matches. Ownership remains unknown."
  : result.stated ? "These Bitcoin transactions are confirmed. The sender states some of the links."
  : "Confirmed Bitcoin transactions lead to this deposit.";
