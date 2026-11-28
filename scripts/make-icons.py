"""Disegna le icone dell'app: tre libri in piedi su uno scaffale.
Uso: python3 scripts/make-icons.py   (richiede Pillow)"""
from pathlib import Path
from PIL import Image, ImageDraw

INK = (20, 33, 58)
PAPER = (230, 237, 240)
BOOKS = [((201, 216, 192), 0.50), ((180, 35, 44), 0.62), ((185, 203, 218), 0.44)]
OUT = Path(__file__).resolve().parent.parent / "public"


def draw(size: int, scale: int = 4) -> Image.Image:
    s = size * scale
    image = Image.new("RGB", (s, s), INK)
    d = ImageDraw.Draw(image)
    # Tutto sta nell'80% centrale, così l'icona regge anche il ritaglio rotondo di Android.
    shelf_y = int(s * 0.72)
    left, right = int(s * 0.2), int(s * 0.8)
    width = (right - left) // len(BOOKS)
    gap = int(s * 0.025)
    for index, (color, height) in enumerate(BOOKS):
        x0 = left + index * width + gap // 2
        x1 = left + (index + 1) * width - gap // 2
        d.rounded_rectangle([x0, shelf_y - int(s * height), x1, shelf_y], radius=int(s * 0.012), fill=color)
    d.rectangle([int(s * 0.14), shelf_y, int(s * 0.86), shelf_y + int(s * 0.035)], fill=PAPER)
    return image.resize((size, size), Image.LANCZOS)


for name, size in [("icon-192.png", 192), ("icon-512.png", 512), ("apple-touch-icon.png", 180)]:
    draw(size).save(OUT / name, optimize=True)
    print(name)
