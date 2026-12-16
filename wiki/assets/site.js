/* ArabDev documentation sites: what all three share. The same file is in wiki/assets,
   privacy/assets and patch-notes/assets; change one, copy it to the other two.
   Every page is complete without JavaScript. This adds the theme switch, the phone menu,
   and keeps links on one machine while developing. */
(function () {
  'use strict';

  var root = document.documentElement;
  root.classList.add('js');

  /* In production each site has its own address (arabdev.site, wiki., privacy. and patch.).
     The Vite dev server serves them all from one origin, so links stay local there. */
  var isLocal = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname);
  if (isLocal) {
    var localPaths = [
      ['https://wiki.arabdev.site/', '/wiki/'],
      ['https://privacy.arabdev.site/', '/privacy/'],
      ['https://patch.arabdev.site/', '/patch-notes/'],
      ['https://arabdev.site/', '/'],
    ];
    document.querySelectorAll('a[href^="https://"]').forEach(function (link) {
      var href = link.getAttribute('href');
      localPaths.forEach(function (pair) {
        if (href.indexOf(pair[0]) === 0) link.setAttribute('href', pair[1] + href.slice(pair[0].length));
      });
    });
  } else {
    // The site's front page (/) opens in the language read last.
    try { localStorage.setItem('arabdev.lang', root.lang === 'ar' ? 'ar' : 'en'); } catch (e) { /* storage blocked */ }
  }

  /* Light and dark. The choice is shared with the app when both run on one origin. */
  document.querySelectorAll('[data-theme-toggle]').forEach(function (button) {
    button.addEventListener('click', function () {
      var next = root.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
      root.setAttribute('data-theme', next);
      try { localStorage.setItem('arabdev.mode', next); } catch (e) { /* storage blocked */ }
    });
  });

  // Bootstrap handles expansion and aria-expanded. Restore focus on keyboard dismissal.
  var trigger = document.querySelector('[data-menu]');
  var navigation = document.getElementById('doc-navigation');
  var compact = window.matchMedia('(max-width: 991px)');
  if (trigger && navigation && window.jQuery && jQuery.fn.collapse) {
    var menu = jQuery(navigation);
    menu.on('shown.bs.collapse', function () {
      var link = navigation.querySelector('[aria-current], .active') || navigation.querySelector('a');
      if (link) link.focus();
    });
    document.addEventListener('click', function (event) {
      if (!compact.matches || !menu.hasClass('in') || trigger.contains(event.target)) return;
      if (!navigation.contains(event.target) || event.target.closest('a')) menu.collapse('hide');
    });
    document.addEventListener('keydown', function (event) {
      if (event.key === 'Escape' && compact.matches && menu.hasClass('in')) {
        menu.collapse('hide');
        trigger.focus();
      }
    });
    menu.on('hidden.bs.collapse', function () {
      navigation.style.removeProperty('height');
    });
    compact.addEventListener('change', function () {
      if (!compact.matches) {
        menu.collapse('hide');
        navigation.removeAttribute('aria-expanded');
      }
    });
  }
  var system = window.matchMedia('(prefers-color-scheme: dark)');
  system.addEventListener('change', function () {
    var mode;
    try { mode = localStorage.getItem('arabdev.mode'); } catch (error) { return; }
    if (!mode || mode === 'system') root.setAttribute('data-theme', system.matches ? 'dark' : 'light');
  });

  /* "/" jumps to the search box, as in the app. */
  var search = document.querySelector('[data-search]');
  if (search) {
    document.addEventListener('keydown', function (event) {
      var typing = /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName);
      if (event.key === '/' && !typing) {
        event.preventDefault();
        search.focus();
      }
    });
  }
})();
