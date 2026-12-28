(function () {
  'use strict';
  var grid = document.querySelector('#posts .blog-grid');
  var controls = document.getElementById('blog-search');
  var input = document.getElementById('blog-search-input');
  var clear = document.getElementById('blog-search-clear');
  var count = document.getElementById('blog-search-count');
  var empty = document.getElementById('blog-search-empty');
  var more = document.querySelector('#posts .blog-more');
  var button = more && more.querySelector('button');
  if (!grid || !controls || !input || !clear || !count || !empty || !more || !button) return;

  // Search the already present static links locally. No query in the URL, storage,
  // analytics or network requests, and no dynamically generated result markup.
  var cards = Array.from(grid.querySelectorAll('.blog-card'));
  if (!cards.length) return;
  var initialLimit = 5;
  var expanded = false;
  var normalize = function (text) {
    return text.normalize('NFKC').toLocaleLowerCase('ru-RU').replace(/ё/g, 'е')
      .replace(/[-‐‑‒–—−]/g, ' ').replace(/\s+/g, ' ').trim();
  };
  var catalogue = cards.map(function (card) {
    var title = card.querySelector('.blog-card-title');
    var excerpt = card.querySelector('.blog-card-excerpt');
    return { card: card, text: normalize((title ? title.textContent : '') + ' ' + (excerpt ? excerpt.textContent : '')) };
  });
  grid.id = 'blog-posts';

  // Only enhanced pages get the search controls and styles. The original full
  // static list of articles remains available when JavaScript is disabled.
  var style = document.createElement('style');
  style.textContent = [
    '#blog-search{border:1px solid var(--line);border-radius:14px;background:var(--surface);padding:clamp(16px,3vw,24px);margin:0 0 24px;}',
    '#blog-search[hidden],#blog-search-empty[hidden]{display:none !important;}',
    '#blog-search label{display:block;font:700 16px/1.4 var(--font-body,sans-serif);color:var(--primary);margin-bottom:10px;}',
    '.blog-search-fields{display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:stretch;gap:10px;}',
    '#blog-search-input,#blog-search-clear{min-width:0;min-height:46px;border:1px solid var(--line);border-radius:9px;background:var(--white);color:var(--primary);font:inherit;padding:11px 14px;}',
    '#blog-search-clear{cursor:pointer;font-weight:600;}',
    '#blog-search-clear:disabled{opacity:.6;cursor:default;}',
    '#blog-search-input:focus-visible,#blog-search-clear:focus-visible{outline:3px solid var(--primary-2);outline-offset:3px;}',
    '#blog-search-count{margin:12px 0 0;color:var(--muted);font-size:14px;line-height:1.5;}',
    '#blog-search-empty{margin:10px 0 0;color:var(--ink);line-height:1.6;}',
    '@media(max-width:420px){.blog-search-fields{grid-template-columns:minmax(0,1fr);}#blog-search-clear{justify-self:start;}}'
  ].join('\n');
  document.head.appendChild(style);

  function render() {
    var query = normalize(input.value);
    var terms = query ? query.split(' ') : [];
    var searching = terms.length > 0;
    var matching = 0;
    var shown = 0;
    catalogue.forEach(function (entry, index) {
      var matches = terms.every(function (term) { return entry.text.includes(term); });
      if (matches) matching++;
      var visible = matches && (searching || expanded || index < initialLimit);
      entry.card.hidden = !visible;
      if (visible) shown++;
    });
    more.hidden = searching || cards.length <= initialLimit;
    button.setAttribute('aria-expanded', String(expanded));
    button.textContent = expanded ? 'Свернуть до 5 статей' : 'Показать все статьи';
    count.textContent = searching
      ? 'Найдено: ' + matching + ' из ' + cards.length
      : 'Показано: ' + shown + ' из ' + cards.length;
    empty.hidden = !searching || matching !== 0;
    clear.disabled = input.value.length === 0;
  }

  input.addEventListener('input', render);
  clear.addEventListener('click', function () {
    input.value = '';
    render();
    input.focus();
  });
  button.addEventListener('click', function () {
    if (normalize(input.value)) return;
    expanded = !expanded;
    render();
    if (!expanded) {
      var bounds = button.getBoundingClientRect();
      if (bounds.top < 0 || bounds.bottom > window.innerHeight) {
        button.scrollIntoView({ block: 'nearest' });
      }
    }
  });
  render();
  controls.hidden = false;
})();
