# The report check at /verify/

QR codes on reports link to `/verify/`. The module checks versions 1 and 2
using the binding for the version named in the proof. Keep both versions
checkable. Only the native app re-renders the PDF and compares its printed
financial rows against a version 2 calculation.

What a proof shows, and what it cannot, is described in
[the Kassiber repository](https://github.com/bitcoinaustria/kassiber/blob/main/docs/reference/kassiber-proof.md).
Keep the page's words within that. In particular: a proof never shows who made
a report, that its entries are true or complete, or that its other figures and
texts are right. So the page never calls a report genuine or unchanged.

## Files

- `kassiber-proof.wasm` and `kassiber-proof.js` are built, not written here:

      crates/kassiber-proof/browser/build.sh OUT
      node crates/kassiber-proof/browser/check.mjs OUT

  Build them from the commit of a release and copy both files.
- `program.ts` loads the module and runs one command at a time in a worker.
- `check.ts` is the page. `result.ts` turns a proof into words and sums.
  For a wallet match it renders the verifier's assessment, including any
  unsigned matches, partial signatures and gaps. A signature cannot establish
  the identity of the signer or continuous control of a wallet.
- `stage.ts` draws the illustration behind the document. It has no access to
  the selected file or the result.
- `scan.ts` reads a QR code from a selected image.
- `example.pdf` uses a synthetic EUR book with generic FIFO rules and a
  version 1 proof made with the signed alpha 8 program. Its four sales match
  the example on `/proof`. The `#sample-report` link checks only this bundled
  PDF and labels the result as a sample. It exercises compatibility with older reports.
- `scripts/fixtures/wallet-history.pdf` is a synthetic Signet test from
  Kassiber's `wallet_history_proof_reopens_with_signed_ends_and_a_retired_wallet`.
  The unsigned v2 program must be identified as unapproved in both verifiers.
  The fixture stays outside the deployed site. Regenerate it with
  `KASSIBER_PROOF_SAMPLE` when the pinned program list changes. The checker
  only accepts unsigned proofs for its own pinned list.

## Rules

- Only this page loads the module. It loads nothing from other hosts, no
  analytics and no remote scripts.
- When opening a QR link, the code follows the `#` in the address, which browsers
  never send. The page removes it at once. Never log or store it.
- Never open a link found in a QR code.
- Never request camera access. A PDF works directly. A phone can open the link
  in a printed code to compare it with a separately received file.
- A proof counts only inside the PDF it was made for (`file` in the module's
  answer), or for the file that fits the scanned code of its QR image.
- A new file, a new code and Cancel each end what came before. Compare `turn`
  before storing anything.
- The words for a changed file, a file that cannot be read and a proof that is
  too new must stay different.

`scripts/offline-verify.mjs` writes `verify/kassiber-verify.html` during the
build: the same page as one file, with a policy that forbids all connections.
It also writes `_headers`, the policy the host sends with the online page.

## Test

After `pnpm run build`, from the site root:

    node scripts/check-verify.mjs

It drives the online page and the offline copy in a real Chromium. The
workflow `verify.yml` does the same on every pull request. Name more
files to check in `VERIFY_REPORTS`, separated by colons, and a folder for
pictures in `VERIFY_SHOTS`.
