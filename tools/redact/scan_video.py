"""Sample a video every STEP s, OCR each frame, write the times and boxes where the student ID shows."""
import subprocess, sys, json, os, glob
from PIL import Image
sys.path.insert(0, os.path.dirname(__file__))
from find_id import id_boxes
src, name, step = sys.argv[1], sys.argv[2], float(sys.argv[3])
d = f"frames_{name}"; os.makedirs(d, exist_ok=True)
subprocess.run(["ffmpeg", "-v", "error", "-threads", "1", "-i", src, "-vf", f"fps=1/{step}", f"{d}/f_%05d.png"], check=True)
hits = []
for f in sorted(glob.glob(f"{d}/f_*.png")):
    i = int(f[-9:-4]); t = (i - 1) * step + step / 2
    im = Image.open(f).convert("RGB"); s = 1
    if im.width < 1600: s = 2; im = im.resize((im.width * 2, im.height * 2))
    b = [[v // s for v in box] for box in id_boxes(im)]
    if b: hits.append({"t": t, "boxes": b}); print(name, t, b, flush=True)
json.dump(hits, open(f"hits_{name}.json", "w"))
print("done", name, len(hits))
