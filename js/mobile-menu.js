(function () {
  const style = document.createElement('style');
  style.textContent = `
    .mobile-menu-toggle { display: none; }
    .mobile-lead-bar { display: none; }
    .product-card:focus-visible {
      outline: 3px solid var(--primary-2, #10566E);
      outline-offset: 3px;
    }
    .product-card-action {
      display: block;
      margin-top: auto;
      padding-top: 8px;
      color: var(--primary-2, #10566E);
      font-size: 14px;
      font-weight: 600;
    }
    @media (max-width: 880px) {
      body.has-mobile-lead-bar {
        padding-bottom: calc(78px + env(safe-area-inset-bottom, 0px));
      }
      .mobile-lead-bar {
        position: fixed;
        z-index: 45;
        right: 0;
        bottom: 0;
        left: 0;
        display: flex;
        gap: 10px;
        padding: 10px 18px calc(10px + env(safe-area-inset-bottom, 0px));
        background: rgba(255,255,255,.96);
        border-top: 1px solid var(--line, #D8E2E6);
        box-shadow: 0 -8px 24px rgba(11,59,78,.12);
        -webkit-backdrop-filter: blur(12px);
        backdrop-filter: blur(12px);
      }
      .mobile-lead-bar a {
        display: inline-flex;
        flex: 1 1 0;
        min-width: 0;
        min-height: 48px;
        align-items: center;
        justify-content: center;
        border: 1px solid var(--primary, #0B3B4E);
        border-radius: 10px;
        color: var(--primary, #0B3B4E);
        font: 600 14px/1.2 var(--font-body, sans-serif);
        text-align: center;
      }
      .mobile-lead-bar .mobile-lead-request {
        background: var(--accent, #17B9C4);
        border-color: var(--accent, #17B9C4);
        font-weight: 700;
      }
      .mobile-lead-bar a:focus-visible {
        outline: 3px solid var(--primary-2, #10566E);
        outline-offset: 2px;
      }
    }
    @media (max-width: 380px) {
      .mobile-lead-bar { gap: 8px; padding-right: 12px; padding-left: 12px; }
      .mobile-lead-bar a { font-size: 13px; }
    }
    @media (max-width: 900px) {
      header .header-inner { position: relative; justify-content: flex-start; }
      header .header-actions { margin-left: auto; }
      header .header-actions + .mobile-menu-toggle { margin-left: 10px; }
      header .mobile-menu-toggle {
        display: inline-flex;
        width: 44px;
        height: 44px;
        flex: 0 0 44px;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        gap: 5px;
        margin-left: auto;
        padding: 0;
        color: var(--primary, #0B3B4E);
        background: rgba(255,255,255,.72);
        border: 1px solid rgba(11,59,78,.28);
        border-radius: 10px;
        cursor: pointer;
      }
      header .mobile-menu-toggle span {
        display: block;
        width: 19px;
        height: 2px;
        background: currentColor;
        border-radius: 2px;
        transition: transform .18s ease, opacity .18s ease;
      }
      header .mobile-menu-toggle[aria-expanded="true"] span:first-child {
        transform: translateY(7px) rotate(45deg);
      }
      header .mobile-menu-toggle[aria-expanded="true"] span:nth-child(2) {
        opacity: 0;
      }
      header .mobile-menu-toggle[aria-expanded="true"] span:last-child {
        transform: translateY(-7px) rotate(-45deg);
      }
      header .header-inner > nav {
        display: none;
        position: absolute;
        z-index: 60;
        top: 100%;
        right: 0;
        left: 0;
        flex-direction: column;
        align-items: stretch;
        gap: 0;
        padding: 8px 20px 16px;
        background: var(--primary, #0B3B4E);
        border-top: 1px solid rgba(255,255,255,.1);
        border-radius: 0 0 14px 14px;
        box-shadow: 0 16px 28px rgba(10,35,45,.2);
      }
      header .header-inner > nav.is-open { display: flex; }
      header .header-inner > nav a {
        display: flex;
        align-items: center;
        min-height: 48px;
        padding: 10px 4px;
        color: rgba(255,255,255,.9);
        font-size: 16px;
        border-bottom: 1px solid rgba(255,255,255,.12);
      }
      header .header-inner > nav a:last-child { border-bottom: 0; }
      header .header-inner > nav a:hover,
      header .header-inner > nav a:focus-visible { color: var(--accent, #17B9C4); }
    }
    @media (max-width: 560px) {
      header .header-inner { padding-right: 18px; padding-left: 18px; }
    }
    @media (prefers-reduced-motion: reduce) {
      header .mobile-menu-toggle span { transition: none; }
    }
  `;
  document.head.appendChild(style);

  // The generated inner-page header links used to stop at the homepage hero.
  // Keep real same-origin destinations and leave unrelated links untouched.
  document.querySelectorAll('header .header-inner > nav a[href="/"], header .header-actions > a.cta-small[href="/"]').forEach((link) => {
    const label = link.textContent.trim();
    if (label === 'Каталог') link.setAttribute('href', '/#catalog');
    if (label === 'Почему мы') link.setAttribute('href', '/#why');
  });

  document.querySelectorAll('header .header-inner > nav').forEach((nav, index) => {
    const toggle = document.createElement('button');
    const navId = nav.id || `site-mobile-nav-${index + 1}`;
    nav.id = navId;
    toggle.type = 'button';
    toggle.className = 'mobile-menu-toggle';
    toggle.setAttribute('aria-label', 'Открыть меню');
    toggle.setAttribute('aria-expanded', 'false');
    toggle.setAttribute('aria-controls', navId);
    toggle.innerHTML = '<span></span><span></span><span></span>';
    const actions = nav.parentElement.querySelector(':scope > .header-actions');
    if (actions) {
      actions.insertAdjacentElement('afterend', toggle);
    } else {
      nav.parentNode.insertBefore(toggle, nav);
    }

    const closeMenu = () => {
      nav.classList.remove('is-open');
      toggle.setAttribute('aria-expanded', 'false');
      toggle.setAttribute('aria-label', 'Открыть меню');
    };
    toggle.addEventListener('click', () => {
      const isOpen = toggle.getAttribute('aria-expanded') === 'true';
      toggle.setAttribute('aria-expanded', String(!isOpen));
      toggle.setAttribute('aria-label', isOpen ? 'Открыть меню' : 'Закрыть меню');
      nav.classList.toggle('is-open', !isOpen);
    });
    nav.addEventListener('click', (event) => {
      if (event.target.closest('a')) closeMenu();
    });
    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && toggle.getAttribute('aria-expanded') === 'true') {
        closeMenu();
        toggle.focus();
      }
    });
    document.addEventListener('click', (event) => {
      if (!nav.contains(event.target) && !toggle.contains(event.target)) closeMenu();
    });
    window.addEventListener('resize', () => {
      if (window.innerWidth > 900) closeMenu();
    });
  });

  document.querySelectorAll('.product-card[href*="/product/"]').forEach((card) => {
    if (card.querySelector('.product-card-action')) return;
    const action = document.createElement('span');
    action.className = 'product-card-action';
    action.textContent = 'Подробнее →';
    card.appendChild(action);
  });

  const phone = document.querySelector('header a.header-phone[href^="tel:"]');
  const requestSection = document.querySelector('#request, .request-form');
  const requestLinks = Array.from(document.querySelectorAll('a.btn-primary[href]'));
  const toUrl = (link) => {
    try { return new URL(link.href, window.location.href); }
    catch { return null; }
  };
  const productRequest = requestLinks.find((link) => {
    const url = toUrl(link);
    return url && url.hash === '#request' && url.searchParams.has('product');
  });
  const categoryRequest = requestLinks.find((link) => {
    const url = toUrl(link);
    return url && url.hash === '#request';
  });
  const hasCatalogOrRequest = document.querySelector('.product-grid, .price-card, .request-form, #request');
  if (phone && hasCatalogOrRequest) {
    const bar = document.createElement('aside');
    bar.className = 'mobile-lead-bar';
    bar.setAttribute('aria-label', 'Быстрый контакт с Fluidica');

    const call = document.createElement('a');
    call.className = 'mobile-lead-call';
    call.href = phone.href;
    call.textContent = 'Позвонить';

    const request = document.createElement('a');
    request.className = 'mobile-lead-request';
    request.href = productRequest
      ? productRequest.href
      : categoryRequest
        ? categoryRequest.href
        : requestSection
          ? '#request'
          : '/#request';
    request.textContent = productRequest
      ? 'Уточнить комплектацию'
      : document.querySelector('.product-grid')
        ? 'Запросить подбор'
        : 'Оставить заявку';

    bar.append(call, request);
    document.body.appendChild(bar);
    document.body.classList.add('has-mobile-lead-bar');
  }
})();
