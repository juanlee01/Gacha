'use strict';

(function () {
  var STORAGE_KEY = 'theme-preference';
  var saved = null;

  try {
    saved = window.localStorage.getItem(STORAGE_KEY);
  } catch (e) {
    saved = null;
  }

  var theme;
  if (saved === 'light' || saved === 'dark') {
    theme = saved;
  } else {
    var prefersLight =
      window.matchMedia &&
      window.matchMedia('(prefers-color-scheme: light)').matches;
    theme = prefersLight ? 'light' : 'dark';
  }

  document.documentElement.dataset.theme = theme;
  if (theme === 'light') {
    var favicon = document.getElementById('site-favicon');
    if (favicon) {
      favicon.setAttribute('href', './favicon-light.svg?v=20261211-7');
    }
  }
})();
