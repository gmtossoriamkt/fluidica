"""Use only verified, small derivatives of a product's existing hero photo."""
import hashlib
import json
import re
from pathlib import Path

STYLE_PATH = "/css/catalog-thumbnails.css"
STYLE_TAG = '<link rel="stylesheet" href="' + STYLE_PATH + '">'
MANIFEST = Path("data/card_thumbnails.json")
HERO = re.compile(r'<div class="hero-media">\s*<img\b[^>]*\bsrc="([^"]+)"', re.S)
CARD = re.compile(r'^(?P<pad>[ \t]*)<a href="/product/(?P<slug>[^"/]+)/" class="product-card">\r?\n(?P<body>[\s\S]*?)^(?P=pad)</a>', re.M)
THUMB_LINE = re.compile(r'^[ \t]*<img class="product-thumb"[^>]*>\r?\n', re.M)


def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def hero_source(root, slug):
    page = root / "product" / slug / "index.html"
    m = HERO.search(page.read_text(encoding="utf-8"))
    if not m:
        return None
    url = m.group(1)
    if not url.startswith("./") or "/" in url[2:] or ".." in url[2:]:
        raise ValueError("unexpected hero image URL on " + slug)
    source = page.parent / url[2:]
    if not source.is_file() or source.suffix.lower() != ".webp":
        raise ValueError("missing expected WebP hero on " + slug)
    return source.relative_to(root).as_posix()


def load_thumbs(root, products):
    manifest = json.loads((root / MANIFEST).read_text(encoding="utf-8"))
    expected = {}
    for p in products:
        source = hero_source(root, p["slug"])
        if source:
            expected[p["slug"]] = source
    if set(manifest) != set(expected):
        raise ValueError("hero photos and thumbnail manifest differ; run scripts/build_card_thumbnails.py")
    for slug, item in manifest.items():
        thumb_path = "product/" + slug + "/catalog-thumb.webp"
        if item["source"] != expected[slug] or item["path"] != thumb_path:
            raise ValueError("hero source changed on " + slug)
        source = root / item["source"]
        thumb = root / item["path"]
        if not thumb.is_file() or digest(source) != item["source_sha256"] or digest(thumb) != item["sha256"]:
            raise ValueError("stale thumbnail on " + slug + "; regenerate")
        if not (0 < item["width"] <= 420 and 0 < item["height"] <= 280):
            raise ValueError("invalid thumbnail dimensions on " + slug)
        if not (0 < thumb.stat().st_size < source.stat().st_size):
            raise ValueError("thumbnail is not smaller than its hero image on " + slug)
        raw = thumb.read_bytes()
        if raw[:4] != b"RIFF" or raw[8:12] != b"WEBP":
            raise ValueError("thumbnail is not WebP on " + slug)
    if manifest and not (root / STYLE_PATH.lstrip("/")).is_file():
        raise ValueError("catalog thumbnail stylesheet missing")
    return manifest


def thumb_markup(slug, thumbs, indent):
    item = thumbs.get(slug)
    if not item:
        return ""
    # The linked card already has the same product's visible name and price.
    # Empty alt avoids the screen reader repeating the link label.
    return ('%s<img class="product-thumb" src="/%s" width="%d" height="%d" '
            'alt="" loading="lazy" decoding="async">' %
            (" " * indent, item["path"], item["width"], item["height"]))


def ensure_style(text, has_thumbs, eol):
    rx = re.compile(re.escape(STYLE_TAG) + r"\r?\n")
    text = rx.sub("", text)
    if not has_thumbs:
        return text
    if text.count("<style>") != 1:
        raise ValueError("thumbnail stylesheet insertion anchor missing")
    return text.replace("<style>", STYLE_TAG + eol + "<style>", 1)


def apply_collection_thumbs(text, items, thumbs, eol):
    wanted = {p["slug"] for p in items if p["slug"] in thumbs}
    seen = set()

    def update(m):
        slug = m["slug"]
        body = THUMB_LINE.sub("", m["body"])
        if slug in wanted:
            if slug in seen:
                raise ValueError("duplicate product card " + slug)
            seen.add(slug)
            body = thumb_markup(slug, thumbs, len(m["pad"]) + 2) + eol + body
        first_line = m.group(0).split(eol, 1)[0]
        return first_line + eol + body + m["pad"] + "</a>"

    new = CARD.sub(update, text)
    if seen != wanted:
        raise ValueError("unable to insert thumbnails for " + ", ".join(sorted(wanted - seen)))
    return ensure_style(new, bool(seen), eol)
