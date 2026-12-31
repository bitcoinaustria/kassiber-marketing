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

## Writing a guide

The [docs index](http://localhost:4173/docs/) and article pages come from
`src/content/docs/*.md`. Add one file per task. The filename becomes the
URL, so `wallets.md` lives at `/docs/wallets/`. Keep published filenames stable.

```md
---
title: Connect a wallet
description: Bring in balances and transactions while keeping spending keys in your wallet.
section: Getting started
clip: add
order: 30
---

## Choose a source

Open **Wallets & sources → Add source**.
```

Choose a section from `src/lib/docs.ts`. Lower numbers appear first within
each section. Use level-two headings for the page outline and root-relative
links for other guides. When adding a screenshot, use demo data and link
the smaller image to the full-size file. Check the steps against the
released app before publishing.

Astro builds the directory, sidebar, previous/next links, local search and
sitemap from the collection. Search runs in the browser over the bundled
guide text. No external index or API key is required.

## Changelog

Astro fetches public GitHub releases at build time. Published 1.0 alphas
and later releases appear automatically on the next build. Drafts, held
releases and withdrawn versions stay out of the list. The short history
before 1.0 lives in `src/pages/changelog.astro`.

The dev server caches release data for five minutes in `.astro/changelog.json`.
If GitHub is unavailable, the page uses the local cache or links to GitHub
Releases when there is no cache.

## Updating the footage

The homepage, docs and gallery share recordings of the desktop app’s demo
book. Use the optional `clip` field above to put a recording at the top
of a guide. Pick the name from `scripts/clips.json`. The guide plays on
request. The GIF download comes from that same recording.

To refresh everything from a trusted release tag available in a local
Kassiber repository, use the app’s Rust toolchain and build prerequisites,
Python 3 and FFmpeg with libx264. On macOS install Swift and cwebp. On Linux
install Pillow with WebP support and use a machine with headless Vulkan.

```sh
python3 scripts/media.py refresh /path/to/kassiber v1.0.0-alpha.8
python3 scripts/media.py check
```

The refresh builds a temporary copy of that revision, runs the scripted
demo scenes and produces the screenshots, two MP4 sizes, posters and
looping GIFs. The site assets are replaced only after rendering and
encoding finish. Review the results at `/screens/`, including pointer
positions, PDF previews and text legibility. Check the mobile crops on the
homepage and update the guide steps if the labels changed. Commit the
assets and `scripts/media.json` together.

CI checks the captured set against the recording scripts. To compare the
desktop source tree and English labels with the latest release, run
`python3 scripts/media.py check --latest`. A difference prompts review.
It can include changes with no visual effect, and changes elsewhere can
also affect what the app displays.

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
  pointer and, on macOS, traffic lights drawn on by ffmpeg. Set `KASSIBER_CLIPS_WORK=<dir>`
  to keep the book between runs while tuning a script.
- The mark and wordmark geometry in `src/lib/brand.ts` is copied from the
  app repository's icon and wordmark SVGs.
- The source-of-funds section illustrates a fictional 0.25 BTC sale for
  €20,000. The seven stops illustrate a route reconstructed from the
  owner's records. CoinJoin and PayJoin require separate evidence.

## Verification

```sh
python3 scripts/media.py check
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
