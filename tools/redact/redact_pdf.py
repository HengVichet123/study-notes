"""Copy a PDF with the student ID removed: vector text by search, image pages by OCR. Clears metadata."""
import sys, os, io, pymupdf
from PIL import Image
sys.path.insert(0, os.path.dirname(__file__))
from find_id import id_boxes
ID = os.environ["STUDENT_ID"]
PATS = [f"(Student ID: {ID})", f"Student ID: {ID}", f" ({ID})", f"({ID})", f"· {ID}", ID]
def bg_at(pix_img, x, y):
    x = max(0, min(pix_img.width - 1, x)); y = max(0, min(pix_img.height - 1, y))
    r, g, b = pix_img.getpixel((x, y))[:3]; return (r / 255, g / 255, b / 255)
def run(src, dst):
    doc = pymupdf.open(src); n = 0
    for page in doc:
        rects = []
        for p in PATS:
            for r in page.search_for(p):
                if not any(r.intersects(q) for q in rects): rects.append(r)
        if rects:
            for r in rects: page.add_redact_annot(r, fill=(1, 1, 1)); n += 1
            page.apply_redactions(images=pymupdf.PDF_REDACT_IMAGE_NONE)
            continue
        if not page.get_images(): continue
        pix = page.get_pixmap(dpi=144); im = Image.open(io.BytesIO(pix.tobytes("png"))).convert("RGB")
        boxes = id_boxes(im)
        if not boxes: continue
        fills = []
        for x0, y0, x1, y1 in boxes:
            pad = 4
            col = bg_at(im, (x0 + x1) // 2, y0 - 10)
            r = pymupdf.Rect((x0 - pad) / 2, (y0 - pad) / 2, (x1 + pad) / 2, (y1 + pad) / 2)
            page.add_redact_annot(r); fills.append((r, col)); n += 1
        page.apply_redactions(images=pymupdf.PDF_REDACT_IMAGE_PIXELS)
        for r, col in fills: page.draw_rect(r, color=None, fill=col, overlay=True)
    doc.set_metadata({}); doc.del_xml_metadata()
    os.makedirs(os.path.dirname(dst), exist_ok=True)
    doc.save(dst, garbage=4, deflate=True); doc.close()
    left = pymupdf.open(dst); txt = "".join(p.get_text() for p in left)
    print(f"{n} removed, ID left in text: {ID in txt}  {os.path.basename(dst)}")
if __name__ == "__main__":
    args = sys.argv[1:]
    for s, d in zip(args[::2], args[1::2]): run(s, d)
