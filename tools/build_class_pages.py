"""Build the class pages listed in tools/class_pages.json into public/apps/<slug>/.

For each page: copy the listed source files into files/ (images become JPEGs),
render PDF page thumbnails, grab video posters, and write index.html.
Needs pdftoppm, pdfinfo, ffmpeg and Pillow. Run from the repo root:
    python tools/build_class_pages.py            # all pages
    python tools/build_class_pages.py cc1 ...    # some pages
"""
import html, json, os, shutil, subprocess, sys
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SPEC = json.load(open(os.path.join(ROOT, "tools", "class_pages.json"), encoding="utf-8"))
MAX_DECK_THUMBS = 60
e = lambda s: html.escape(str(s), quote=True)


def run(*cmd):
    subprocess.run(cmd, check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)


def fresh(dst, src):
    return os.path.exists(dst) and (src is None or os.path.getmtime(dst) >= os.path.getmtime(src))


def copy_in(base, item):
    """Copy item['from'] to base/item['src']; images are resized to JPEG."""
    src, dst = item.get("from"), os.path.join(base, item["src"])
    if not src or fresh(dst, src):
        return
    os.makedirs(os.path.dirname(dst), exist_ok=True)
    if dst.endswith(".jpg") and not src.endswith(".jpg"):
        im = Image.open(src).convert("RGB")
        if im.width > 1800:
            im = im.resize((1800, round(im.height * 1800 / im.width)), Image.LANCZOS)
        im.save(dst, quality=86, optimize=True)
    else:
        shutil.copy2(src, dst)


def pdf_pages(path):
    out = subprocess.run(["pdfinfo", path], capture_output=True, text=True).stdout
    return int(next(l.split()[-1] for l in out.splitlines() if l.startswith("Pages:")))


def thumbs(base, pdf, upto, width):
    """Render pages 1..upto of pdf to files/thumbs/<name>-<n>.jpg; return their paths (relative)."""
    name = os.path.splitext(os.path.basename(pdf))[0]
    tdir = os.path.join(base, "files", "thumbs"); os.makedirs(tdir, exist_ok=True)
    rel = [f"files/thumbs/{name}-{i}.jpg" for i in range(1, upto + 1)]
    if all(fresh(os.path.join(base, r), os.path.join(base, pdf)) for r in rel):
        return rel
    tmp = os.path.join(tdir, "_tmp"); os.makedirs(tmp, exist_ok=True)
    run("pdftoppm", "-f", "1", "-l", str(upto), "-scale-to-x", str(width), "-scale-to-y", "-1",
        "-jpeg", "-jpegopt", "quality=82", os.path.join(base, pdf), os.path.join(tmp, "p"))
    files = sorted(os.listdir(tmp), key=lambda f: int(f.split("-")[-1].split(".")[0]))
    for i, f in enumerate(files, 1):
        os.replace(os.path.join(tmp, f), os.path.join(tdir, f"{name}-{i}.jpg"))
    os.rmdir(tmp)
    return rel


def poster(base, video, at):
    rel = os.path.splitext(video)[0] + "_poster.jpg"
    dst, src = os.path.join(base, rel), os.path.join(base, video)
    if not fresh(dst, src):
        run("ffmpeg", "-y", "-v", "error", "-threads", "1", "-ss", str(at), "-i", src,
            "-frames:v", "1", "-vf", "scale='min(1280,iw)':-2", "-q:v", "4", dst)
    return rel


def duration(base, video):
    out = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0",
                          os.path.join(base, video)], capture_output=True, text=True).stdout
    s = round(float(out.strip() or 0))
    return f"{s // 60}:{s % 60:02d}"


def mb(base, rel):
    return f"{os.path.getsize(os.path.join(base, rel)) / 1e6:.1f} MB"


def section(base, s):
    t = s["type"]
    head = f'<div class="sec-head"><h2>{e(s["title"])}</h2>'
    cap = f'<p class="cap">{e(s["caption"])}</p>' if s.get("caption") else ""
    if t == "video":
        p = poster(base, s["src"], s.get("poster_at", 5))
        return (f'<section class="sec">{head}<span class="aside">{duration(base, s["src"])}</span></div>{cap}'
                f'<video class="hero-video" controls preload="none" playsinline poster="{e(p)}" src="{e(s["src"])}"></video></section>')
    if t == "deck":
        n = pdf_pages(os.path.join(base, s["pdf"]))
        th = thumbs(base, s["pdf"], min(n, MAX_DECK_THUMBS), 560)
        cards = "".join(f'<a class="slide" href="{e(s["pdf"])}#page={i}" aria-label="Slide {i}"><img loading="lazy" src="{e(r)}" alt=""><span>{i}</span></a>'
                        for i, r in enumerate(th, 1))
        return (f'<section class="sec">{head}<a class="aside" href="{e(s["pdf"])}">PDF · {n} slides · {mb(base, s["pdf"])}</a></div>{cap}'
                f'<div class="strip">{cards}</div></section>')
    if t == "docs":
        cards = ""
        for it in s["items"]:
            n = pdf_pages(os.path.join(base, it["pdf"]))
            r = thumbs(base, it["pdf"], 1, 520)[0]
            cards += (f'<a class="doc" href="{e(it["pdf"])}"><div class="paper"><img loading="lazy" src="{e(r)}" alt=""></div>'
                      f'<strong>{e(it["title"])}</strong><span>{e(it.get("caption", ""))}</span><small>PDF · {n} {"page" if n == 1 else "pages"}</small></a>')
        return f'<section class="sec">{head}</div>{cap}<div class="docs">{cards}</div></section>'
    if t == "gallery":
        for it in s["items"]:
            copy_in(base, it)
        figs = "".join(f'<figure class="{"wide" if it.get("wide") else ""}"><a href="{e(it["src"])}"><img loading="lazy" src="{e(it["src"])}" alt="{e(it["caption"])}"></a>'
                       f'<figcaption>{e(it["caption"])}</figcaption></figure>' for it in s["items"])
        return f'<section class="sec">{head}</div>{cap}<div class="gallery">{figs}</div></section>'
    if t == "clips":
        out = ""
        for it in s["items"]:
            copy_in(base, it)
            p = poster(base, it["src"], it.get("poster_at", 2))
            out += (f'<figure class="clip"><video controls preload="none" playsinline poster="{e(p)}" src="{e(it["src"])}"></video>'
                    f'<figcaption>{e(it["caption"])} <span>{duration(base, it["src"])}</span></figcaption></figure>')
        return f'<section class="sec">{head}</div>{cap}<div class="clips">{out}</div></section>'
    if t == "links":
        out = "".join(f'<a class="link" href="{e(it["href"])}"><img loading="lazy" src="{e(it["image"])}" alt=""><strong>{e(it["title"])}</strong>'
                      f'<span>{e(it.get("caption", ""))}</span></a>' for it in s["items"])
        return f'<section class="sec">{head}</div>{cap}<div class="links">{out}</div></section>'
    raise ValueError(t)


CSS = """
:root{color-scheme:light;--bg:#f5f5f7;--card:#fff;--ink:#1d1d1f;--mut:#6e6e73;--sep:rgba(0,0,0,.08);--blue:#0066cc}
*{box-sizing:border-box;min-width:0}
body{margin:0;background:var(--bg);color:var(--ink);font:17px/1.47 -apple-system,BlinkMacSystemFont,"SF Pro Text","Helvetica Neue","Hiragino Sans",system-ui,sans-serif;-webkit-font-smoothing:antialiased}
a{color:var(--blue);text-decoration:none}
.top{max-width:1180px;margin:0 auto;padding:16px max(20px,4vw) 0;font-size:15px}
.hero{max-width:1180px;margin:0 auto;padding:40px max(20px,4vw) 8px}
.course{font-size:15px;font-weight:600;color:var(--accent);letter-spacing:.01em}
h1{font-size:clamp(34px,5.4vw,56px);line-height:1.06;letter-spacing:-.025em;margin:8px 0 12px;font-weight:700;max-width:22ch;text-wrap:balance}
.sub{font-size:clamp(19px,2.2vw,24px);line-height:1.35;color:var(--mut);margin:0;max-width:44ch}
.meta{display:flex;flex-wrap:wrap;gap:8px;margin:20px 0 0;padding:0;list-style:none}
.meta li{font-size:14px;background:var(--card);border-radius:999px;padding:5px 12px;color:var(--mut)}
main{max-width:1180px;margin:0 auto;padding:8px max(20px,4vw) 72px}
.sec{margin-top:44px}
.sec-head{display:flex;align-items:baseline;justify-content:space-between;gap:12px;flex-wrap:wrap}
h2{font-size:clamp(22px,2.6vw,28px);letter-spacing:-.015em;margin:0;font-weight:700}
.aside{font-size:15px;color:var(--mut)}a.aside{color:var(--blue)}
.cap{color:var(--mut);margin:4px 0 0;font-size:15px}
.hero-video{display:block;width:100%;margin-top:14px;border-radius:18px;background:#000;aspect-ratio:16/9}
.strip{display:grid;grid-auto-flow:column;grid-auto-columns:minmax(220px,24%);gap:14px;overflow-x:auto;scroll-snap-type:x mandatory;padding:14px 2px 10px;margin:0 -2px}
.slide{position:relative;scroll-snap-align:start;border-radius:12px;overflow:hidden;background:var(--card);box-shadow:0 1px 2px rgba(0,0,0,.06);transition:transform .2s}
.slide img{display:block;width:100%;height:auto}
.slide span{position:absolute;right:8px;bottom:6px;font-size:12px;color:var(--mut);background:rgba(255,255,255,.9);border-radius:6px;padding:0 6px}
.slide:hover{transform:translateY(-2px)}
.docs{display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:18px;margin-top:14px}
.doc{display:flex;flex-direction:column;gap:4px;background:var(--card);border-radius:18px;padding:16px;color:var(--ink);transition:transform .2s}
.doc:hover{transform:translateY(-2px)}
.paper{background:#e8e8ed;border-radius:10px;padding:14px 18px 0;overflow:hidden;height:220px;margin-bottom:8px}
.paper img{display:block;width:100%;box-shadow:0 2px 10px rgba(0,0,0,.12)}
.doc strong{font-size:17px;line-height:1.3}.doc span{font-size:15px;color:var(--mut)}.doc small{font-size:13px;color:var(--mut);margin-top:auto;padding-top:6px}
.gallery{display:grid;grid-template-columns:repeat(auto-fill,minmax(300px,1fr));gap:18px;margin-top:14px}
figure{margin:0;background:var(--card);border-radius:18px;overflow:hidden}
figure.wide{grid-column:1/-1}
figure img{display:block;width:100%;height:auto;max-height:520px;object-fit:contain;background:#fff}
figcaption{padding:10px 14px 14px;font-size:15px;color:var(--mut)}
.clips{display:grid;grid-template-columns:repeat(auto-fill,minmax(300px,1fr));gap:18px;margin-top:14px}
.clip video{display:block;width:100%;aspect-ratio:16/9;background:#000}
.clip figcaption span{float:right}
.links{display:grid;grid-template-columns:repeat(auto-fill,minmax(300px,1fr));gap:18px;margin-top:14px}
.link{display:flex;flex-direction:column;gap:4px;background:var(--card);border-radius:18px;overflow:hidden;color:var(--ink);padding-bottom:16px;transition:transform .2s}
.link:hover{transform:translateY(-2px)}
.link img{display:block;width:100%;aspect-ratio:16/10;object-fit:cover;object-position:top;border-bottom:1px solid var(--sep);margin-bottom:10px}
.link strong,.link span{padding:0 16px}.link span{font-size:15px;color:var(--mut)}
a:focus-visible,video:focus-visible{outline:3px solid rgba(0,102,204,.5);outline-offset:3px}
@media (prefers-reduced-motion:reduce){*{transition:none!important}}
"""


def page(p):
    base = os.path.join(ROOT, "public", "apps", p["slug"])
    os.makedirs(os.path.join(base, "files"), exist_ok=True)
    body = "".join(section(base, s) for s in p["sections"])
    meta = "".join(f"<li>{e(m)}</li>" for m in p.get("meta", []))
    doc = f"""<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{e(p["title"])} · {e(p["course"])}</title>
<!-- generated by tools/build_class_pages.py from tools/class_pages.json: edit those, not this file -->
<style>{CSS}</style>
</head>
<body style="--accent:{e(p.get("accent", "#0066cc"))}">
<nav class="top"><a href="../../#/projects">← Projects</a></nav>
<header class="hero">
<div class="course">{e(p["course"])}</div>
<h1>{e(p["title"])}</h1>
<p class="sub">{e(p["subtitle"])}</p>
<ul class="meta">{meta}</ul>
</header>
<main>{body}</main>
</body>
</html>
"""
    open(os.path.join(base, "index.html"), "w", encoding="utf-8").write(doc)
    print("built", p["slug"])


if __name__ == "__main__":
    want = set(sys.argv[1:])
    for p in SPEC["pages"]:
        if not want or p["slug"] in want:
            page(p)
