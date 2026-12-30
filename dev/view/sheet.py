"""Lays pictures side by side: python3 dev/view/sheet.py OUT.jpg COLUMNS FILES..."""
import sys
from PIL import Image
out, cols, files = sys.argv[1], int(sys.argv[2]), sys.argv[3:]
ims = [Image.open(f).convert("RGB") for f in files]
w, h = ims[0].size
sheet = Image.new("RGB", (w * cols, h * -(-len(ims) // cols)))
for i, im in enumerate(ims):
    sheet.paste(im.resize((w, h)), (w * (i % cols), h * (i // cols)))
sheet.save(out, quality=88)
