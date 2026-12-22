#!/usr/bin/env python3
"""Keep the safe request-product list in sync with published Fluidica CTA links."""
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import parse_qs, quote, urlsplit
import json
import re


class RequestLinks(HTMLParser):
    def __init__(self):
        super().__init__()
        self.links = []

    def handle_starttag(self, tag, attrs):
        href = dict(attrs).get("href")
        if tag != "a" or not href:
            return
        url = urlsplit(href)
        if url.netloc not in ("", "fluidica.ru") or url.path != "/" or url.fragment != "request":
            return
        values = parse_qs(url.query, keep_blank_values=True).get("product")
        if values is not None:
            self.links.append((values, url.query))


root = Path(__file__).resolve().parents[1]
source = (root / "request-form.js").read_text(encoding="utf-8")
m = re.search(r"var linkedProducts = (\[[\s\S]*?\]);", source)
if not m:
    raise SystemExit("Request product allowlist not found")
allowed = json.loads(m.group(1))
if len(set(allowed)) != len(allowed):
    raise SystemExit("Duplicate request-product labels")
found = set()
errors = []
for page in root.rglob("*.html"):
    if any(part.startswith(".") for part in page.relative_to(root).parts):
        continue
    parser = RequestLinks()
    parser.feed(page.read_text(encoding="utf-8"))
    for values, raw in parser.links:
        if len(values) != 1 or not values[0]:
            errors.append(f"{page.relative_to(root)}: expected one nonempty product")
        else:
            label = values[0]
            found.add(label)
            if raw != "product=" + quote(label, safe="~!*'()"):
                errors.append(f"{page.relative_to(root)}: expected canonical product-only query")
if set(allowed) != found:
    errors.append("Add new public labels and remove obsolete labels in request-form.js.")
    errors.extend("missing: " + x for x in sorted(found - set(allowed)))
    errors.extend("unused: " + x for x in sorted(set(allowed) - found))
if errors:
    raise SystemExit("\n".join(errors))
print(f"{len(found)} public CTA labels and canonical encodings checked.")
