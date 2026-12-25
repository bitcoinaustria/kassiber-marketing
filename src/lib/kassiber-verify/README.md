# The report check at /verify/

QR codes on reports link to `/verify/`. Neither the link nor the page shows a
version: the file says which version of Kassiber Proof it carries. When a
version 2 arrives, keep the module of version 1 and pick by the first line of
the proof. Old reports must stay checkable.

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
- `black-hole.ts` draws the picture from the app's proof screen, and `stage.ts`
  paces it: faster during a check, and its ending only when a proof held. It
  reads no file and no result.
- `scan.ts` reads a QR code from a picture or the camera.
- `example.pdf` is a real proven source-of-funds report of a public payment
  from 2009. It was made by a development build, so the page says it is not
  signed. Replace it with one from the signed release before publishing.

## Rules

- Only this page loads the module. It loads nothing from other hosts, no
  analytics and no remote scripts.
- A code comes only from the part of the address after the `#`, which browsers
  never send. The page removes it at once. Never log or store it.
- Never open a link found in a QR code.
- The camera starts on a click and stops with a result, after a minute, or when
  the tab is hidden.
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
