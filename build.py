"""Build the site. Run: py build.py

1. Reads your stories from writing/experience.md and writing/projects.md, and your own photos from writing/photos.md
2. Makes web-sized copies of the photos they use, in photos/ (location data removed)
3. Puts both into emilee-chen.html, then wraps that into index.html

py build.py --check changes nothing. It fails if the page is behind your latest edits, using the photos already in photos/.
"""
import json, os, re, shutil, subprocess, sys
from html import escape
from pathlib import Path

here = Path(__file__).parent
page_file = here / "emilee-chen.html"
CHECK = "--check" in sys.argv
notes = []  # things to tell the person at the end


def inline(t):
    t = escape(t, quote=True).replace("\n", "<br>")
    t = re.sub(r"\[([^\]]+)\]\(((?:https?://|mailto:)[^)\s]+)\)", r'<a href="\2" target="_blank" rel="noopener">\1</a>', t)
    t = re.sub(r"\*\*(.+?)\*\*", r"<strong>\1</strong>", t)
    return re.sub(r"(?<![\w*])\*([^*\s](?:[^*]*[^*\s])?)\*(?![\w*])", r"<i>\1</i>", t)


def to_html(lines):
    """Paragraphs, '- ' points and '## ' headings. A heading with nothing under it is left out."""
    out, kind, heading = [], None, None
    for raw in lines:
        line = raw.strip()
        point = re.match(r"[-*+]\s+(.*)", line)
        if line.startswith("##"):
            heading, kind = line.lstrip("#").strip(), None
            continue
        if not line:
            kind = None
            continue
        if heading:
            out.append(["h3", [heading]])
            heading = None
        if point:
            if out and out[-1][0] == "ul":
                out[-1][1].append(point[1])
            else:
                out.append(["ul", [point[1]]])
            kind = "ul"
        elif kind:  # carries on from the line above
            out[-1][1][-1] += ("\n" if kind == "p" else " ") + line
        else:
            out.append(["p", [line]])
            kind = "p"
    return "".join(
        "<ul>" + "".join(f"<li>{inline(i)}</li>" for i in items) + "</ul>" if tag == "ul" else f"<{tag}>{inline(items[0])}</{tag}>"
        for tag, items in out)


def read_stories(page):
    ids = {n.lower(): i for i, n in re.findall(r"\{id:'([^']+)',d:'[^']+',n:'([^']+)'", page)}
    stories = {}
    for name in ("experience.md", "projects.md"):
        f = here / "writing" / name
        if not f.exists():
            notes.append(f"writing/{name} is missing, so its stories were skipped.")
            continue
        text = re.sub(r"<!--(?:(?!<!--).)*?-->", "", f.read_text(encoding="utf-8-sig"), flags=re.S)
        for left in re.findall(r"<!--[^\n]*", text):  # a note that was never closed would hide everything after it
            notes.append(f'{name}: this note needs "-->" at its end: {left[:60]}...')
        text = re.sub(r"<!--[^\n]*", "", text)
        for part in re.split(r"^# +", text, flags=re.M)[1:]:
            title, _, body = part.partition("\n")
            title = title.strip()
            if title.lower() not in ids:
                notes.append(f'{name}: "# {title}" doesn\'t match a job or project, so it was skipped.')
                continue
            pics, emojis = [], []
            as_pic = lambda cap, path: {"cap": cap.strip(), "file": re.split(r"[\\/]", path.strip())[-1].replace("%20", " ")}
            lines = []
            for line in body.splitlines():
                own_line = r"!\[([^\]]*)\]\((.*?)\)(?=\s*(?:$|!\[))"  # file names may contain brackets
                if line.strip().startswith("![") and not re.sub(own_line, "", line).strip():
                    pics += [as_pic(*m) for m in re.findall(own_line, line)]
                    continue
                # a picture in the middle of a sentence becomes a small emoji
                def emoji(m):
                    emojis.append(as_pic(m[1], m[2]))
                    return f"\x01{len(emojis) - 1}\x01"
                lines.append(re.sub(r"!\[([^\]]*)\]\(([^)]*)\)", emoji, line))
            body = "\n".join(lines)
            # projects: text between the name and the first ## heading is the description under the title
            one = ""
            if name == "projects.md" and re.search(r"^##", body, flags=re.M):
                one, body = re.split(r"^(?=##)", body, maxsplit=1, flags=re.M)
                one = inline(" ".join(one.split()))
            if "\u2014" in one + body + "".join(p["cap"] for p in pics):
                notes.append(f"{name}: {title} has a long dash (\u2014). You keep those off the site.")
            html = to_html(body.splitlines())
            if html or pics or one:
                stories[ids[title.lower()]] = {"one": one, "html": html, "ph": pics, "emoji": emojis}
    return stories


SPOTS = {"photo strip": "@strip", "projects": "@bench", "music": "@music", "field": "@field"}


def read_photos():
    """writing/photos.md: the photo strip and the polaroids around the page."""
    f, spots = here / "writing" / "photos.md", {}
    if not f.exists():
        return spots
    text = re.sub(r"<!--.*?-->", "", f.read_text(encoding="utf-8-sig"), flags=re.S)
    for part in re.split(r"^# +", text, flags=re.M)[1:]:
        title, _, body = part.partition("\n")
        spot = SPOTS.get(title.strip().lower())
        if not spot:
            notes.append(f'photos.md: "# {title.strip()}" isn\'t one of the photo spots, so it was skipped.')
            continue
        pics = [{"cap": c.strip(), "file": re.split(r"[\\/]", p.strip())[-1].replace("%20", " "), "max": 700}
                for c, p in re.findall(r"(?m)^\s*!\[([^\]]*)\]\((.*)\)\s*$", body) if p.strip()]
        caption = re.search(r"(?mi)^caption:[ \t]*(.*)$", body)
        spots[spot] = {"one": caption[1].strip() if caption else "", "html": "", "ph": pics, "emoji": []}
        if "\u2014" in spots[spot]["one"] + "".join(p["cap"] for p in pics):
            notes.append(f"photos.md: {title.strip()} has a long dash (\u2014). You keep those off the site.")
    return spots


# Windows' own image tools, so nothing needs installing. Redrawing drops location and other hidden data.
SHRINK = r"""
$ErrorActionPreference='Stop'; Add-Type -AssemblyName System.Drawing
$jpg=[Drawing.Imaging.ImageCodecInfo]::GetImageEncoders() | Where-Object { $_.MimeType -eq 'image/jpeg' }
$q=New-Object Drawing.Imaging.EncoderParameters 1; $q.Param[0]=New-Object Drawing.Imaging.EncoderParameter ([Drawing.Imaging.Encoder]::Quality),([long]84)
foreach($job in $env:PHOTO_JOBS -split '\|'){ $src,$dst,$most=$job -split '\*'
 try { $i=[Drawing.Image]::FromFile($src)
  if($i.PropertyIdList -contains 274){ $o=[int]$i.GetPropertyItem(274).Value[0]; $turn=@{3='Rotate180FlipNone';6='Rotate90FlipNone';8='Rotate270FlipNone'}[$o]; if($turn){$i.RotateFlip($turn)} }
  $k=[Math]::Min(1.0,[int]$most/[Math]::Max($i.Width,$i.Height)); $w=[int]($i.Width*$k); $h=[int]($i.Height*$k)
  $b=New-Object Drawing.Bitmap $w,$h; $g=[Drawing.Graphics]::FromImage($b); $g.Clear([Drawing.Color]::White); $g.InterpolationMode='HighQualityBicubic'; $g.PixelOffsetMode='HighQuality'
  $g.DrawImage($i,(New-Object Drawing.Rectangle 0,0,$w,$h)); $b.Save($dst,$jpg,$q); $g.Dispose(); $b.Dispose(); $i.Dispose(); "$w $h" } catch { 'bad' } }
"""


def video_size(src):
    """Width and height from an MP4, or None if it can't be used as it is."""
    data = src.read_bytes()
    if b"\xa9xyz" in data or b"location.ISO6709" in data:
        notes.append(f"{src.name} has location data in it, so it was left out. Ask Claude to clean it.")
        return None
    at = data.find(b"avc1", data.find(b"stsd"))
    if at < 0:
        notes.append(f"{src.name} isn't an MP4 that every browser can play. Ask Claude to convert it.")
        return None
    return int.from_bytes(data[at + 28:at + 30], "big"), int.from_bytes(data[at + 30:at + 32], "big")


def jpeg_size(f):
    """Width and height of a JPG as "w h", like the resizing step prints."""
    data, at = f.read_bytes(), 2
    while at + 9 < len(data):
        kind = data[at + 1]
        if 0xC0 <= kind <= 0xCF and kind not in (0xC4, 0xC8, 0xCC):
            return f"{int.from_bytes(data[at + 7:at + 9], 'big')} {int.from_bytes(data[at + 5:at + 7], 'big')}"
        at += 2 + int.from_bytes(data[at + 2:at + 4], "big")
    return "bad"


def web_name(file):
    return re.sub(r"[^a-z0-9]+", "-", Path(file).stem.lower()).strip("-")


def add_photos(stories):
    originals = {p.name.lower(): p for p in (here / "writing" / "photos").glob("*") if p.is_file()}
    if CHECK:  # the originals are private, so go by the web copies
        web = {p.name for p in (here / "photos").glob("*")}
        files = {p["file"] for s in stories.values() for p in s["ph"] + s["emoji"]}
        originals = {f.lower(): Path(f) for f in files if web_name(f) + (".mp4" if f.lower().endswith(".mp4") else ".jpg") in web}
    names, taken, most = {}, set(), {}  # original -> web name, and its longest side
    for story in stories.values():
        for group, pic in [(g, p) for g in ("ph", "emoji") for p in list(story[g])]:
            src = originals.get(pic["file"].lower())
            stray = here / "photos" / pic["file"]
            if not CHECK and not src and pic["file"] and stray.is_file():  # put straight into photos/: keep the original with the others
                src = originals[pic["file"].lower()] = here / "writing" / "photos" / pic["file"]
                shutil.move(stray, src)  # it may hold your location, so it can't stay in the public folder
                notes.append(f"Moved {pic['file']} into writing/photos, where originals go.")
            if src and src.suffix.lower() == ".mp4" and group == "ph":
                web = web_name(src.name) + ".mp4"
                size = video_size(here / "photos" / web if CHECK else src)
                if size:
                    if not CHECK:
                        (here / "photos").mkdir(exist_ok=True)
                        shutil.copyfile(src, here / "photos" / web)
                    del pic["file"]
                    pic.update(src=f"photos/{web}", w=size[0], h=size[1])
                else:
                    story["ph"].remove(pic)
                continue
            if not src:
                notes.append(f"Photo not found in writing/photos: {pic['file'] or '(no file name) ' + pic['cap']}")
                story[group].remove(pic) if group == "ph" else pic.update(src="")
                continue
            if src not in names:
                slug = base = web_name(src.name) or "photo"
                n = 2
                while slug in taken:
                    slug, n = f"{base}-{n}", n + 1
                names[src] = slug
                taken.add(slug)
            pic["src"] = f"photos/{names[src]}.jpg"
            most[src] = max(most.get(src, 0), pic.pop("max", 1600))
    if names:
        (here / "photos").mkdir(exist_ok=True)
        # | and * can't appear in Windows file names, so they are safe separators
        jobs = "|".join(f"{s}*{here / 'photos' / (n + '.jpg')}*{most[s]}" for s, n in names.items())
        if CHECK:
            sizes = [jpeg_size(here / "photos" / (n + ".jpg")) for n in names.values()]
        else:
            run = subprocess.run(["powershell", "-NoProfile", "-Command", SHRINK], env={**os.environ, "PHOTO_JOBS": jobs}, capture_output=True, text=True)
            sizes = run.stdout.split("\n")[:len(names)]
            if run.returncode or len(run.stdout.split("\n")) <= len(names):
                sys.exit("Couldn't prepare the photos, so the page was not changed.\n" + run.stderr)
        size = {f"photos/{n}.jpg": z.strip() for n, z in zip(names.values(), sizes)}
        for story in stories.values():
            for pic in story["emoji"]:
                if size.get(pic["src"]) == "bad":
                    notes.append(f"Couldn't open {pic['file']}. Save it as a JPG or PNG.")
                    pic["src"] = ""
            for pic in list(story["ph"]):
                if pic["src"].endswith(".mp4"):
                    continue
                if size[pic["src"]] == "bad":
                    notes.append(f"Couldn't open {pic['file']}. Save it as a JPG or PNG (iPhone HEIC photos need converting).")
                    story["ph"].remove(pic)
                    continue
                pic["w"], pic["h"] = map(int, size[pic["src"]].split())
                del pic["file"]
    kept = {p["src"] for s in stories.values() for p in s["ph"] + s["emoji"]}
    for story in stories.values():
        emojis = story.pop("emoji")
        show = lambda m: f'<img class="emo" src="{emojis[int(m[1])]["src"]}" alt="{escape(emojis[int(m[1])]["cap"])}">' if emojis[int(m[1])]["src"] else ""
        for key in ("one", "html"):
            story[key] = re.sub("\x01(\\d+)\x01", show, story[key])
    for f in (here / "photos").glob("*"):
        if f"photos/{f.name}" not in kept:
            notes.append(f"photos/{f.name} isn't used on the page. If you don't want it public, move or delete it (originals can hold your location).")


sys.stdout.reconfigure(encoding="utf-8")
page = before = page_file.read_text(encoding="utf-8")
stories = {**read_stories(page), **read_photos()}
add_photos(stories)
data = json.dumps(stories, ensure_ascii=False, indent=1).replace("</", "<\\/")
page, n = re.subn(r"(/\* STORIES START.*?\*/\n).*?(\n/\* STORIES END \*/)", lambda m: f"{m[1]}const STORIES={data};{m[2]}", page, flags=re.S)
assert n == 1, "The STORIES block is missing from emilee-chen.html"
if not CHECK:
    page_file.write_text(page, encoding="utf-8")

head, sep, body = page.partition("</style>")
assert sep, "no </style> found in emilee-chen.html"
SITE = "https://emchen06.github.io/"
NAME = "Emilee Chen, Embedded and Firmware Developer"
ABOUT = "Computer Engineering at the University of Waterloo. Come see my internships, my projects, and a small robot named Ohmie."
# the tab icon, the search result text, and the card people see when the link is shared
SHARE = f"""<meta name="description" content="{ABOUT}">
<link rel="canonical" href="{SITE}">
<link rel="icon" href="favicon.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="touch-icon.png">
<meta name="theme-color" content="#dcd1ff">
<meta property="og:type" content="website">
<meta property="og:url" content="{SITE}">
<meta property="og:title" content="{NAME}">
<meta property="og:description" content="{ABOUT}">
<meta property="og:image" content="{SITE}preview.png">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="Hey, I'm Emilee. A small white robot waves from inside a purple photobooth.">
<meta name="twitter:card" content="summary_large_image">"""

built = f"""<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<style>body{{margin:0}}[hidden]{{display:none!important}}</style>
{SHARE}
{head}{sep}
</head>
<body>
{body.strip()}
</body>
</html>
"""
if CHECK:
    if page != before or built != (here / "index.html").read_text(encoding="utf-8"):
        sys.exit("The page is behind your latest edits. Run  py build.py  and commit the result.")
    print("The page is up to date.")
    sys.exit()
(here / "index.html").write_text(built, encoding="utf-8")

print("Wrote index.html. Stories in: " + (", ".join(k for k, v in stories.items() if v["html"]) or "none yet"))
for note in notes:
    print("  ! " + note)
