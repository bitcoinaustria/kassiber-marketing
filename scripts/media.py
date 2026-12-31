"""Rebuild shared site media from a Kassiber release, or check an existing capture."""
import argparse
import hashlib
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
from urllib.parse import quote
from urllib.request import urlopen

HERE = Path(__file__).resolve().parent
PUBLIC = HERE.parent / "public"
MANIFEST = HERE / "media.json"
SPEC = HERE / "clips.json"
CLIPS = json.loads(SPEC.read_text())["clips"]
GITHUB = "https://api.github.com/repos/bitcoinaustria/kassiber"
UI_PATHS = ("crates/kassiber-desktop", "assets/i18n/locales/en")


def git(repo, *args):
    return subprocess.check_output(["git", "-C", repo, *args], text=True).strip()


def digest(paths):
    h = hashlib.sha256()
    for path in paths:
        if not path.is_file() or not path.stat().st_size:
            sys.exit(f"Missing media: {path}")
        h.update(path.name.encode())
        h.update(hashlib.sha256(path.read_bytes()).digest())
    return h.hexdigest()


def recipe_digest():
    return digest([SPEC, HERE / "capture-screens.sh", HERE / "capture-clips.py"])


def snapshot(root):
    # Hash each family together so a partial recording can't silently mix revisions.
    clips = {name: digest(root / "clips" / (name + suffix) for suffix in
                          (".mp4", "-1120.mp4", ".webp", "-1120.webp", ".gif")) for name in CLIPS}
    screens = sorted((root / "screens").glob("*.webp"))
    if not screens:
        sys.exit("No screenshots captured")
    return {"recipes": recipe_digest(), "clips": clips, "screens": digest(screens)}


def gifs(folder):
    for name in CLIPS:
        # A shared palette keeps flat UI colours stable as the pointer moves.
        graph = ("fps=10,scale=896:-2:flags=lanczos,split[a][b];"
                 "[a]palettegen=stats_mode=full[p];[b][p]paletteuse=dither=bayer:bayer_scale=4:diff_mode=rectangle")
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", folder / f"{name}-1120.mp4",
                        "-filter_complex", graph, "-loop", "0", folder / f"{name}.gif"], check=True)


def review_baseline():
    saved = json.loads(MANIFEST.read_text())
    return saved.get("release") or saved.get("review_baseline")


def install_media(root, repo, commit, release=None):
    gifs(root / "clips")
    trees = {path: git(repo, "rev-parse", f"{commit}:{path}") for path in UI_PATHS}
    info = {"release": release, "commit": commit, "trees": trees, **snapshot(root)}
    # A local commit preview must neither claim a release nor reset the queue.
    if not release and MANIFEST.exists():
        info["review_baseline"] = review_baseline()
    for directory in ("screens", "clips"):
        shutil.copytree(root / directory, PUBLIC / directory, dirs_exist_ok=True)
    MANIFEST.write_text(json.dumps(info, indent=2) + "\n")
    print(f"Captured {len(CLIPS)} clips from {commit}. Review /screens/ and /docs/ before publishing.")


def refresh(repo, ref):
    for tool in ("git", "ffmpeg", "tar"):
        if not shutil.which(tool):
            sys.exit(f"Install {tool} before recording.")
    if sys.platform == "darwin":
        if not all(shutil.which(tool) for tool in ("swiftc", "cwebp")):
            sys.exit("Install the Xcode command line tools and cwebp before recording.")
    else:
        from PIL import features
        if not features.check("webp"):
            sys.exit("Install Pillow with WebP support before recording.")
    # A capture uses demo data only, even when a separate custom recording
    # setup has been configured for an external model.
    if any(part.get("network") for spec in CLIPS.values() for part in spec.get("parts", [spec])):
        sys.exit("Shared site recordings must be offline.")
    commit = git(repo, "rev-parse", "--verify", "--end-of-options", ref + "^{commit}")
    with tempfile.TemporaryDirectory() as tmp:
        # Only build tracked files. A dirty app checkout must never be labelled a release.
        work = Path(tmp)
        archive = work / "app.tar"
        subprocess.run(["git", "-C", repo, "archive", "-o", archive, commit], check=True)
        subprocess.run(["tar", "-xf", archive, "-C", work], check=True)
        env = {k: v for k, v in os.environ.items() if not k.startswith("KASSIBER_")}
        env.update(KASSIBER_BUILD_COMMIT=commit, CARGO_TARGET_DIR=str(work / "target"),
                   CARGO_BUILD_BUILD_DIR=str(work / "target"),
                   KASSIBER_CAPTURE_UI=str(work / "target/release/kassiber-desktop"),
                   KASSIBER_SCREENS_OUT=str(work / "screens"), KASSIBER_CLIPS_OUT=str(work / "clips"))
        # Use the release's rust-toolchain.toml even on hosts with a global Cargo shim.
        rust_bin = Path(os.environ.get("CARGO_HOME", Path.home() / ".cargo")) / "bin"
        build_env = env.copy()
        if (rust_bin / "rustup").is_file():
            build_env["PATH"] = str(rust_bin) + os.pathsep + env["PATH"]
        for args in (["-p", "kassiber"], ["--manifest-path", "crates/kassiber-desktop/Cargo.toml"]):
            subprocess.run(["cargo", "build", "--release", "--locked", *args], cwd=work, env=build_env, check=True)
        subprocess.run([HERE / "capture-screens.sh", work], env=env, check=True)
        subprocess.run([sys.executable, HERE / "capture-clips.py", work], env=env, check=True)
        release = ref if ref.startswith("v") and ref in git(repo, "tag", "--points-at", commit).splitlines() else None
        install_media(work, repo, commit, release)


def check(latest):
    saved = json.loads(MANIFEST.read_text())
    for key, value in snapshot(PUBLIC).items():
        if value != saved[key]:
            sys.exit(f"Capture mismatch in {key}. Run the media refresh and review the result.")
    print("Media matches the recorded set from", saved["commit"])
    if latest:
        # Include prereleases, just like /download. Run this outside the website build.
        with urlopen(f"{GITHUB}/releases?per_page=1", timeout=30) as response:
            tag = json.load(response)[0]["tag_name"]
        for path in UI_PATHS:
            parent, name = path.rsplit("/", 1)
            url = f"{GITHUB}/contents/{parent}?ref={quote(tag, safe='')}"
            with urlopen(url, timeout=30) as response:
                tree = next((item["sha"] for item in json.load(response) if item["name"] == name), None)
            if not tree or tree != saved["trees"][path]:
                sys.exit(f"{path} changed in {tag}. Review the footage and run "
                         f"python3 scripts/media.py refresh /path/to/kassiber {tag}")
        print(f"Desktop sources and English labels match {tag}")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    commands = parser.add_subparsers(dest="action", required=True)
    capture = commands.add_parser("refresh")
    capture.add_argument("repo", type=Path)
    capture.add_argument("ref", help="A trusted local Kassiber release tag or commit")
    commands.add_parser("check").add_argument("--latest", action="store_true")
    args = parser.parse_args()
    if args.action == "refresh":
        refresh(args.repo.resolve(), args.ref)
    else:
        check(args.latest)
