#!/usr/bin/env python3
"""Generate the public home-catalog list from the same names/prices as product cards.

No private notes or search input are exported. With JavaScript disabled the
native details element still opens all ordinary product links.
"""
import argparse
import html
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
START = '<!-- catalog-search-list:start -->'
END = '<!-- catalog-search-list:end -->'
CATEGORIES = {
    'devices': 'Насосы',
    'microscopes': 'Микроскопы',
    'stations': 'Станции',
    'kits': 'Наборы для сборки',
    'consumables': 'Расходные материалы',
    'chips': 'Микрофлюидные чипы',
    'spare-parts': 'Запасные части и субузлы',
    'services': 'Услуги',
    'new-open-source': 'Новое на открытых проектах',
}

def render():
    products = json.loads((ROOT / 'data/products.json').read_text(encoding='utf-8'))
    if len({x['slug'] for x in products}) != len(products):
        raise ValueError('Duplicate product slugs')
    rows = [START, '<ul id="catalog-search-results" class="catalog-search-results">']
    for item in products:
        slug = item['slug']
        if not re.fullmatch(r'[a-z0-9-]+', slug):
            raise ValueError('Unsafe product slug')
        price = item.get('price')
        if price is not None and (type(price) is not int or price < 0):
            raise ValueError('Invalid catalog price')
        cost = f'{price:,}'.replace(',', ' ') + ' ₽' if price is not None else 'Цена по запросу'
        # Verify actual page exists; build_products --check validates visible prices.
        if not (ROOT / 'product' / slug / 'index.html').is_file():
            raise ValueError(f'Missing product {slug}')
        name, category = html.escape(item['name']), html.escape(CATEGORIES[item['category_slug']])
        rows.append(f'  <li><a href="/product/{slug}/"><span class="catalog-search-item-name">{name}</span><span class="catalog-search-item-cat">{category}</span><span class="catalog-search-item-price">{cost}</span></a></li>')
    rows += ['</ul>', END]
    return '\n'.join(rows)

def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--check', action='store_true')
    args = parser.parse_args()
    path = ROOT / 'index.html'
    with path.open('r', encoding='utf-8', newline='') as file:
        before = file.read()
    eol = '\r\n' if '\r\n' in before else '\n'
    pattern = re.compile(re.escape(START) + r'.*?' + re.escape(END), re.S)
    output, count = pattern.subn(lambda _: render().replace('\n', eol), before)
    if count != 1:
        raise ValueError('Expected one catalog list marker pair')
    if output == before:
        print('Home catalog search list in sync.')
        return 0
    if args.check:
        print('Home catalog search list is stale. Run scripts/build_catalog_search.py.')
        return 1
    with path.open('w', encoding='utf-8', newline='') as file:
        file.write(output)
    return 0

if __name__ == '__main__':
    raise SystemExit(main())
