# Experimental local report check

Only the /verify page imports this module. The site navigation, footer,
homepage FAQ and privacy policy link to it without loading any of it. The Wasm module loads from the
site before any file can be selected. Keep the route free of remote
scripts, analytics, session replay and QR data in query strings. A website operator
can see page requests and controls the served JS. For sensitive material,
review and build a local copy of the Rust verifier.

The generated kassiber_verify JS, TypeScript declarations and Wasm come
from crates/kassiber-verify in bitcoinaustria/kassiber. Build with Rust
1.99.1 and wasm-bindgen-cli 0.2.130 in that crate, then compare the four
outputs before updating this directory.

    export RUSTFLAGS="--remap-path-prefix=${CARGO_HOME:-$HOME/.cargo}/registry/src=registry"
    cargo rustc --locked --release --target wasm32-unknown-unknown --no-default-features --features web --lib --crate-type cdylib
    wasm-bindgen --target web --out-dir /tmp/kassiber-bindings target/wasm32-unknown-unknown/release/kassiber_verify.wasm

The example embeds example.pdf in both versions of the page. It is an actual
full PDF report from a disposable two-transaction book with fictional data.
Replace it when changing the pinned development image. KPROOF1 contains a
RISC Zero receipt. KEXPORT1 binds the original file bytes or folder to a code.
An optional KLEDGER1 calculation in that journal shows totals independently
of the rendered figures. The page never compares the two. The native offline
kassiber-proof tool rebuilds ordinary report PDFs and checks three figures of
a full PDF, XLSX or CSV ZIP report against the ledger. Do not claim that check
here. The regression checks an edit to the report bytes.
Set VERIFY_EXPORT_FILE to an export with its original .verify-qr.png to test
matching, substitution and damage to an attached proof. Exports with and without
calculated totals both work. Separate several paths with a colon. Set VERIFY_PROOF_PDF to check
another development calculation PDF offline. The
verifier accepts the pinned development image as unsigned or a program attested
by the embedded Ed25519 release key and a signed manifest. Check the release
status separately. Never infer authorship, input completeness or accuracy from
a calculation proof. The older sum proof is outside this verifier.

## File and folder checks

The KFILE1 comparison supports exports from all countries and any file
format. No report parser runs. All labels are optional and unverified.
The QR link carries the code only in its fragment. Never log the full
URL or transmit it to the site. The scanner accepts the exact canonical
URL or bare payloads without navigating. The camera requires a click
and stops on success, cancellation, timeout or hiding the tab.

Keep QR files outside checked folders. Choose the root folder via the
folder picker, or use a ZIP as a single file. Files stream into the Rust
checker in 1 MiB chunks. It binds relative paths and file content, skips
empty directories and orders names by UTF-8 bytes. See the Rust README
for wire format and limits. A code can be replaced along with an export,
so obtain it through a trusted channel.

After building, run the regression from the site root with Node 24.

    node scripts/check-verify.mjs

This exercises the compiled page and actual Wasm with a simulated DOM and
camera, and checks for unexpected fetches. It also fails if another page
loads the verifier or loses its link. A mismatch, an unreadable file and
a code still waiting for its file must stay three distinct results. Still test camera permission
and autofocus on a real device before publishing.

KPDF1 compares the complete PDF including the canonical QR stream. The
browser reads at most 128 MiB for this check. A code supplied separately
always takes priority. PDFs without a receipt establish internal consistency only. To cover this flow, set VERIFY_SAMPLE_PDF to a synthetic exported
PDF before running the regression.

The Astro build also writes verify/kassiber-verify.html. This download
embeds the page module and Wasm with a restrictive offline CSP. The dev
server serves the most recent build for that download.
