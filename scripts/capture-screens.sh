#!/usr/bin/env bash
# Re-render shared site screenshots (public/screens/) from the real desktop
# app, headless, on a copy of the app's bundled demo book, then give each the
# rounded window corners and (on macOS) the native traffic lights.
#
#   scripts/capture-screens.sh <kassiber checkout with release builds>
#
# The checkout needs `cargo build --release -p kassiber` (root) and
# `cargo build --release` (crates/kassiber-desktop, default features: the
# headless --snap tooling is compiled out of shipped builds). Nothing here
# touches your own books or preferences: the demo copy and every preference
# file live in a temp directory, and KASSIBER_NO_EGRESS=1 keeps it offline.
# macOS uses CoreGraphics (swiftc) and cwebp. Linux uses Pillow and the native Linux title bar.
set -euo pipefail

repo="${1:?usage: $0 <kassiber checkout>}"
site="$(cd "$(dirname "$0")/.." && pwd)"
bin="$repo/target/release/kassiber"
ui="${KASSIBER_CAPTURE_UI:-$repo/crates/kassiber-desktop/target/release/kassiber-desktop}"
out="${KASSIBER_SCREENS_OUT:-$site/public/screens}"
mkdir -p "$out"
[[ -x "$bin" && -x "$ui" ]] || { echo "build $bin and $ui first" >&2; exit 1; }

work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT
# Even demo startup checks the default app-data location for legacy state.
mkdir -p "$work/home"
demo_run() {
  HOME="$work/home" XDG_DATA_HOME="$work/home/data" XDG_CONFIG_HOME="$work/home/config" \
    XDG_CACHE_HOME="$work/home/cache" "$@"
}
export KASSIBER_BIN="$bin" KASSIBER_NO_EGRESS=1
export KASSIBER_WALLET_BACKEND_LOOKUP_FILE="$work/lookup.json" \
  KASSIBER_OFFLINE_PREFERENCE_FILE="$work/offline.json" \
  KASSIBER_AGENT_ACCESS_FILE="$work/agents.json" \
  KASSIBER_UPDATE_PREFERENCE_FILE="$work/update.json" \
  KASSIBER_UPDATE_CACHE_FILE="$work/update-cache.json" \
  KASSIBER_DESKTOP_PREFS_FILE="$work/desktop-ui.json"
mkdir -p "$work/demo" "$work/png" "$work/framed"

if [[ "$(uname)" == Darwin ]]; then
# The window frame, in points, measured on the real window (macOS 27, the
# app's `Titlebar::new(40.0).traffic_lights(14.0, 13.0)`): 14 pt buttons
# whose frames start at x 14, 37 and 60 and y 13 (centres on the 20 pt line),
# and a 16 pt window corner radius. Colours are the active window's.
cat > "$work/frame.swift" <<'SWIFT'
import CoreGraphics
import Foundation
import ImageIO
import UniformTypeIdentifiers

let args = CommandLine.arguments
let scale = CGFloat(Double(args[3])!)
guard let src = CGImageSourceCreateWithURL(URL(fileURLWithPath: args[1]) as CFURL, nil),
      let image = CGImageSourceCreateImageAtIndex(src, 0, nil) else { fatalError("unreadable \(args[1])") }
let (w, h) = (image.width, image.height)
let ctx = CGContext(data: nil, width: w, height: h, bitsPerComponent: 8, bytesPerRow: 0,
                    space: CGColorSpace(name: CGColorSpace.sRGB)!,
                    bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue)!
let size = CGSize(width: CGFloat(w) / scale, height: CGFloat(h) / scale)
// Points, top-left origin.
ctx.translateBy(x: 0, y: CGFloat(h))
ctx.scaleBy(x: scale, y: -scale)
func rgb(_ hex: UInt32) -> CGColor {
    CGColor(srgbRed: CGFloat(hex >> 16 & 0xff) / 255, green: CGFloat(hex >> 8 & 0xff) / 255,
            blue: CGFloat(hex & 0xff) / 255, alpha: 1)
}
ctx.addPath(CGPath(roundedRect: CGRect(origin: .zero, size: size), cornerWidth: 16, cornerHeight: 16, transform: nil))
ctx.clip()
ctx.saveGState()
ctx.translateBy(x: 0, y: size.height)
ctx.scaleBy(x: 1, y: -1)
ctx.draw(image, in: CGRect(origin: .zero, size: size))
ctx.restoreGState()
let lights: [(fill: UInt32, rim: UInt32)] = [(0xFF5F57, 0xE0443E), (0xFEBC2E, 0xDEA123), (0x28C840, 0x1AAB29)]
for (i, light) in lights.enumerated() {
    let disc = CGRect(x: 14 + 23 * CGFloat(i), y: 13, width: 14, height: 14)
    ctx.setFillColor(rgb(light.fill))
    ctx.fillEllipse(in: disc)
    ctx.setStrokeColor(rgb(light.rim))
    ctx.setLineWidth(0.5)
    ctx.strokeEllipse(in: disc.insetBy(dx: 0.25, dy: 0.25))
}
let out = CGImageDestinationCreateWithURL(URL(fileURLWithPath: args[2]) as CFURL, UTType.png.identifier as CFString, 1, nil)!
CGImageDestinationAddImage(out, ctx.makeImage()!, nil)
guard CGImageDestinationFinalize(out) else { fatalError("could not write \(args[2])") }
SWIFT
swiftc -O -o "$work/frame" "$work/frame.swift"
fi

# Unpack a fresh demo book, then process its journals so no screen shows a
# "needs processing" banner.
demo_run "$bin" projects demo --example business --path "$work/demo" >/dev/null
book="$(find "$work/demo" -mindepth 1 -maxdepth 1 -type d | head -n1)"
[[ -n "$book" ]] || { echo "projects demo wrote no book" >&2; exit 1; }
demo_run "$bin" --data-root "$book/data" journals process >/dev/null

# Show the book's whole history in the overview chart, not the default year:
# the desktop keeps a chart period per book, keyed by the FNV-1a 64 hash of
# the data root exactly as passed (`db#<hex>`). Headless runs ignore the
# preferences file unless KASSIBER_DESKTOP_PREFS_TOOLING=1.
book_key() {
  local text="$1" h=-3750763034362895579 i c # 0xcbf29ce484222325
  for ((i = 0; i < ${#text}; i++)); do
    printf -v c '%d' "'${text:i:1}"
    ((h ^= c, h *= 1099511628211)) # 0x100000001b3, wrapping
  done
  printf 'db#%016x' "$h"
}
printf '{"schemaVersion":1,"ui":{"bookChartPeriods":{"%s":"all"}}}\n' \
  "$(book_key "$book/data")" > "$KASSIBER_DESKTOP_PREFS_FILE"
export KASSIBER_DESKTOP_PREFS_TOOLING=1

snap() { # name, then rune scene args
  local name="$1"; shift
  rm -f "$book"/data/.operator-owner.lock*
  (cd "$work" && demo_run "$ui" --data-root "$book/data" --size 1512x945 --scale 2 --at 3 \
    --snap "$work/png/$name.png" "$@" >/dev/null) || { echo "failed: $name" >&2; return 1; }
  if [[ -x "$work/frame" ]]; then
    "$work/frame" "$work/png/$name.png" "$work/framed/$name.png" 2
    cwebp -quiet -q 80 -alpha_q 100 "$work/framed/$name.png" -o "$out/$name.webp"
    cwebp -quiet -q 80 -alpha_q 100 -resize 1512 0 "$work/framed/$name.png" \
      -o "$out/$name-1512.webp"
  else
    python3 - "$work/png/$name.png" "$out/$name" <<'PYTHON'
import sys
from PIL import Image, ImageDraw
im = Image.open(sys.argv[1]).convert("RGBA")
mask = Image.new("L", im.size)
ImageDraw.Draw(mask).rounded_rectangle((0, 0, im.width-1, im.height-1), radius=32, fill=255)
im.putalpha(mask)
im.save(sys.argv[2] + ".webp", quality=80)
im.resize((1512, 945), Image.Resampling.LANCZOS).save(sys.argv[2] + "-1512.webp", quality=80)
PYTHON
  fi
  echo "public/screens/$name.webp"
}

snap overview     --scene route --route /overview
snap add          --scene wallets-add
snap transactions --scene route --route '/transactions?period=all'
# Matches (/transfers) opens on the demo's purchases without a fiat leg; scroll to
# its own-wallet transfers and the swap, then move the pointer off the rows.
cat > "$work/matches-scroll.json" <<'JSON'
{"events": [{"t": 0.3, "type": "scroll", "x": 900, "y": 500, "dx": 0, "dy": -330, "dur": 0.5},
  {"t": 1.3, "type": "move", "x": 760, "y": 20}, {"t": 2, "type": "mark", "name": "end"}]}
JSON
snap transfers    --scene route --route /transfers --script "$work/matches-scroll.json"
snap xfer-swap    --scene xfer-swap
snap graph-full   --scene graph-full
snap reports      --scene route --route /reports
snap egress       --scene reports-egress-sample
# The assistant is on the homepage as clips: scripts/capture-clips.py.
