"""Side-by-side before|after plates for DS-03 P0x evidence.

usage: montage.py BEFORE_DIR AFTER_DIR OUT.png LABEL file1.png [file2.png ...]
Each file is taken from both directories; rows = files, left = przed, right = po.
"""
import sys
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

before, after, out, label, *names = sys.argv[1:]
rows = []
for n in names:
    a, b = Image.open(Path(before) / n).convert("RGB"), Image.open(Path(after) / n).convert("RGB")
    rows.append((n, a, b))
pad, head = 16, 28
colw = max(max(r[1].width, r[2].width) for r in rows)
H = head + sum(max(r[1].height, r[2].height) + head + pad for r in rows) + pad
plate = Image.new("RGB", (colw * 2 + pad * 3, H), (245, 245, 245))
d = ImageDraw.Draw(plate)
try:
    font = ImageFont.truetype("arial.ttf", 13)  # Polish diacritics; PIL default bitmap font lacks them
except OSError:
    font = ImageFont.load_default()
d.text((pad, 6), f"{label}   |   lewa kolumna: PRZED   prawa: PO", fill=(0, 0, 0), font=font)
y = head
for n, a, b in rows:
    d.text((pad, y), n, fill=(60, 60, 60), font=font); y += 16
    plate.paste(a, (pad, y)); plate.paste(b, (colw + pad * 2, y))
    y += max(a.height, b.height) + pad
plate.crop((0, 0, plate.width, y)).save(out, optimize=True)
print(out, plate.size)
