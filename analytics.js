(function(){
  // Яндекс.Метрика и цели. Если REQUIRE_CONSENT = true, счётчик грузится только после согласия на cookie
  // (тот же ключ, что в cookie-consent.js); если false - грузится всегда.
  var REQUIRE_CONSENT = true;
  var COUNTER_ID = 114166129;
  var STORAGE_KEY = 'fluidica-cookie-consent';
  var CONSENT_EVENT = 'fluidica-consent';
  var loaded = false;

  function hasConsent(){
    try { return localStorage.getItem(STORAGE_KEY) === '1'; } catch (e) { return false; }
  }

  // Re-check the current cookie choice: an already-loaded counter may outlive
  // consent revoked in another tab. No new tracking data is sent.
  function canTrack(){
    return loaded && (!REQUIRE_CONSENT || hasConsent()) && typeof window.ym === 'function';
  }

  function load(){
    if (loaded || (REQUIRE_CONSENT && !hasConsent())) return;
    loaded = true;
    try {
      window.dataLayer = window.dataLayer || [];
      (function(m, e, t, r, i, k, a){
        m[i] = m[i] || function(){ (m[i].a = m[i].a || []).push(arguments); };
        m[i].l = 1 * new Date();
        for (var j = 0; j < document.scripts.length; j++) { if (document.scripts[j].src === r) { return; } }
        k = e.createElement(t); a = e.getElementsByTagName(t)[0]; k.async = 1; k.src = r;
        a.parentNode.insertBefore(k, a);
      })(window, document, 'script', 'https://mc.yandex.ru/metrika/tag.js?id=' + COUNTER_ID, 'ym');
      window.ym(COUNTER_ID, 'init', {
        ssr: true,
        webvisor: true,
        clickmap: true,
        ecommerce: 'dataLayer',
        referrer: document.referrer,
        url: location.href,
        accurateTrackBounce: true,
        trackLinks: true
      });
    } catch (e) {
      // Метрика недоступна или заблокирована - сайт работает без неё
    }
  }

  // Одна ссылка - одна цель: порядок проверок важен (MAX и «Позвонить» оба ведут на tel:)
  function goalFor(link){
    var href = link.getAttribute('href') || '';
    if (link.getAttribute('aria-label') === 'MAX') return 'click_max';
    if (href.indexOf('tel:') === 0) return 'click_phone';
    if (href.indexOf('mailto:') === 0) return 'click_email';
    if (href.indexOf('t.me/') !== -1) return 'click_telegram';
    if (/#(contact|request)$/.test(href)) return 'click_write_us';
    if (href.indexOf('/devices') === 0 || href.indexOf('/pumps/') === 0) return 'go_catalog';
    // Разделы каталога: принимаем только точные пути на этом сайте.
    try {
      var target = new URL(href, window.location.href);
      if (target.origin === window.location.origin &&
          /^\/(?:microscopes|stations|kits|consumables|chips)\/?$/.test(target.pathname)) return 'go_catalog';
      if (target.origin === window.location.origin &&
          target.pathname === '/' && !target.search && target.hash === '#catalog') return 'go_catalog';
    } catch (e) { /* Некорректная ссылка не мешает проверке data-scroll. */ }
    return null;
  }

  // Кнопки главной без реального href (javascript:void(0)): цель по data-scroll
  function scrollGoalFor(el){
    var target = el.getAttribute('data-scroll');
    if (target === 'contact' || target === 'request') return 'click_write_us';
    if (target === 'catalog') return 'go_catalog';
    return null;
  }

  document.addEventListener('click', function(ev){
    try {
      if (!canTrack()) return;
      var link = ev.target && ev.target.closest ? ev.target.closest('a[href], [data-scroll]') : null;
      if (!link) return;
      var goal = link.hasAttribute('href') ? goalFor(link) : null;
      if (!goal) goal = scrollGoalFor(link);
      if (goal === 'go_catalog' && location.pathname.indexOf('/blog/') === 0 && link.closest('article')) {
        goal = 'blog_go_catalog';
      }
      if (goal) window.ym(COUNTER_ID, 'reachGoal', goal);
    } catch (e) {
      // цели не должны ломать клики по ссылкам
    }
  }, true);

  // События формы: успешная отправка или переход в почтовый клиент.
  document.addEventListener('fluidica-goal', function(ev){
    try {
      if (!canTrack()) return;
      // The only form events are confirmed success and opening the mail fallback.
      // Never forward arbitrary event detail or form fields to analytics.
      if (ev.detail === 'form_submit' || ev.detail === 'click_email') {
        window.ym(COUNTER_ID, 'reachGoal', ev.detail);
      }
    } catch (e) {
      // цели не должны ломать форму
    }
  });

  if (!REQUIRE_CONSENT || hasConsent()) {
    load();
  } else {
    window.addEventListener(CONSENT_EVENT, load);
  }
})();
