#!/usr/bin/env python3
"""Regenerate small WebP previews from the existing product hero assets.

Requires Pillow. Original photos, hero alt text, prices and OG stay untouched.
After a photo addition/replacement, run this, then build_catalog.py and build_seo.py.
CI checks source and derivative hashes using only the Python standard library.
"""
from pathlib import Path
import json
from PIL import Image, ImageOps
from card_images import MANIFEST, digest, hero_source

root = Path(__file__).resolve().parent.parent
products = json.loads((root / "data/products.json").read_text(encoding="utf-8"))
manifest = {}
original_bytes = preview_bytes = 0
for p in products:
    slug = p["slug"]
    source = hero_source(root, slug)
    if not source:
        continue
    target = root / "product" / slug / "catalog-thumb.webp"
    with Image.open(root / source) as original:
        image = ImageOps.exif_transpose(original)
        image.thumbnail((420, 280), Image.Resampling.LANCZOS)
        image = image.convert("RGBA" if "A" in image.getbands() else "RGB")
        image.save(target, format="WEBP", quality=82, method=6)
        dimensions = image.size
    with Image.open(target) as check:
        assert check.format == "WEBP" and check.size == dimensions
        check.load()
    old_size = (root / source).stat().st_size
    new_size = target.stat().st_size
    assert 0 < new_size < old_size, slug
    original_bytes += old_size
    preview_bytes += new_size
    manifest[slug] = {
        "source": source, "source_sha256": digest(root / source),
        "path": target.relative_to(root).as_posix(), "sha256": digest(target),
        "width": dimensions[0], "height": dimensions[1]
    }
(root / MANIFEST).write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
print(f"{len(manifest)} existing photos: {original_bytes} -> {preview_bytes} bytes (catalog preview set, originals retained)")
