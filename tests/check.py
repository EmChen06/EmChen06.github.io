"""Checks that run before the site goes live. Nothing to install.

py tests/check.py               check the files in the repo
py tests/check.py --site DIR    copy only the files that go online into DIR
py tests/check.py --push        used by .githooks/pre-push: checks every commit about to be pushed
"""
import io, re, shutil, subprocess, sys, tarfile, tempfile, zlib
from pathlib import Path

root = Path(__file__).resolve().parent.parent

# Only these go online. Add a file here if the page starts using a new one.
SITE_FILES = ["index.html", "Emilee-Chen-Resume.pdf", "favicon.svg", "touch-icon.png", "preview.png", "photos"]

NEVER = ("writing/photos/", "reference/", "CLAUDE.md", "backend/.wrangler/", "backend/.dev.vars", ".env", "node_modules/")
PHOTO_DATA = {b"Exif\0\0": "camera data", b"eXIf": "camera data", b"ns.adobe.com/xap": "photo metadata", b"Photoshop 3.0": "photo metadata"}
VIDEO_DATA = (b"\xa9xyz", b"location.ISO6709", b"loci")
UNCHECKED = (".heic", ".heif", ".mov", ".tif", ".tiff", ".webp", ".avif", ".gif", ".dng")
TEXT = {
    "a private key": r"-----BEGIN [A-Z ]*PRIVATE KEY",
    "an access key": r"\b(?:AKIA[0-9A-Z]{16}|gh[pousr]_[A-Za-z0-9]{30,}|github_pat_\w{30,}|sk-[A-Za-z0-9_-]{24,}|AIza[\w-]{35}|xox[abprs]-[\w-]{20,})",
    "a password or key": r"(?i)(?:api_?key|admin_key|secret|token|password)[\"']?\s*[:=]\s*[\"']?(?=[\w+/-]*\d)[\w+/-]{20,}",
    "a phone number": r"(?<![\w.,-])(?:\+?1[ .-]?)?(?:\([2-9]\d\d\) ?|[2-9]\d\d[.-])\d{3}[ .-]\d{4}(?![\w.-])|tel:\+?\d",
    "a personal email": r"(?i)[\w.+-]+@(?:gmail|hotmail|outlook|yahoo|icloud|live|proton(?:mail)?)\.\w+",
}


def git(*args):
    return subprocess.run(["git", *args], cwd=root, capture_output=True, check=True).stdout


def private(name, data):
    """What's private in one file. Says where, but never prints the thing itself."""
    low = name.lower()
    if name.startswith(NEVER) or "/.env" in name:
        return [f"{name}: this file should stay on your computer"]
    if low.endswith(UNCHECKED):
        return [f"{name}: can't check this type for location data. Use JPG, PNG or MP4"]
    if low.endswith((".jpg", ".jpeg", ".png")):
        return [f"{name}: has {what} in it, which can include your location" for what in sorted({w for tag, w in PHOTO_DATA.items() if tag in data})]
    if low.endswith((".mp4", ".m4v")):
        return [f"{name}: has location data in it"] if any(tag in data for tag in VIDEO_DATA) else []
    if low.endswith(".pdf"):  # only finds phone links: the visible text in a PDF is encoded
        parts = [data]
        for m in re.finditer(rb"stream\r?\n", data):
            try:
                parts.append(zlib.decompressobj().decompress(data[m.end():]))
            except zlib.error:
                pass
        return [f"{name}: has a phone number link in it"] if any(b"tel:" in p for p in parts) else []
    if b"\0" in data[:8000]:
        return []
    text = data.decode("utf-8", "replace")
    return [f"{name}, line {text.count(chr(10), 0, m.start()) + 1}: looks like {what}" for what, look in TEXT.items() for m in re.finditer(look, text)]


def built(folder):
    """The page matches its sources, and everything it uses is there."""
    problems = []
    run = subprocess.run([sys.executable, str(folder / "build.py"), "--check"], capture_output=True, text=True, encoding="utf-8")
    if run.returncode:
        problems.append((run.stderr or run.stdout).strip())
    page = (folder / "index.html").read_text(encoding="utf-8")
    used = set(re.findall(r"photos/[\w.-]+\.(?:jpg|png|mp4)", page))
    used |= {u for u in re.findall(r'(?:href|src)="([\w./-]+\.\w+)"', page)}
    used |= set(re.findall(r'content="https://emchen06\.github\.io/([\w./-]+)"', page))
    for f in sorted(used):
        if not (folder / f).is_file():
            problems.append(f"index.html uses {f}, but it isn't in the repo")
        elif f.split("/")[0] not in SITE_FILES:
            problems.append(f"index.html uses {f}, but it isn't in SITE_FILES in tests/check.py")
    return problems


def pushed():
    """Every file in every commit being pushed: deleting it in a later commit would still leave it in the history."""
    problems = []
    for line in sys.stdin.read().splitlines():
        _, sha, _, _ = line.split()
        if set(sha) == {"0"}:  # deleting a branch
            continue
        for entry in git("rev-list", "--objects", sha, "--not", "--remotes").decode("utf-8").splitlines():
            blob, _, name = entry.partition(" ")
            if name and git("cat-file", "-t", blob).strip() == b"blob":
                problems += private(name, git("cat-file", "blob", blob))
        with tempfile.TemporaryDirectory() as tmp:
            tarfile.open(fileobj=io.BytesIO(git("archive", sha))).extractall(tmp, filter="data")
            if "--check" in (Path(tmp) / "build.py").read_text(encoding="utf-8"):
                problems += built(Path(tmp))
    return problems


def main():
    sys.stdout.reconfigure(encoding="utf-8")
    if "--site" in sys.argv:
        out = Path(sys.argv[sys.argv.index("--site") + 1])
        for f in SITE_FILES:
            if (root / f).is_dir():
                shutil.copytree(root / f, out / f)
            else:
                out.mkdir(parents=True, exist_ok=True)
                shutil.copyfile(root / f, out / f)
        print("Going online:", ", ".join(SITE_FILES))
        return
    push = "--push" in sys.argv
    if push:
        problems = pushed()
    else:
        problems = built(root)
        for name in git("ls-files", "-z").decode("utf-8").split("\0"):
            if name and (root / name).is_file():
                problems += private(name, (root / name).read_bytes())
    if problems:
        print("STOPPED. Nothing was pushed.\n" if push else "FAILED\n")
        print("\n".join("  - " + p for p in dict.fromkeys(problems)))
        if push:
            print("\nPrivate info has to come out of the commit itself, not just a new commit on top."
                  "\nTo redo your unpushed commits: git reset --soft origin/main, fix it, then commit again.")
        sys.exit(1)
    print("Checks passed: no private info found, and the page is up to date.")


main()
