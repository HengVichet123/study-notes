"""Re-encode a talk video with the student ID painted out.
Uses hits_<name>.json from scan_video.py; refines each start/end to 0.25 s by OCR, samples the
background colour above the box, then draws a filled box only while the ID is on screen."""
import json, subprocess, sys, os, io
from PIL import Image
sys.path.insert(0, os.path.dirname(__file__))
from find_id import id_boxes
src, name, step, dst, height, crf = sys.argv[1], sys.argv[2], float(sys.argv[3]), sys.argv[4], int(sys.argv[5]), sys.argv[6]
hits = json.load(open(f"hits_{name}.json"))
def frame(t):
    b = subprocess.run(["ffmpeg", "-v", "error", "-threads", "1", "-ss", f"{t:.3f}", "-i", src, "-frames:v", "1", "-f", "image2pipe", "-vcodec", "png", "-"], capture_output=True).stdout
    return Image.open(io.BytesIO(b)).convert("RGB") if b else None
def has_id(t):
    im = frame(t)
    if im is None: return True  # past the end: keep the box on
    s = 1
    if im.width < 1600: s = 2; im = im.resize((im.width * 2, im.height * 2))
    return bool(id_boxes(im))
# group consecutive hits into runs
runs = []
for h in hits:
    if runs and h["t"] - runs[-1]["t1"] <= step + 1e-6: runs[-1]["t1"] = h["t"]; runs[-1]["boxes"] += h["boxes"]
    else: runs.append({"t0": h["t"], "t1": h["t"], "boxes": list(h["boxes"])})
def edge(inside, outside):  # last time with the ID between inside and outside, 0.25 s steps
    d = 0.25 if outside > inside else -0.25; t = inside
    while abs(outside - t) > 0.26 and has_id(t + d): t += d
    return t
filters = []
for r in runs:
    a = max(0.0, r["t0"] - step); b = r["t1"] + step
    t0 = edge(r["t0"], a) - 0.25; t1 = edge(r["t1"], b) + 0.25
    im = frame((r["t0"] + r["t1"]) / 2); s = 1 if im.width >= 1600 else 2
    big = im if s == 1 else im.resize((im.width * 2, im.height * 2))
    bx = [[v // s for v in q] for q in id_boxes(big)] or r["boxes"]  # fresh OCR also catches the separator dot
    x0 = min(q[0] for q in bx); y0 = min(q[1] for q in bx); x1 = max(q[2] for q in bx); y1 = max(q[3] for q in bx)
    col = im.getpixel(((x0 + x1) // 2, max(0, y0 - 10)))
    pad = 6; x0 -= pad; y0 -= pad; x1 += pad; y1 += pad
    filters.append(f"drawbox=x={x0}:y={y0}:w={x1-x0}:h={y1-y0}:color=0x{col[0]:02x}{col[1]:02x}{col[2]:02x}:t=fill:enable='between(t,{max(0,t0):.2f},{t1:.2f})'")
    print(name, f"box {x0},{y0},{x1},{y1} from {max(0,t0):.2f}s to {t1:.2f}s colour {col}", flush=True)
vf = ",".join(filters + [f"scale=-2:'min({height},ih)'"])
subprocess.run(["ffmpeg", "-y", "-v", "error", "-threads", "1", "-i", src, "-vf", vf, "-c:v", "libx264", "-preset", "medium", "-crf", crf,
                "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "96k", "-movflags", "+faststart", dst], check=True)
print("wrote", dst, os.path.getsize(dst) // 1000000, "MB", flush=True)
