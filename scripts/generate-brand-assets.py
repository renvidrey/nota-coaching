"""Génère les déclinaisons du logo Nota Coachings (PNG transparents, icônes, favicon).

Source : brand/nota-logo-source.png (logo navy sur fond transparent, 1536x1024).
Sortie : public/brand/*.png, public/favicon.ico, public/apple-touch-icon.png, public/icon-*.png

Usage : python scripts/generate-brand-assets.py
"""

from pathlib import Path

from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "brand" / "nota-logo-source.png"
OUT = ROOT / "public" / "brand"
PUBLIC = ROOT / "public"

NAVY = (10, 37, 64, 255)
WHITE = (255, 255, 255, 255)
CREAM = (251, 249, 244, 255)

# Boîtes mesurées sur le fichier source (coordonnées en pixels d'origine).
BOXES = {
    "logo": (345, 123, 1203, 791),
    "mark": (491, 123, 1045, 397),
}


def recolor(img: Image.Image, color: tuple[int, int, int, int]) -> Image.Image:
    """Conserve la forme (canal alpha) et applique une couleur unie."""
    alpha = img.getchannel("A")
    out = Image.new("RGBA", img.size, color[:3] + (0,))
    out.putalpha(alpha)
    return out


def crop_recolored(name: str, color: tuple[int, int, int, int]) -> Image.Image:
    src = Image.open(SRC).convert("RGBA")
    return recolor(src.crop(BOXES[name]), color)


def rounded_icon(size: int, bg: tuple[int, int, int, int], mark: Image.Image) -> Image.Image:
    icon = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    radius = round(size * 0.22)
    ImageDraw.Draw(icon).rounded_rectangle((0, 0, size - 1, size - 1), radius=radius, fill=bg)
    target_w = round(size * 0.68)
    target_h = round(mark.height * target_w / mark.width)
    scaled = mark.resize((target_w, target_h), Image.LANCZOS)
    x = (size - target_w) // 2
    y = (size - target_h) // 2
    icon.alpha_composite(scaled, (x, y))
    return icon


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)

    mark_navy = crop_recolored("mark", NAVY)
    mark_white = crop_recolored("mark", WHITE)

    assets = {
        "nota-logo-navy.png": crop_recolored("logo", NAVY),
        "nota-logo-white.png": crop_recolored("logo", WHITE),
        "nota-logo-cream.png": crop_recolored("logo", CREAM),
        "nota-mark-navy.png": mark_navy,
        "nota-mark-white.png": mark_white,
    }
    for filename, image in assets.items():
        image.save(OUT / filename, optimize=True)
        print(filename, image.size)

    # Icônes d'application : marque blanche sur carré navy.
    sizes = {"apple-touch-icon.png": 180, "icon-192.png": 192, "icon-512.png": 512}
    for filename, size in sizes.items():
        rounded_icon(size, NAVY, mark_white).save(PUBLIC / filename, optimize=True)
        print(filename, size)

    # Favicon multi-résolutions.
    ico_sizes = [16, 32, 48]
    frames = [rounded_icon(s, NAVY, mark_white) for s in ico_sizes]
    frames[-1].save(PUBLIC / "favicon.ico", format="ICO", sizes=[(s, s) for s in ico_sizes])
    print("favicon.ico", ico_sizes)

    # Favicon PNG moderne (navigateurs récents).
    rounded_icon(64, NAVY, mark_white).save(PUBLIC / "favicon.png", optimize=True)
    print("favicon.png", 64)


if __name__ == "__main__":
    main()
