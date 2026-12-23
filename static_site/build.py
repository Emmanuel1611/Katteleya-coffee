"""Render the shop as plain files in dist/, so it can be hosted without a server.

Usage: python static_site/build.py
Products come from static_site/products.json. The cart runs in the browser
(static/js/cart.js) and checkout opens WhatsApp.
"""
import json
import os
import shutil
import sys
from concurrent.futures import ThreadPoolExecutor
from decimal import Decimal
from pathlib import Path
from types import SimpleNamespace

ROOT = Path(__file__).resolve().parent.parent
HERE = ROOT / "static_site"
DIST = ROOT / "dist"
WHATSAPP_NUMBER = "256703495252"
MAX_IMAGE_SIDE = 1600

sys.path.insert(0, str(ROOT))
os.environ.setdefault("DJANGO_SETTINGS_MODULE", "cattleya_coffee.settings")

import django  # noqa: E402
from django.conf import settings  # noqa: E402

settings.TEMPLATES[0]["DIRS"].insert(0, HERE / "templates")
django.setup()

from django.template.loader import render_to_string  # noqa: E402
from PIL import Image, ImageOps  # noqa: E402


def load_products():
    rows = json.loads((HERE / "products.json").read_text(encoding="utf-8"))
    if len({row["id"] for row in rows}) != len(rows):
        raise SystemExit("products.json has two products with the same id")
    for row in rows:
        if not (ROOT / "media" / row["image"]).is_file():
            raise SystemExit(f"Missing image for {row['name']}: media/{row['image']}")
    return rows


def as_template_product(row):
    return SimpleNamespace(
        id=row["id"],
        name=row["name"],
        category=row["category"],
        price=Decimal(row["price"]).quantize(Decimal("0.01")),
        image=SimpleNamespace(url=f"{settings.MEDIA_URL}{row['image']}"),
    )


def copy_asset(src, dest):
    """Copy a file, shrinking oversized photos so pages load quickly."""
    dest.parent.mkdir(parents=True, exist_ok=True)
    if src.suffix.lower() not in {".jpg", ".jpeg", ".png"}:
        shutil.copyfile(src, dest)
        return
    with Image.open(src) as original:
        image_format = original.format
        original.draft("RGB", (MAX_IMAGE_SIDE, MAX_IMAGE_SIDE))
        image = ImageOps.exif_transpose(original)
        # The logo and other PNGs are shown small, and PNG photos stay large on disk.
        side = 640 if image_format == "PNG" else MAX_IMAGE_SIDE
        image.thumbnail((side, side))
        if image_format == "JPEG":
            image.convert("RGB").save(dest, "JPEG", quality=75, optimize=True, progressive=True)
        else:
            image.save(dest, image_format, optimize=True)
    if dest.stat().st_size > src.stat().st_size:
        shutil.copyfile(src, dest)


def main():
    rows = load_products()
    products = [as_template_product(row) for row in rows]
    listed = [p for p, row in zip(products, rows) if row["available"]]
    shop_data = {
        "whatsapp": WHATSAPP_NUMBER,
        "products": {
            row["id"]: {
                "name": row["name"],
                "category": row["category"],
                "price": row["price"],
                "image": f"{settings.MEDIA_URL}{row['image']}",
            }
            for row in rows
            if row["available"]
        },
    }
    categories = list(dict.fromkeys(row["category"] for row in rows))

    pages = {
        "": ("index.html", {"products": listed[:4]}),
        "about": ("about.html", {}),
        "blog": ("blog.html", {}),
        "contacts": ("contacts.html", {}),
        "account": ("account.html", {}),
        "shop": ("shop.html", {"products": listed[::-1], "categories": categories}),
        "cart": ("static_cart.html", {}),
        "checkout": ("static_checkout.html", {}),
    }

    if DIST.exists():
        shutil.rmtree(DIST)
    scripts = render_to_string("static_scripts.html", {"shop_data": shop_data})
    for path, (template, context) in pages.items():
        html = render_to_string(template, context)
        if html.count("</body>") != 1:
            raise SystemExit(f"{template} should contain exactly one </body>")
        target = DIST / path / "index.html"
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_text(html.replace("</body>", scripts + "</body>"), encoding="utf-8")

    assets = [
        (src, DIST / "static" / src.relative_to(ROOT / "static"))
        for src in (ROOT / "static").rglob("*")
        if src.is_file()
    ]
    assets += [(ROOT / "media" / row["image"], DIST / "media" / row["image"]) for row in rows if row["available"]]
    with ThreadPoolExecutor() as pool:
        list(pool.map(lambda pair: copy_asset(*pair), assets))
    print(f"Built {len(pages)} pages and {len(listed)} products in {DIST}")


if __name__ == "__main__":
    main()
