(function () {
  'use strict';

  PointBreakFirebase.quandoAdmin(() => {
    const screen = document.getElementById('admin-screen');
    const nav = document.getElementById('pb-workspace-nav');
    const toggle = document.getElementById('pb-menu-toggle');
    const shade = document.getElementById('pb-menu-shade');
    const views = Array.from(nav.querySelectorAll('[data-pb-view]')).map(link => ({
      link,
      id: link.dataset.pbView,
      panel: document.getElementById('pb-view-' + link.dataset.pbView)
    }));

    function setMenu(open, restoreFocus = false) {
      screen.classList.toggle('pb-menu-open', open);
      toggle.setAttribute('aria-expanded', String(open));
      shade.hidden = !open;
      if (restoreFocus) toggle.focus();
    }

    function showView() {
      const hash = window.location.hash.slice(1);
      const selected = views.find(view => view.id === hash) || views[0];
      for (const view of views) {
        const current = view === selected;
        view.panel.hidden = !current;
        if (current) view.link.setAttribute('aria-current', 'page');
        else view.link.removeAttribute('aria-current');
      }
      const frame = selected.panel.querySelector('iframe');
      if (frame && !frame.hasAttribute('src')) frame.src = frame.dataset.src;
      setMenu(false, screen.classList.contains('pb-menu-open'));
    }

    toggle.addEventListener('click', () => setMenu(!screen.classList.contains('pb-menu-open')));
    shade.addEventListener('click', () => setMenu(false, true));
    nav.addEventListener('click', event => {
      const link = event.target.closest('[data-pb-view]');
      if (link && window.location.hash === link.hash) setMenu(false, screen.classList.contains('pb-menu-open'));
    });
    document.addEventListener('keydown', event => {
      if (event.key === 'Escape' && screen.classList.contains('pb-menu-open')) setMenu(false, true);
    });
    window.addEventListener('hashchange', showView);
    showView();
  });
})();

