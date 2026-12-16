/* Launch button => native install prompt (the same one as the address-bar icon). */
(function () {
  'use strict';
  var APP_URL = 'app/';
  var deferred = null;

  var standalone = function () {
    return matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  };
  var openApp = function () { location.href = APP_URL; };

  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
    window.addEventListener('load', function () {
      navigator.serviceWorker.register('sw.js').catch(function () {});
    });
  }

  window.addEventListener('beforeinstallprompt', function (e) {
    e.preventDefault();      // hold it until the user presses Launch
    deferred = e;
  });
  window.addEventListener('appinstalled', function () { deferred = null; });

  function waitForPrompt(ms) {
    return new Promise(function (res) {
      if (deferred) return res(deferred);
      var t = setTimeout(function () { window.removeEventListener('beforeinstallprompt', on); res(null); }, ms);
      function on() { clearTimeout(t); setTimeout(function () { res(deferred); }, 0); }
      window.addEventListener('beforeinstallprompt', on, { once: true });
    });
  }

  function sheet(title, html) {
    var o = document.createElement('div');
    o.style.cssText = 'position:fixed;inset:0;z-index:2147483647;background:rgba(0,0,0,.7);display:flex;align-items:flex-end;justify-content:center;padding:16px;font-family:system-ui,sans-serif';
    o.innerHTML =
      '<div style="background:#1b1b1b;color:#fff;max-width:420px;width:100%;border-radius:18px;padding:22px;box-shadow:0 10px 40px #000">' +
      '<h3 style="margin:0 0 10px;font-size:18px">' + title + '</h3>' +
      '<div style="font-size:15px;line-height:1.5;opacity:.9">' + html + '</div>' +
      '<div style="display:flex;gap:10px;margin-top:18px">' +
      '<button data-a="open" style="flex:1;padding:12px;border:0;border-radius:10px;background:#fff;color:#000;font-weight:600;font-size:15px">Open in browser</button>' +
      '<button data-a="close" style="padding:12px 16px;border:1px solid #444;border-radius:10px;background:none;color:#fff;font-size:15px">Close</button>' +
      '</div></div>';
    o.addEventListener('click', function (e) {
      var a = e.target.getAttribute && e.target.getAttribute('data-a');
      if (a === 'open') openApp();
      if (a === 'close' || e.target === o) o.remove();
    });
    document.body.appendChild(o);
  }

  async function launch() {
    if (standalone()) return openApp();

    var ev = await waitForPrompt(1500);
    if (ev) {
      deferred = null;
      try {
        ev.prompt();                                  // native install dialog
        var choice = await ev.userChoice;
        if (choice && choice.outcome === 'accepted') return;   // installed; the app window opens itself
      } catch (err) { /* fall through */ }
      return openApp();                               // dismissed: still let them in
    }

    var ua = navigator.userAgent;
    var ios = /iphone|ipad|ipod/i.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    if (ios) {
      return sheet('Install Freiheit',
        'Tap the <b>Share</b> button in Safari, then <b>Add to Home Screen</b>.');
    }
    // Already installed, or browser has no install prompt (Firefox etc.)
    openApp();
  }

  document.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('a');
    if (!a || !/launch/i.test(a.textContent || '')) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    launch();
  }, true);
})();
