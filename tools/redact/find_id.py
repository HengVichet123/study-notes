"""OCR helper: boxes of the student ID in an image, widened to swallow a separator dot right before or after it."""
import subprocess, csv, io, sys, os
from PIL import Image
def _rows(img):
    b = io.BytesIO(); img.save(b, "PNG")
    p = subprocess.run(["tesseract", "stdin", "stdout", "--psm", "11", "tsv"], input=b.getvalue(), capture_output=True)
    out = []
    for r in csv.DictReader(io.StringIO(p.stdout.decode()), delimiter="\t", quoting=csv.QUOTE_NONE):
        t = (r.get("text") or "").strip()
        if t: out.append((t, int(r["left"]), int(r["top"]), int(r["left"]) + int(r["width"]), int(r["top"]) + int(r["height"])))
    return out
def id_boxes(img: Image.Image):
    rows = _rows(img); out = []
    for t, x0, y0, x1, y1 in rows:
        if os.environ["STUDENT_ID"].lstrip("M") not in t: continue
        h = y1 - y0; cy = (y0 + y1) / 2
        for u, a0, b0, a1, b1 in rows:  # separator tokens on the same line, close to the ID
            if len(u) <= 2 and not any(c.isalnum() for c in u) and abs((b0 + b1) / 2 - cy) < h:
                if 0 <= x0 - a1 < 1.5 * h: x0 = a0
                elif 0 <= a0 - x1 < 1.5 * h: x1 = a1
        out.append([x0, y0, x1, y1])
    return out
if __name__ == "__main__":
    for f in sys.argv[1:]: print(f, id_boxes(Image.open(f)))
