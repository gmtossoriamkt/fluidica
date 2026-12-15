(function () {
  const style = document.createElement('style');
  style.textContent = `
    .mobile-menu-toggle { display: none; }
    @media (max-width: 880px) {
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
      if (event.key === 'Escape') {
        closeMenu();
        toggle.focus();
      }
    });
    document.addEventListener('click', (event) => {
      if (!nav.contains(event.target) && !toggle.contains(event.target)) closeMenu();
    });
    window.addEventListener('resize', () => {
      if (window.innerWidth > 880) closeMenu();
    });
  });
})();
