"""Disegna le icone dell'app: una pagina di quaderno con il margine rosso e tre righe di libri.
Uso: python3 scripts/make-icons.py   (richiede Pillow)"""
from pathlib import Path
from PIL import Image, ImageDraw

PAPER = (238, 240, 234)
INK = (35, 48, 43)
PENCIL = (194, 65, 45)
BOOKS = [(201, 216, 192), (185, 203, 218), (231, 201, 181)]
OUT = Path(__file__).resolve().parent.parent / "public"


def draw(size: int, scale: int = 4) -> Image.Image:
    s = size * scale
    image = Image.new("RGB", (s, s), PAPER)
    d = ImageDraw.Draw(image)
    # Tutto sta nell'80% centrale, così l'icona regge anche il ritaglio rotondo di Android.
    d.rectangle([int(s * 0.22), 0, int(s * 0.22) + int(s * 0.02), s], fill=PENCIL)
    for index, color in enumerate(BOOKS):
        top = int(s * (0.24 + index * 0.19))
        d.rounded_rectangle(
            [int(s * 0.31), top, int(s * 0.41), top + int(s * 0.14)], radius=int(s * 0.008), fill=color, outline=INK, width=max(1, int(s * 0.006))
        )
        d.rectangle([int(s * 0.47), top + int(s * 0.035), int(s * 0.78), top + int(s * 0.06)], fill=INK)
        d.rectangle([int(s * 0.47), top + int(s * 0.09), int(s * 0.66), top + int(s * 0.105)], fill=(92, 106, 99))
    return image.resize((size, size), Image.LANCZOS)


for name, size in [("icon-192.png", 192), ("icon-512.png", 512), ("apple-touch-icon.png", 180)]:
    draw(size).save(OUT / name, optimize=True)
    print(name)
