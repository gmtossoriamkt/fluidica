#!/usr/bin/env python3
"""Отправляет в Яндекс (протокол IndexNow) адреса страниц, изменённых в последнем слиянии в main.

Запускать ПОСЛЕ merge PR и после того, как GitHub Pages опубликовал страницы
(обычно 1-3 минуты): Яндекс сразу придёт за страницей, и она должна уже открываться.

  python3 scripts/indexnow.py                 # страницы, изменённые в HEAD относительно первого родителя
  python3 scripts/indexnow.py --range A..B    # любой диапазон коммитов
  python3 scripts/indexnow.py --url https://fluidica.ru/blog/  # конкретные адреса (можно несколько)
  python3 scripts/indexnow.py --dry-run       # только показать список, ничего не отправлять

Берутся *.html (index.html -> адрес папки), кроме служебных и закрытых от индексации
(noindex), 404 и components/. Если менялся sitemap.xml, список не расширяется:
в Яндекс уходят только страницы, у которых изменён сам файл.
Ключ - имя файла <ключ>.txt в корне сайта (его содержимое = ключ). Код возврата 0 - принято (200/202).
"""
import argparse
import json
import re
import subprocess
import sys
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
HOST = "fluidica.ru"
ENDPOINT = "https://yandex.com/indexnow"
SKIP_PREFIXES = ("components/", "audit36/", ".")
SKIP_FILES = {"404.html", "yandex_d1fd09e3fb9e2502.html"}


def find_key():
    keys = [p for p in ROOT.glob("*.txt")
            if re.fullmatch(r"[0-9a-f]{32}", p.stem) and p.read_text(encoding="utf-8").strip() == p.stem]
    if len(keys) != 1:
        sys.exit("Нужен ровно один файл-ключ <32 hex>.txt в корне сайта (найдено: %d)" % len(keys))
    return keys[0].stem


def changed_files(rng):
    if rng:
        cmd = ["git", "diff", "--name-only", rng]
    else:
        cmd = ["git", "diff", "--name-only", "HEAD^1", "HEAD"]
    out = subprocess.run(cmd, cwd=ROOT, capture_output=True, text=True, check=True).stdout
    return [l for l in out.splitlines() if l]


def to_url(rel):
    if not rel.endswith(".html") or rel in SKIP_FILES or rel.startswith(SKIP_PREFIXES):
        return None
    f = ROOT / rel
    if not f.exists():  # удалённая страница
        return None
    head = f.read_text(encoding="utf-8")[:6000]
    if re.search(r'<meta[^>]+name="robots"[^>]+noindex', head):
        return None
    path = rel[:-len("index.html")] if rel.endswith("index.html") else rel
    return "https://%s/%s" % (HOST, path)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--range")
    ap.add_argument("--url", action="append")
    ap.add_argument("--dry-run", action="store_true")
    a = ap.parse_args()
    key = find_key()
    urls = a.url or sorted({u for u in map(to_url, changed_files(a.range)) if u})
    if not urls:
        print("Нет страниц для отправки.")
        return 0
    for u in urls:
        print(" ", u)
    if a.dry_run:
        print("Dry-run: %d адресов, ключ %s.txt, ничего не отправлено." % (len(urls), key))
        return 0
    body = json.dumps({"host": HOST, "key": key,
                       "keyLocation": "https://%s/%s.txt" % (HOST, key), "urlList": urls}).encode()
    req = urllib.request.Request(ENDPOINT, data=body, headers={"Content-Type": "application/json; charset=utf-8"})
    try:
        with urllib.request.urlopen(req, timeout=30) as r:
            code = r.status
    except urllib.error.HTTPError as e:
        code = e.code
    except OSError as e:
        print("Не удалось отправить: %s" % e)
        return 1
    print("Ответ IndexNow: HTTP %s (200/202 - принято; 403 - ключ не найден на сайте; 422 - адреса не с этого хоста)" % code)
    return 0 if code in (200, 202) else 1


if __name__ == "__main__":
    sys.exit(main())
