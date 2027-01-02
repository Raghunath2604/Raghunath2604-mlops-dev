/* mlopsde.me privacy-first product analytics & UTM attribution (zero render-blocking).
 * Tracks funnel: landing_view -> install_copied -> signup -> first_node_connected -> first_deploy
 * Dispatches to Plausible / PostHog (when configured on window.MLOPS_ANALYTICS_CONFIG)
 * and Google Analytics 4 only after explicit cookie consent.
 */
(function () {
  var UTM_KEY = 'mlops_utm';
  var UTM_PARAMS = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content', 'ref'];

  function captureUTM() {
    try {
      var params = new URLSearchParams(window.location.search || '');
      var found = {};
      var hasAny = false;
      UTM_PARAMS.forEach(function (k) {
        var v = params.get(k);
        if (v) {
          found[k] = v.slice(0, 120);
          hasAny = true;
        }
      });
      if (hasAny) {
        found.landing_path = window.location.pathname;
        found.captured_at = new Date().toISOString();
        window.sessionStorage.setItem(UTM_KEY, JSON.stringify(found));
      }
    } catch (_) {}
  }

  function getUTM() {
    try {
      var raw = window.sessionStorage.getItem(UTM_KEY);
      return raw ? JSON.parse(raw) : {};
    } catch (_) {
      return {};
    }
  }

  function hasConsent() {
    try {
      return window.localStorage.getItem('cookie_consent') === 'accepted';
    } catch (_) {
      return false;
    }
  }

  function track(eventName, props) {
    if (!eventName) return;
    var payload = Object.assign({ path: window.location.pathname }, getUTM(), props || {});
    try {
      if (typeof window.plausible === 'function') {
        window.plausible(eventName, { props: payload });
      }
    } catch (_) {}
    try {
      if (window.posthog && typeof window.posthog.capture === 'function') {
        window.posthog.capture(eventName, payload);
      }
    } catch (_) {}
    try {
      if (hasConsent() && typeof window.gtag === 'function') {
        window.gtag('event', eventName, payload);
      }
    } catch (_) {}
  }

  function hasDeclinedOrDNT() {
    try {
      if (window.localStorage.getItem('cookie_consent') === 'declined') return true;
      if (navigator.doNotTrack === '1' || window.doNotTrack === '1') return true;
    } catch (_) {}
    return false;
  }

  function sanitizeUrlForTelemetry(rawUrl) {
    try {
      var u = new URL(String(rawUrl || ''), window.location.origin);
      ['token', 'invite', 'code', 'otp', 'email', 'key', 'api_key', 'state', 'mfa_challenge_token', 'reset'].forEach(function (k) {
        if (u.searchParams.has(k)) u.searchParams.set(k, '[redacted]');
      });
      return u.origin + u.pathname + (u.search ? u.search : '');
    } catch (_) {
      return String(rawUrl || '').split('?')[0].slice(0, 200);
    }
  }

  function resetCookieConsent() {
    try { window.localStorage.removeItem('cookie_consent'); } catch (_) {}
    var existing = document.getElementById('cookie-banner');
    if (existing) existing.remove();
    ensureCookieBanner();
  }

  function initProviders() {
    var cfg = window.MLOPS_ANALYTICS_CONFIG || {};
    if (cfg.plausibleDomain && !window.plausible) {
      var ps = document.createElement('script');
      ps.defer = true;
      ps.setAttribute('data-domain', cfg.plausibleDomain);
      ps.src = cfg.plausibleSrc || 'https://plausible.io/js/script.tagged-events.js';
      document.head.appendChild(ps);
    }
    if (cfg.posthogKey && hasConsent() && !window.posthog) {
      window.posthog = {
        _q: [],
        capture: function (ev, p) { this._q.push(['capture', ev, p]); },
      };
      var host = (cfg.posthogHost || 'https://us.i.posthog.com').replace(/\/$/, '');
      window.fetch && window.fetch(host + '/capture/', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          api_key: cfg.posthogKey,
          event: 'landing_view',
          distinct_id: 'anon_' + (getUTM().utm_source || 'direct'),
          properties: Object.assign({ $current_url: window.location.href }, getUTM()),
        }),
        keepalive: true,
      }).catch(function () {});
    }
  }

  function ensureCookieBanner(forceShow) {
    if (document.getElementById('cookie-banner')) return;
    if (!forceShow) {
      try {
        if (window.localStorage.getItem('cookie_consent')) return;
      } catch (_) {
        return;
      }
    }
    var b = document.createElement('div');
    b.id = 'cookie-banner';
    b.setAttribute('role', 'dialog');
    b.setAttribute('aria-label', 'Cookie consent');
    b.style.cssText = 'position:fixed;bottom:12px;left:12px;z-index:9000;max-width:calc(100vw - 24px);background:#14171C;border:1px solid rgba(255,255,255,0.16);border-radius:9999px;padding:4px 5px 4px 12px;display:flex;align-items:center;gap:8px;flex-wrap:nowrap;color:#E5E7EB;font-family:Inter,system-ui,sans-serif;font-size:11px;line-height:1.2;white-space:nowrap;box-shadow:0 8px 24px rgba(0,0,0,0.28);';
    b.innerHTML =
      '<span>Privacy-first analytics · <a href="/privacy" style="color:#FD562A;text-decoration:underline;text-underline-offset:2px;display:inline-flex;align-items:center;min-height:24px;">Policy</a></span>' +
      '<span style="display:inline-flex;align-items:center;gap:4px;flex-shrink:0;">' +
      '<button type="button" id="mlops-cb-accept" class="seg-inline" style="background:#D93D16;color:#FFFFFF;border:none;border-radius:9999px;padding:4px 10px;min-height:24px;font-size:10.5px;font-weight:700;line-height:1;cursor:pointer;">OK</button>' +
      '<button type="button" id="mlops-cb-decline" class="seg-inline" style="background:transparent;color:#D1D5DB;border:1px solid rgba(255,255,255,0.25);border-radius:9999px;padding:4px 9px;min-height:24px;font-size:10.5px;font-weight:500;line-height:1;cursor:pointer;">No</button>' +
      '</span>';
    document.body.appendChild(b);
    document.getElementById('mlops-cb-accept').onclick = function () {
      try { window.localStorage.setItem('cookie_consent', 'accepted'); } catch (_) {}
      b.remove();
      try { window.dispatchEvent(new Event('mlops:consent-accepted')); } catch (_) {}
      if (typeof window.gtag === 'function') window.gtag('consent', 'update', { analytics_storage: 'granted' });
      track('landing_view', { consent: 'accepted' });
    };
    document.getElementById('mlops-cb-decline').onclick = function () {
      try { window.localStorage.setItem('cookie_consent', 'declined'); } catch (_) {}
      b.remove();
    };
  }

  captureUTM();
  window.mlopsAnalytics = {
    track: track,
    getUTM: getUTM,
    hasConsent: hasConsent,
    resetCookieConsent: resetCookieConsent,
    funnel: {
      landingView: function () { track('landing_view'); },
      installCopied: function (cmd) { track('install_copied', { command: String(cmd || '').slice(0, 60) }); },
      signup: function (method) { track('signup', { method: method || 'email' }); },
      firstNodeConnected: function (hw) { track('first_node_connected', { hw_class: hw || 'unknown' }); },
      firstDeploy: function (model) { track('first_deploy', { model: model || 'unknown' }); },
    },
  };

  function initErrorTracking() {
    if (hasDeclinedOrDNT()) return;
    var dsn = window.MLOPS_SENTRY_DSN || 'https://13b6c2f4a266a52b52d3b1de69641bf2@o4512635448459264.ingest.de.sentry.io/4512635467726928';
    if (!dsn || window.__mlopsErrBound) return;
    window.__mlopsErrBound = true;
    var release = window.MLOPS_RELEASE || '0.8.1';
    function report(kind, message, stack) {
      if (hasDeclinedOrDNT()) return;
      try {
        var m = String(dsn).match(/^https?:\/\/([^@]+)@([^/]+)\/(\d+)/);
        if (!m) return;
        var envelopeUrl = 'https://' + m[2] + '/api/' + m[3] + '/store/?sentry_key=' + encodeURIComponent(m[1]) + '&sentry_version=7';
        fetch(envelopeUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            platform: 'javascript',
            release: release,
            logger: 'mlops-browser',
            message: kind + ': ' + String(message || '').slice(0, 300),
            extra: { url: sanitizeUrlForTelemetry(window.location.href), stack: String(stack || '').slice(0, 1000) },
          }),
          keepalive: true,
        }).catch(function () {});
      } catch (_) {}
    }
    window.addEventListener('error', function (ev) { report('error', ev.message, ev.error && ev.error.stack); });
    window.addEventListener('unhandledrejection', function (ev) { report('unhandledrejection', ev.reason && (ev.reason.message || ev.reason), ev.reason && ev.reason.stack); });
  }

  function boot() {
    initProviders();
    initErrorTracking();
    track('landing_view');
    // Defer cookie banner until first interaction or post-load idle so it never becomes the mobile LCP element
    var bannerShown = false;
    function showBannerOnce() {
      if (bannerShown) return;
      bannerShown = true;
      ['pointerdown', 'scroll', 'keydown', 'touchstart'].forEach(function (ev) {
        window.removeEventListener(ev, showBannerOnce);
      });
      ensureCookieBanner();
    }
    ['pointerdown', 'scroll', 'keydown', 'touchstart'].forEach(function (ev) {
      window.addEventListener(ev, showBannerOnce, { once: true, passive: true });
    });
    if (document.readyState === 'complete') {
      setTimeout(showBannerOnce, 5000);
    } else {
      window.addEventListener('load', function () { setTimeout(showBannerOnce, 5000); }, { once: true });
    }
    document.addEventListener('click', function (ev) {
      var btn = ev.target && ev.target.closest ? ev.target.closest('.code-copy, [data-track="install_copied"]') : null;
      if (btn) {
        var wrap = btn.closest('.code-wrap');
        var txt = wrap && wrap.querySelector('.code-body') ? wrap.querySelector('.code-body').innerText : (btn.getAttribute('data-cmd') || '');
        if (/install\.sh|pip install mlops-dev|mlops /.test(txt)) {
          window.mlopsAnalytics.funnel.installCopied(txt.trim().slice(0, 60));
        }
      }
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot, { once: true });
  } else {
    boot();
  }
})();
