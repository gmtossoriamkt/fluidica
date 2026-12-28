/* Local filtering only. The full product list is ordinary static HTML. */
(() => {
  'use strict';
  const root = document.getElementById('catalog-search');
  if (!root) return;
  const controls = root.querySelector('#catalog-search-controls');
  const input = root.querySelector('#catalog-search-input');
  const clear = root.querySelector('#catalog-search-clear');
  const count = root.querySelector('#catalog-search-count');
  const empty = root.querySelector('#catalog-search-empty');
  const list = root.querySelector('#catalog-search-results');
  if (!controls || !input || !clear || !count || !empty || !list) return;
  const normalize = text => text.normalize('NFKC').toLocaleLowerCase('ru-RU')
    .replace(/ё/g, 'е').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  const entries = Array.from(list.querySelectorAll('li'), li => ({
    li,
    text: normalize(li.querySelector('.catalog-search-item-name').textContent + ' ' +
      li.querySelector('.catalog-search-item-cat').textContent)
  }));
  function filter() {
    const query = normalize(input.value);
    const terms = query ? query.split(/\s+/) : [];
    let found = 0;
    for (const entry of entries) {
      const matches = terms.every(term => entry.text.includes(term));
      entry.li.hidden = !matches;
      if (matches) found++;
    }
    count.textContent = 'Найдено: ' + found + ' из ' + entries.length;
    empty.hidden = found !== 0;
    clear.disabled = !input.value;
  }
  input.addEventListener('input', filter);
  clear.addEventListener('click', () => {
    input.value = '';
    filter();
    input.focus();
  });
  filter();
  controls.hidden = false;
})();
