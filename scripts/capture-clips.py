#!/usr/bin/env python3
"""Record the homepage and guide clips (public/clips/) from the real desktop app.

    scripts/capture-clips.py <kassiber checkout> [clip ...]

Same setup as capture-screens.sh (a fresh copy of the bundled demo book, every
preference file in a temp directory, KASSIBER_NO_EGRESS=1), but each clip is a
scripted session: scripts/clips.json lists, per clip, a scene to start from and
timed steps (pointer moves, clicks, typing, keys, scrolls, drags). The desktop
replays them headless and streams the frames into ffmpeg (Rune's --video);
then ffmpeg draws traffic lights on macOS and a pointer that follows the
same path, and writes two H.264 sizes and two WebP posters per clip.

Step targets are element keys (the centre of the element, or `at` [fx, fy]
inside it, read from a --tree of the app at that moment) or [x, y] points, so
a script survives layout changes the way the screenshot scenes do.
"""
import json
import math
import os
import pathlib
import shutil
import subprocess
import sys
import tempfile

SITE = pathlib.Path(__file__).resolve().parent.parent
# KASSIBER_CLIPS_SPEC=<file> records the clips of another script file (a one-off share clip, say).
SPEC = json.loads(pathlib.Path(os.environ.get("KASSIBER_CLIPS_SPEC", SITE / "scripts" / "clips.json")).read_text())
OUT = pathlib.Path(os.environ.get("KASSIBER_CLIPS_OUT", SITE / "public" / "clips"))  # KASSIBER_CLIPS_OUT=<dir> writes elsewhere
FPS = 30
SCALE = 2

SWIFT = r"""
import CoreGraphics
import Foundation
import ImageIO
import UniformTypeIdentifiers

let scale = CGFloat(Double(CommandLine.arguments[1])!)
let dir = CommandLine.arguments[2]
func rgb(_ hex: UInt32, _ a: CGFloat = 1) -> CGColor {
    CGColor(srgbRed: CGFloat(hex >> 16 & 0xff) / 255, green: CGFloat(hex >> 8 & 0xff) / 255,
            blue: CGFloat(hex & 0xff) / 255, alpha: a)
}
func canvas(_ w: CGFloat, _ h: CGFloat) -> CGContext {
    let ctx = CGContext(data: nil, width: Int(w * scale), height: Int(h * scale), bitsPerComponent: 8,
                        bytesPerRow: 0, space: CGColorSpace(name: CGColorSpace.sRGB)!,
                        bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue)!
    ctx.translateBy(x: 0, y: h * scale)
    ctx.scaleBy(x: scale, y: -scale)  // points, top-left origin
    return ctx
}
func save(_ ctx: CGContext, _ name: String) {
    let url = URL(fileURLWithPath: dir).appendingPathComponent(name) as CFURL
    let out = CGImageDestinationCreateWithURL(url, UTType.png.identifier as CFString, 1, nil)!
    CGImageDestinationAddImage(out, ctx.makeImage()!, nil)
    guard CGImageDestinationFinalize(out) else { fatalError("could not write \(name)") }
}
// The traffic lights, as capture-screens.sh draws them (macOS 27 window, 14 pt at x 14/37/60, y 13).
let lights = canvas(90, 40)
for (i, l) in [(0xFF5F57, 0xE0443E), (0xFEBC2E, 0xDEA123), (0x28C840, 0x1AAB29)].enumerated() {
    let disc = CGRect(x: 14 + 23 * CGFloat(i), y: 13, width: 14, height: 14)
    lights.setFillColor(rgb(UInt32(l.0))); lights.fillEllipse(in: disc)
    lights.setStrokeColor(rgb(UInt32(l.1))); lights.setLineWidth(0.5)
    lights.strokeEllipse(in: disc.insetBy(dx: 0.25, dy: 0.25))
}
save(lights, "lights.png")
// The macOS arrow pointer, tip at (6, 6) of a 30 pt box: black with a white rim and a soft shadow.
let cur = canvas(30, 30)
let arrow = CGMutablePath()
let pts: [(CGFloat, CGFloat)] = [(0, 0), (0, 16.6), (4.1, 12.9), (6.7, 18.9), (9.4, 17.8), (6.9, 11.9), (12.4, 11.9)]
arrow.move(to: CGPoint(x: 6 + pts[0].0, y: 6 + pts[0].1))
for p in pts.dropFirst() { arrow.addLine(to: CGPoint(x: 6 + p.0, y: 6 + p.1)) }
arrow.closeSubpath()
cur.setShadow(offset: CGSize(width: 0, height: -1.2), blur: 3, color: rgb(0x000000, 0.45))
cur.addPath(arrow); cur.setFillColor(rgb(0xFFFFFF)); cur.setStrokeColor(rgb(0xFFFFFF))
cur.setLineWidth(2.6); cur.setLineJoin(.round); cur.drawPath(using: .fillStroke)
cur.setShadow(offset: .zero, blur: 0, color: nil)
cur.addPath(arrow); cur.setFillColor(rgb(0x000000)); cur.fillPath()
save(cur, "cursor.png")
"""
CURSOR_TIP = 6  # points from the cursor image's corner to the arrow's tip


def run(cmd, **kw):
    return subprocess.run(cmd, check=True, **kw)


def ease(kind, u):
    u = min(1.0, max(0.0, u))
    if kind == "linear":
        return u
    if kind == "smooth":  # Rune's drag hand
        return u * u * (3 - 2 * u)
    return 0.5 - 0.5 * math.cos(math.pi * u)  # sine in-out


class Part:
    """One scripted run of the app: a scene, then timed steps."""

    def __init__(self, clip, idx, spec, start):
        self.clip, self.idx, self.spec, self.env = clip, idx, spec, clip.env
        self.size = clip.size
        self.w, self.h = clip.w, clip.h
        self.start = tuple(float(v) for v in spec.get("start", start))
        self.trees = {}
        self.tag = f"{clip.name}-{idx}"

    def ui(self, *args):
        data = pathlib.Path(self.env["BOOK"]) / "data"
        for f in data.glob(".operator-owner.lock*"):
            f.unlink()
        cmd = [self.env["UI"], "--data-root", str(data), "--size", self.size, *self.spec["scene"], *args]
        env = self.env
        # "network": a part that talks to a live service (an AI provider on this machine, say), so it
        # runs without KASSIBER_NO_EGRESS; "realtime" then holds each frame to the wall clock, so
        # answers arrive at the pace they really did.
        if self.spec.get("network"):
            env = {k: v for k, v in env.items() if k != "KASSIBER_NO_EGRESS"}
        # The desktop saves its preferences on the way out (open panels, the last route): put them
        # back, so a probe never leaves the recording a different starting state.
        prefs = pathlib.Path(self.env["KASSIBER_DESKTOP_PREFS_FILE"])
        saved = prefs.read_bytes() if prefs.exists() else None
        try:
            run(cmd, cwd=self.env["WORK"], env=env, stdout=subprocess.DEVNULL)
        finally:
            if saved is not None:
                prefs.write_bytes(saved)

    # -- the element tree at time t (for key targets)
    def tree(self, t, events):
        if t not in self.trees:
            work = pathlib.Path(self.env["WORK"])
            script, out = work / f"{self.tag}-probe.json", work / f"{self.tag}-tree.json"
            evs = [e for e in events if e["t"] < t] + [{"t": t, "type": "mark", "name": "end"}]
            script.write_text(json.dumps({"events": evs}))
            self.ui("--scale", "1", "--script", str(script), "--tree", str(out), "--at", str(t))
            rects = {}

            def walk(n):
                if isinstance(n, dict):
                    if n.get("key") and n.get("rect"):
                        rects.setdefault(n["key"], n["rect"])
                    for v in n.values():
                        walk(v)
                elif isinstance(n, list):
                    for v in n:
                        walk(v)

            walk(json.loads(out.read_text()))
            self.trees[t] = rects
        return self.trees[t]

    def point(self, target, at, t, events):
        if isinstance(target, list):
            return tuple(float(v) for v in target)
        rects = self.tree(t, events)
        if target not in rects:
            stem = target.split("-")[0]
            sys.exit(f"{self.tag}: no element {target!r} at {t}s (keys like it: {[k for k in rects if stem in k][:15]})")
        x, y, w, h = rects[target]
        fx, fy = at or (0.5, 0.5)
        return (x + w * fx, y + h * fy)

    # -- steps -> Rune script events + the pointer's path, segs: (t0, t1, p0, p1, ease)
    def build(self):
        events, segs, pos = [], [], self.start
        events.append({"t": 0.02, "type": "move", "x": pos[0], "y": pos[1]})
        for s in sorted(self.spec.get("steps", []), key=lambda s: s["t"]):
            t = s["t"]
            if "to" in s:
                p1 = self.point(s["to"], s.get("at"), t, events)
                if "nudge" in s:
                    p1 = (p1[0] + s["nudge"][0], p1[1] + s["nudge"][1])
                dur, kind = s.get("dur", 0.7), s.get("ease", "sine")
                segs.append((t, t + dur, pos, p1, kind))
                n = max(1, round(dur * 60))
                for i in range(1, n + 1):
                    u = ease(kind, i / n)
                    events.append({"t": round(t + dur * i / n, 4), "type": "move",
                                   "x": round(pos[0] + (p1[0] - pos[0]) * u, 2),
                                   "y": round(pos[1] + (p1[1] - pos[1]) * u, 2)})
                pos = p1
            elif "tap" in s:
                events.append({"t": t, "type": "tap", "x": pos[0], "y": pos[1]})
            elif "type" in s:
                events.append({"t": t, "type": "type", "text": s["type"], "every": s.get("every", 0.06)})
            elif "key" in s:
                ev = {"t": t, "type": "key", "name": s["key"]}
                ev.update({k: v for k, v in s.items() if k in ("cmd", "shift", "alt", "ctrl")})
                events.append(ev)
            elif "scroll" in s:
                dx, dy = s["scroll"] if isinstance(s["scroll"], list) else (0, s["scroll"])
                events.append({"t": t, "type": "scroll", "x": pos[0], "y": pos[1], "dx": dx, "dy": dy,
                               "dur": s.get("dur", 0.6)})
            elif "drag" in s:
                dx, dy = s["drag"]
                dur = s.get("dur", 0.8)
                events.append({"t": t, "type": "drag", "x": pos[0], "y": pos[1], "dx": dx, "dy": dy, "dur": dur})
                p1 = (pos[0] + dx, pos[1] + dy)
                segs.append((t, t + dur, pos, p1, "smooth"))
                pos = p1
            else:
                sys.exit(f"{self.tag}: unknown step {s}")
        events.append({"t": self.spec["end"], "type": "mark", "name": "end"})
        events.sort(key=lambda e: e["t"])
        return events, segs, pos

    def record(self):
        work = pathlib.Path(self.env["WORK"])
        events, segs, end_pos = self.build()
        script = work / f"{self.tag}.json"
        script.write_text(json.dumps({"events": events}))
        raw = work / f"{self.tag}-raw.mp4"
        raw.unlink(missing_ok=True)
        live = ["--realtime"] if self.spec.get("realtime") else []
        self.ui("--scale", str(SCALE), "--fps", str(FPS), *live, "--script", str(script), "--video", str(raw))
        return raw, segs, end_pos


class Clip:
    def __init__(self, name, spec, env):
        self.name, self.spec, self.env = name, spec, env
        self.size = spec.get("size", SPEC["size"])
        self.w, self.h = (int(v) for v in self.size.split("x"))

    # The pointer's x or y as an ffmpeg expression of t, in output pixels at the cursor image's corner.
    @staticmethod
    def path_expr(segs, start, axis, k):
        def px(v):
            return (v - CURSOR_TIP) * k

        def interp(t0, t1, a, b, kind):
            u = f"((t-{t0:.4f})/{t1 - t0:.4f})"
            f = {"linear": u, "smooth": f"({u}*{u}*(3-2*{u}))"}.get(kind, f"(0.5-0.5*cos(PI*{u}))")
            return f"({a:.2f}+({b - a:.2f})*{f})"

        expr = f"{px((segs[-1][3] if segs else start)[axis]):.2f}"
        for i in range(len(segs) - 1, -1, -1):
            t0, t1, p0, p1, kind = segs[i]
            before = px((segs[i - 1][3] if i else start)[axis])
            expr = (f"if(lt(t,{t0:.4f}),{before:.2f},"
                    f"if(lt(t,{t1:.4f}),{interp(t0, t1, px(p0[axis]), px(p1[axis]), kind)},{expr}))")
        return expr

    def record(self):
        work = pathlib.Path(self.env["WORK"])
        parts = self.spec.get("parts", [self.spec])
        pos = tuple(float(v) for v in parts[0].get("start", [self.w * 0.62, self.h * 0.86]))
        start, raws, segs, offset = pos, [], [], 0.0
        for i, ps in enumerate(parts):
            part = Part(self, i, ps, pos)
            if i == 0:
                start = part.start
            elif part.start != pos:  # a part that starts elsewhere: the pointer jumps with the cut
                segs.append((offset, offset + 1e-3, pos, part.start, "linear"))
            raw, psegs, pos = part.record()
            raws.append(raw)
            segs += [(a + offset, b + offset, p0, p1, kind) for a, b, p0, p1, kind in psegs]
            offset += ps["end"]
        k = SCALE
        x, y = self.path_expr(segs, start, 0, k), self.path_expr(segs, start, 1, k)
        n = len(raws)
        inputs = sum((["-i", str(r)] for r in raws), [])
        graph = "".join(f"[{i}:v]" for i in range(n)) + f"concat=n={n}:v=1:a=0[c];" if n > 1 else "[0:v]null[c];"
        graph += f"[c][{n}:v]overlay=0:0[a];"
        if self.spec.get("cursor", True):
            graph += f"[a][{n + 1}:v]overlay=x='{x}':y='{y}':eval=frame[v]"
        else:
            graph += "[a]null[v]"
        master = work / f"{self.name}-master.mp4"
        run(["ffmpeg", "-loglevel", "error", "-y", *inputs, "-i", str(work / "lights.png"),
             "-i", str(work / "cursor.png"), "-filter_complex", graph, "-map", "[v]",
             "-c:v", "libx264", "-crf", "12", "-preset", "fast", "-pix_fmt", "yuv420p", str(master)])
        OUT.mkdir(parents=True, exist_ok=True)
        for width, crf, suffix in ((self.w * SCALE, 30, ""), (self.w, 28, f"-{self.w}")):
            run(["ffmpeg", "-loglevel", "error", "-y", "-i", str(master), "-vf", f"scale={width}:-2:flags=lanczos",
                 "-c:v", "libx264", "-crf", str(crf), "-preset", "veryslow", "-tune", "animation",
                 "-pix_fmt", "yuv420p", "-movflags", "+faststart", "-an", str(OUT / f"{self.name}{suffix}.mp4")])
        png = work / f"{self.name}-poster.png"
        run(["ffmpeg", "-loglevel", "error", "-y", "-ss", str(self.spec.get("poster", 0)), "-i", str(master),
             "-frames:v", "1", str(png)])
        if sys.platform != "darwin":
            from PIL import Image
            with Image.open(png) as poster:
                poster.save(OUT / f"{self.name}.webp", quality=80)
                poster.resize((self.w, self.h), Image.Resampling.LANCZOS).save(
                    OUT / f"{self.name}-{self.w}.webp", quality=80)
        else:
            run(["cwebp", "-quiet", "-q", "80", str(png), "-o", str(OUT / f"{self.name}.webp")])
            run(["cwebp", "-quiet", "-q", "80", "-resize", str(self.w), "0", str(png), "-o",
                 str(OUT / f"{self.name}-{self.w}.webp")])
        sizes = " ".join(f"{(OUT / f).stat().st_size // 1024}K" for f in (f"{self.name}.mp4", f"{self.name}-{self.w}.mp4"))
        print(f"{OUT / self.name}.mp4  {offset:.1f}s  {sizes}")


def book_key(text):
    h = 0xCBF29CE484222325
    for c in text.encode():
        h = ((h ^ c) * 0x100000001B3) & 0xFFFFFFFFFFFFFFFF
    return f"db#{h:016x}"


def main():
    if len(sys.argv) < 2:
        sys.exit(__doc__)
    repo = pathlib.Path(sys.argv[1]).expanduser().resolve()
    only = sys.argv[2:]
    bin_ = repo / "target/release/kassiber"
    ui = pathlib.Path(os.environ.get("KASSIBER_CAPTURE_UI", repo / "crates/kassiber-desktop/target/release/kassiber-desktop"))
    if not (bin_.exists() and ui.exists()):
        sys.exit(f"build {bin_} and {ui} first")
    for tool in (("swiftc", "ffmpeg", "cwebp") if sys.platform == "darwin" else ("ffmpeg",)):
        if not shutil.which(tool):
            sys.exit(f"needs {tool}")
    # KASSIBER_CLIPS_WORK=<dir> keeps the book and the drawn art between runs (for iterating on a script).
    keep = os.environ.get("KASSIBER_CLIPS_WORK")
    work = pathlib.Path(keep) if keep else pathlib.Path(tempfile.mkdtemp())
    work.mkdir(parents=True, exist_ok=True)
    try:
        home = work / "home"
        home.mkdir(exist_ok=True)
        env = dict(os.environ, HOME=str(home), XDG_DATA_HOME=str(home / "data"),
                   XDG_CONFIG_HOME=str(home / "config"), XDG_CACHE_HOME=str(home / "cache"),
                   KASSIBER_BIN=str(bin_), KASSIBER_NO_EGRESS="1", UI=str(ui), WORK=str(work),
                   KASSIBER_OFFLINE_PREFERENCE_FILE=str(work / "offline.json"),
                   KASSIBER_WALLET_BACKEND_LOOKUP_FILE=str(work / "lookup.json"),
                   KASSIBER_AGENT_ACCESS_FILE=str(work / "agents.json"),
                   KASSIBER_UPDATE_PREFERENCE_FILE=str(work / "update.json"),
                   KASSIBER_UPDATE_CACHE_FILE=str(work / "update-cache.json"),
                   KASSIBER_DESKTOP_PREFS_FILE=str(work / "desktop-ui.json"))
        fresh = not (work / "demo").exists()
        if fresh:
            (work / "demo").mkdir()
            run([str(bin_), "projects", "demo", "--example", "business", "--path", str(work / "demo")], env=env, stdout=subprocess.DEVNULL)
        book = next(p for p in (work / "demo").iterdir() if p.is_dir())
        env["BOOK"] = str(book)
        if fresh:
            run([str(bin_), "--data-root", str(book / "data"), "journals", "process"], env=env,
                stdout=subprocess.DEVNULL)
        # The overview chart shows the book's whole history (see capture-screens.sh).
        (work / "desktop-ui.json").write_text(json.dumps(
            {"schemaVersion": 1, "ui": {"bookChartPeriods": {book_key(str(book / "data")): "all"}}}))
        env["KASSIBER_DESKTOP_PREFS_TOOLING"] = "1"
        if sys.platform != "darwin":
            from PIL import Image, ImageDraw
            # Outside macOS the title bar uses the entire leading edge for controls.
            Image.new("RGBA", (2, 2)).save(work / "lights.png")
            cursor = Image.new("RGBA", (120, 120))
            points = [(24, 24), (24, 90), (40, 76), (51, 100), (62, 95), (51, 71), (74, 71)]
            draw = ImageDraw.Draw(cursor)
            draw.line(points + [points[0]], fill="white", width=10, joint="curve")
            draw.polygon(points, fill="black")
            cursor.resize((30 * SCALE, 30 * SCALE), Image.Resampling.LANCZOS).save(work / "cursor.png")
        elif not (work / "cursor.png").exists():
            (work / "art.swift").write_text(SWIFT)
            run(["swiftc", "-O", "-o", str(work / "art"), str(work / "art.swift")])
            run([str(work / "art"), str(SCALE), str(work)])
        for name, spec in SPEC["clips"].items():
            if not only or name in only:
                Clip(name, spec, env).record()
    finally:
        if not keep:
            shutil.rmtree(work, ignore_errors=True)


if __name__ == "__main__":
    main()
