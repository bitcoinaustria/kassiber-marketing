# Kassiber marketing site

Standalone Astro source for the Kassiber marketing site.

Kassiber was vibed with [T3 Code](https://github.com/pingdotgg/t3code), and this
website is based on its awesome open-source marketing site. The shoutout goes
beyond the website: T3 Code helped make Kassiber itself happen. Huge thanks to
its contributors for publishing their work under the MIT license. Go check it
out.

The website source is licensed under the original MIT license in
[LICENSE](LICENSE).

## Development

Requires Node.js 24 or newer.

```sh
pnpm install
pnpm run dev
```

## Design notes

- The backdrops are live WebGL, not images: `DitherField.astro` renders
  ordered-dither light (horizon, streak, eclipse, sunrise) on the pixel grid
  of the app's mark. It draws only while on screen and settles to one still
  frame under reduced motion.
- Every screenshot is the real desktop app. `scripts/capture-screens.sh
  <kassiber checkout>` re-renders them headlessly from the app's bundled demo
  book (needs release builds of `kassiber` and `kassiber-desktop`).
- The homepage windows play clips of the app in use. `scripts/capture-clips.py
  <kassiber checkout> [clip ...]` records them from the same demo book: each
  clip in `scripts/clips.json` is a scene plus timed steps (pointer moves to
  element keys, clicks, typing, scrolls, drags), replayed headlessly, with the
  pointer and traffic lights drawn on by ffmpeg. Set `KASSIBER_CLIPS_WORK=<dir>`
  to keep the book between runs while tuning a script.
- The mark and wordmark geometry in `src/lib/brand.ts` is copied from the
  app repository's icon and wordmark SVGs.
- The source-of-funds section illustrates a fictional 0.25 BTC sale for
  €20,000. The seven stops illustrate a route reconstructed from the
  owner's records. CoinJoin and PayJoin require separate evidence.

## Verification

```sh
pnpm run typecheck
pnpm run build
node scripts/check-verify.mjs
```

The last command tests the built `/verify/` page in Chromium and that no other
page loads its code. Details are in `src/lib/kassiber-verify/README.md`.

## Deployment

The site is a static-assets-only Cloudflare Worker (`wrangler.jsonc`), deployed
by Workers Builds from the GitHub repo:

- pushes to `main` build and deploy to production (`kassiber.app`)
- every other branch (including PR branches) uploads a preview version, and
  Cloudflare comments the preview URL on the PR

To check the production behaviour locally (404 page, trailing slashes):

```sh
pnpm run preview
```
