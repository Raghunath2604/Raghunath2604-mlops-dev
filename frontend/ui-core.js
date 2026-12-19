/**
 * mlopsde.me — Shared Console & Interactive Page UI Core (ui-core.js)
 * Provides:
 *  - Global non-white-screen runtime error boundary banner
 *  - Human-readable HTTP & gRPC error translation with copyable request_id
 *  - Non-blocking toast notification stack
 *  - Destructive type-to-confirm modal (replaces native confirm/prompt)
 *  - Client-side inline validators (.onnx/.pt, device name, email, IP/CIDR, URL)
 *  - Double-submit button lock with loading spinner
 *  - Offline / reconnect detection banner with polling pause/resume hooks
 */
(function () {
  'use strict';
  if (window.__MLOPS_UI_CORE_INIT__) return;
  window.__MLOPS_UI_CORE_INIT__ = true;

  var MODEL_EXTS = [
    '.onnx', '.pt', '.pth', '.tflite', '.engine',
    '.hef', '.rknn', '.gguf', '.safetensors', '.mlpackage', '.xml'
  ];

  var HTTP_ERROR_MAP = {
    400: 'Invalid request parameters. Check your inputs and try again.',
    401: 'Your session expired or API key is missing. Sign in again to continue.',
    402: 'Plan device or usage quota reached. Upgrade your plan in Settings -> Billing.',
    403: 'Permission denied. Your workspace role does not allow this action.',
    404: 'The requested device, model, or deployment was not found.',
    409: 'A conflicting record or active operation already exists. Refresh and retry.',
    413: 'Artifact exceeds the maximum upload size limit. Compress or split with bsdiff4.',
    422: 'Validation failed. Review highlighted fields before resubmitting.',
    429: 'Rate limit reached. Wait a moment and retry, or use a dedicated API key.',
    500: 'The control plane encountered an internal error. Retry or check /status.',
    502: 'Control plane gateway received an invalid upstream response. Retry shortly.',
    503: 'Service temporarily unavailable during maintenance or scaling. Retry shortly.',
    504: 'Request timed out waiting for the control plane. Retry or inspect /status.'
  };

  var GRPC_ERROR_MAP = {
    INVALID_ARGUMENT: 'Invalid request argument. Verify input formats and resubmit.',
    UNAUTHENTICATED: 'Authentication required. Sign in again or rotate your API key.',
    PERMISSION_DENIED: 'Permission denied for this workspace or role.',
    NOT_FOUND: 'Requested resource was not found on the control plane.',
    ALREADY_EXISTS: 'Resource already exists. Choose a unique identifier.',
    RESOURCE_EXHAUSTED: 'Quota or rate limit exceeded. Wait briefly or upgrade your tier.',
    FAILED_PRECONDITION: 'Operation precondition failed. Check device online state and baseline.',
    UNAVAILABLE: 'Control plane or edge runtime is temporarily unreachable.',
    DEADLINE_EXCEEDED: 'Operation timed out. Check /status and retry.',
    INTERNAL: 'Unexpected server error occurred. Share the request ID with support.'
  };

  function esc(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function translateError(status, payload, requestId) {
    var data = (payload && typeof payload === 'object') ? payload : {};
    var reqId = requestId || data.request_id || data.trace_id || '';
    var code = String(data.code || data.grpc_code || '').toUpperCase();
    var rawMsg = typeof payload === 'string' ? payload : (data.error || data.message || '');
    var message =
      (code && GRPC_ERROR_MAP[code]) ||
      (status && HTTP_ERROR_MAP[status]) ||
      rawMsg ||
      'Unable to complete request. Check connectivity and try again.';
    if (rawMsg && rawMsg.length > 0 && rawMsg.length <= 180 && rawMsg !== 'Request failed' && rawMsg !== message) {
      if (status && status < 500 && !code) {
        message = rawMsg;
      }
    }
    return {
      status: status || 0,
      code: code || (status ? 'HTTP_' + status : 'NETWORK_ERROR'),
      message: message,
      requestId: reqId
    };
  }

  function ensureToastStack() {
    var stack = document.getElementById('mlops-toast-stack');
    if (!stack && document.body) {
      stack = document.createElement('div');
      stack.id = 'mlops-toast-stack';
      stack.className = 'mlops-toast-stack';
      stack.setAttribute('aria-live', 'polite');
      document.body.appendChild(stack);
    }
    return stack;
  }

  function toast(msg, type, opts) {
    var norm = type === 'success' ? 'ok'
      : (type === 'warning' || type === 'warn') ? 'warn'
      : (type === 'error' || type === 'danger' || type === 'err') ? 'err'
      : (type === 'info') ? 'info' : 'ok';
    var stack = ensureToastStack();
    if (!stack) return;
    var el = document.createElement('div');
    el.className = 'mlops-toast mlops-toast-' + norm;
    var iconTxt = norm === 'ok' ? 'OK' : norm === 'warn' ? '!' : norm === 'info' ? 'i' : 'X';
    var reqId = (opts && opts.requestId) || '';
    var reqHtml = reqId
      ? ' <button type="button" class="mlops-toast-req" data-copy-req="' + esc(reqId) + '">ID: ' + esc(reqId) + '</button>'
      : '';
    el.innerHTML =
      '<span class="mlops-toast-badge">' + iconTxt + '</span>' +
      '<span class="mlops-toast-text">' + esc(msg) + reqHtml + '</span>' +
      '<button type="button" class="mlops-toast-close" aria-label="Dismiss">&times;</button>';
    var dismiss = function () {
      el.classList.remove('show');
      setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 200);
    };
    el.querySelector('.mlops-toast-close').addEventListener('click', dismiss);
    var copyBtn = el.querySelector('[data-copy-req]');
    if (copyBtn) {
      copyBtn.addEventListener('click', function () {
        copyText(reqId, 'Copied request ID ' + reqId);
      });
    }
    stack.appendChild(el);
    requestAnimationFrame(function () { el.classList.add('show'); });
    var duration = (opts && opts.durationMs) || (norm === 'err' ? 5200 : 3400);
    setTimeout(dismiss, duration);
  }

  function copyText(text, successMsg) {
    var val = String(text == null ? '' : text);
    if (!val) return Promise.resolve(false);
    var done = function () {
      toast(successMsg || 'Copied to clipboard', 'ok');
      return true;
    };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(val).then(done).catch(function () {
        return fallbackCopy(val) ? done() : false;
      });
    }
    return Promise.resolve(fallbackCopy(val) ? done() : false);
  }

  function fallbackCopy(val) {
    try {
      var ta = document.createElement('textarea');
      ta.value = val;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      var ok = document.execCommand('copy');
      document.body.removeChild(ta);
      return ok;
    } catch (_) {
      return false;
    }
  }

  function renderErrorBanner(targetEl, errObj) {
    if (!targetEl) return;
    var info = (errObj && errObj.message && errObj.code)
      ? errObj
      : translateError(errObj && errObj.status, errObj, errObj && errObj.requestId);
    targetEl.classList.add('mlops-error-banner', 'show');
    targetEl.style.display = 'flex';
    var reqHtml = info.requestId
      ? '<button type="button" class="mlops-req-chip" data-req="' + esc(info.requestId) + '">Copy request ID: ' + esc(info.requestId) + '</button>'
      : '';
    targetEl.innerHTML =
      '<div class="mlops-error-banner-body">' +
      '<strong>' + esc(info.code) + '</strong> ' + esc(info.message) +
      '</div>' + reqHtml;
    var btn = targetEl.querySelector('[data-req]');
    if (btn) {
      btn.addEventListener('click', function () {
        copyText(info.requestId, 'Copied request ID: ' + info.requestId);
      });
    }
  }

  // Destructive type-to-confirm modal
  function confirmDestructive(opts) {
    opts = opts || {};
    var title = opts.title || 'Confirm destructive action';
    var description = opts.description || 'This action cannot be undone.';
    var confirmValue = String(opts.confirmValue || 'CONFIRM');
    var confirmLabel = opts.confirmLabel || 'Confirm & Proceed';
    var hintLabel = opts.hintLabel || 'Type';

    return new Promise(function (resolve) {
      var existing = document.getElementById('mlops-confirm-backdrop');
      if (existing && existing.parentNode) existing.parentNode.removeChild(existing);

      var backdrop = document.createElement('div');
      backdrop.id = 'mlops-confirm-backdrop';
      backdrop.className = 'mlops-confirm-backdrop';
      backdrop.setAttribute('role', 'dialog');
      backdrop.setAttribute('aria-modal', 'true');
      backdrop.setAttribute('aria-labelledby', 'mlops-confirm-title');

      backdrop.innerHTML =
        '<div class="mlops-confirm-card">' +
          '<div class="mlops-confirm-eyebrow">DESTRUCTIVE ACTION GUARD</div>' +
          '<h3 id="mlops-confirm-title" class="mlops-confirm-title">' + esc(title) + '</h3>' +
          '<p class="mlops-confirm-desc">' + esc(description) + '</p>' +
          '<label class="mlops-confirm-label" for="mlops-confirm-input">' +
            esc(hintLabel) + ' <code>' + esc(confirmValue) + '</code> to unlock:' +
          '</label>' +
          '<input id="mlops-confirm-input" class="mlops-confirm-input" type="text" autocomplete="off" spellcheck="false" placeholder="' + esc(confirmValue) + '" />' +
          '<div class="mlops-confirm-actions">' +
            '<button type="button" class="mlops-btn-cancel" id="mlops-confirm-cancel">Cancel</button>' +
            '<button type="button" class="mlops-btn-danger" id="mlops-confirm-ok" disabled>' + esc(confirmLabel) + '</button>' +
          '</div>' +
        '</div>';

      document.body.appendChild(backdrop);

      var inp = backdrop.querySelector('#mlops-confirm-input');
      var okBtn = backdrop.querySelector('#mlops-confirm-ok');
      var cancelBtn = backdrop.querySelector('#mlops-confirm-cancel');
      var settled = false;

      function finish(val) {
        if (settled) return;
        settled = true;
        document.removeEventListener('keydown', onKey);
        if (backdrop.parentNode) backdrop.parentNode.removeChild(backdrop);
        if (prevFocus && typeof prevFocus.focus === 'function') {
          try { prevFocus.focus(); } catch (_) {}
        }
        resolve(val);
      }

      var prevFocus = document.activeElement;
      function onKey(e) {
        if (e.key === 'Escape') { e.preventDefault(); finish(false); return; }
        if (e.key === 'Enter' && !okBtn.disabled) { e.preventDefault(); finish(true); return; }
        if (e.key === 'Tab') {
          var focusables = [inp, cancelBtn, okBtn].filter(function (el) { return !el.disabled; });
          var first = focusables[0];
          var last = focusables[focusables.length - 1];
          if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
          else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
        }
      }

      inp.addEventListener('input', function () {
        okBtn.disabled = inp.value.trim() !== confirmValue;
      });
      cancelBtn.addEventListener('click', function () { finish(false); });
      okBtn.addEventListener('click', function () { finish(true); });
      backdrop.addEventListener('click', function (e) {
        if (e.target === backdrop) finish(false);
      });
      document.addEventListener('keydown', onKey);
      setTimeout(function () { inp.focus(); }, 20);
    });
  }

  // Client-side validators
  var validate = {
    email: function (v) {
      var s = String(v || '').trim();
      if (!s) return 'Email address is required.';
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(s)) return 'Enter a valid email address (for example: ops@company.com).';
      return '';
    },
    deviceName: function (v) {
      var s = String(v || '').trim();
      if (!s) return 'Device name is required.';
      if (s.length < 2 || s.length > 64) return 'Device name must be 2 to 64 characters.';
      if (!/^[a-zA-Z0-9][a-zA-Z0-9._\-\s]{0,62}[a-zA-Z0-9]$/.test(s)) {
        return 'Use letters, numbers, spaces, dots, hyphens, or underscores only.';
      }
      return '';
    },
    modelFilename: function (name) {
      var s = String(name || '').trim().toLowerCase();
      if (!s) return 'Select a model artifact file.';
      var ok = MODEL_EXTS.some(function (ext) { return s.endsWith(ext); });
      if (!ok) {
        return 'Unsupported model format. Allowed: ' + MODEL_EXTS.join(', ');
      }
      return '';
    },
    ipOrCidr: function (v) {
      var s = String(v || '').trim();
      if (!s) return 'IP address or CIDR range is required.';
      var m = s.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})(?:\/(\d{1,2}))?$/);
      if (!m) return 'Enter a valid IPv4 address or CIDR block (for example: 10.0.0.0/24).';
      for (var i = 1; i <= 4; i++) {
        if (parseInt(m[i], 10) > 255) return 'Each IPv4 octet must be between 0 and 255.';
      }
      if (m[5] !== undefined && parseInt(m[5], 10) > 32) return 'CIDR prefix must be between /0 and /32.';
      return '';
    },
    webhookUrl: function (v) {
      var s = String(v || '').trim();
      if (!s) return 'Webhook URL is required.';
      try {
        var u = new URL(s);
        if (u.protocol !== 'https:' && u.protocol !== 'http:') return 'Webhook URL must use https:// (recommended) or http://.';
        if (/^(localhost|127\.0\.0\.1|0\.0\.0\.0|169\.254\.)/i.test(u.hostname)) {
          return 'Private loopback or metadata endpoints are blocked for SSRF protection.';
        }
        return '';
      } catch (_) {
        return 'Enter a valid HTTPS webhook endpoint URL.';
      }
    }
  };

  // Double-submit lock helper
  async function withButtonLock(btn, fn, busyText) {
    if (btn && btn.dataset && btn.dataset.mlopsBusy === '1') return;
    var origHtml = btn ? btn.innerHTML : '';
    var origDisabled = btn ? btn.disabled : false;
    if (btn) {
      btn.dataset.mlopsBusy = '1';
      btn.disabled = true;
      btn.innerHTML = '<span class="mlops-spinner" aria-hidden="true"></span><span>' + esc(busyText || 'Working...') + '</span>';
    }
    try {
      return await fn();
    } finally {
      if (btn) {
        delete btn.dataset.mlopsBusy;
        btn.disabled = origDisabled;
        btn.innerHTML = origHtml;
      }
    }
  }

  // Offline / reconnect banner
  var offlineState = (typeof navigator !== 'undefined' && navigator.onLine === false);
  var offlineListeners = [];
  var failStreak = 0;

  function ensureOfflineBanner() {
    var b = document.getElementById('mlops-offline-banner');
    if (!b && document.body) {
      b = document.createElement('div');
      b.id = 'mlops-offline-banner';
      b.className = 'mlops-offline-banner';
      b.setAttribute('role', 'status');
      b.innerHTML =
        '<span class="mlops-offline-dot" aria-hidden="true"></span>' +
        '<span>Connection lost &mdash; live polling is paused. Reconnecting automatically when network returns.</span>' +
        '<button type="button" class="mlops-offline-retry" id="mlops-offline-retry">Retry now</button>';
      document.body.appendChild(b);
      b.querySelector('#mlops-offline-retry').addEventListener('click', function () {
        if (navigator.onLine !== false) {
          setOffline(false, true);
        } else {
          toast('Still offline. Check your network connection.', 'warn');
        }
      });
    }
    return b;
  }

  function setOffline(isOff, forceNotify) {
    var changed = offlineState !== isOff;
    offlineState = isOff;
    if (!isOff) failStreak = 0;
    var b = ensureOfflineBanner();
    if (b) b.classList.toggle('show', isOff);
    if (changed || forceNotify) {
      if (changed && !isOff) {
        toast('Back online — resuming live telemetry polling.', 'ok');
      }
      offlineListeners.forEach(function (fn) {
        try { fn(isOff); } catch (_) {}
      });
    }
  }

  window.addEventListener('offline', function () { setOffline(true); });
  window.addEventListener('online', function () { setOffline(false); });

  function reportNetworkResult(ok) {
    if (ok) {
      if (offlineState || failStreak > 0) setOffline(false);
    } else {
      failStreak += 1;
      if (navigator.onLine === false || failStreak >= 3) {
        setOffline(true);
      }
    }
  }

  // Global non-destructive error boundary banner (prevents silent white screens)
  function showRuntimeBoundaryBanner(errMsg) {
    if (!document.body) return;
    var existing = document.getElementById('mlops-runtime-boundary');
    if (existing) {
      existing.querySelector('.mlops-rb-detail').textContent = errMsg;
      return;
    }
    var banner = document.createElement('div');
    banner.id = 'mlops-runtime-boundary';
    banner.className = 'mlops-error-boundary-bar';
    banner.setAttribute('role', 'alert');
    banner.innerHTML =
      '<div>' +
        '<strong>Interface safeguard caught a widget error.</strong> ' +
        '<span class="mlops-rb-detail">' + esc(errMsg) + '</span>' +
      '</div>' +
      '<div style="display:flex;gap:8px;flex-shrink:0;">' +
        '<button type="button" class="mlops-req-chip" id="mlops-rb-reload">Reload</button>' +
        '<button type="button" class="mlops-req-chip" id="mlops-rb-dismiss">Dismiss</button>' +
      '</div>';
    document.body.appendChild(banner);
    banner.querySelector('#mlops-rb-reload').addEventListener('click', function () { window.location.reload(); });
    banner.querySelector('#mlops-rb-dismiss').addEventListener('click', function () { banner.remove(); });
  }

  window.addEventListener('error', function (ev) {
    // Ignore benign cross-origin / script / ResizeObserver / media abort noise
    var msg = (ev && ev.message) || '';
    if (!msg || /ResizeObserver|Script error\.|AbortError/i.test(msg)) return;
    if (ev.target && ev.target !== window && ev.target.tagName) return;
    showRuntimeBoundaryBanner(msg.slice(0, 140));
  });

  window.addEventListener('unhandledrejection', function (ev) {
    var reason = ev && ev.reason;
    var msg = (reason && reason.message) ? String(reason.message) : '';
    if (!msg || /AbortError|ResizeObserver|Failed to fetch/i.test(msg)) return;
    if (reason && reason.name === 'AbortError') return;
    showRuntimeBoundaryBanner(msg.slice(0, 140));
  });

  window.addEventListener('DOMContentLoaded', function () {
    if (offlineState) setOffline(true);
  });

  // Shared Console SWR Cache + In-Flight Deduplication + AbortController Timeouts
  var _swrCache = new Map();
  var _swrInflight = new Map();

  function invalidateCache(prefix) {
    if (!prefix) {
      _swrCache.clear();
      return;
    }
    Array.from(_swrCache.keys()).forEach(function (k) {
      if (k.indexOf(prefix) !== -1) _swrCache.delete(k);
    });
  }

  function getCsrfToken() {
    try {
      var m = document.cookie.match(/(?:^|;\s*)mlops_csrf=([^;]+)/);
      return m ? decodeURIComponent(m[1]) : '';
    } catch (_) {
      return '';
    }
  }

  async function swrFetch(url, options) {
    var opts = options || {};
    var method = String(opts.method || 'GET').toUpperCase();
    var staleTimeMs = typeof opts.staleTimeMs === 'number' ? opts.staleTimeMs : 5000;
    var timeoutMs = typeof opts.timeoutMs === 'number' ? opts.timeoutMs : 12000;
    var isGet = method === 'GET' && !opts.body;
    if (!isGet) {
      var csrfTok = getCsrfToken();
      if (csrfTok) {
        opts = Object.assign({}, opts);
        var hdrObj = (opts.headers && !(typeof Headers !== 'undefined' && opts.headers instanceof Headers))
          ? Object.assign({}, opts.headers)
          : {};
        if (typeof Headers !== 'undefined' && opts.headers instanceof Headers) {
          opts.headers.forEach(function (v, k) { hdrObj[k] = v; });
        }
        if (!hdrObj['X-CSRF-Token'] && !hdrObj['x-csrf-token']) {
          hdrObj['X-CSRF-Token'] = csrfTok;
        }
        opts.headers = hdrObj;
      }
    }
    var authHdr = '';
    if (opts.headers) {
      if (typeof Headers !== 'undefined' && opts.headers instanceof Headers) {
        authHdr = opts.headers.get('Authorization') || opts.headers.get('authorization') || '';
      } else if (typeof opts.headers === 'object') {
        authHdr = opts.headers.Authorization || opts.headers.authorization || '';
      }
    }
    var cacheKey = String(opts.cacheKey || ((authHdr ? authHdr.slice(-12) + ':' : '') + url));

    if (!isGet) {
      invalidateCache(opts.invalidatePrefix || '');
    } else if (staleTimeMs > 0) {
      var hit = _swrCache.get(cacheKey);
      if (hit && (Date.now() - hit.ts) < staleTimeMs) {
        return typeof hit.responseFactory === 'function' ? hit.responseFactory() : hit.data;
      }
      if (_swrInflight.has(cacheKey)) {
        var inflight = await _swrInflight.get(cacheKey);
        return typeof inflight.clone === 'function' ? inflight.clone() : inflight;
      }
    }

    var run = (async function () {
      var ctrl = !opts.signal && typeof AbortController !== 'undefined' ? new AbortController() : null;
      var tid = ctrl ? setTimeout(function () { ctrl.abort(); }, timeoutMs) : null;
      try {
        var fetchOpts = Object.assign({}, opts);
        delete fetchOpts.staleTimeMs;
        delete fetchOpts.timeoutMs;
        delete fetchOpts.cacheKey;
        delete fetchOpts.invalidatePrefix;
        if (!fetchOpts.signal && ctrl) fetchOpts.signal = ctrl.signal;
        var res = await fetch(url, fetchOpts);
        reportNetworkResult(res.status < 502);
        if (isGet && res.ok && staleTimeMs > 0) {
          var statusCode = res.status;
          var isNullBody = statusCode === 204 || statusCode === 205 || statusCode === 304;
          var bodyText = isNullBody ? null : await res.clone().text().catch(function () { return ''; });
          var hdrs = {};
          res.headers.forEach(function (v, k) {
            var lk = String(k || '').toLowerCase();
            if (lk === 'content-encoding' || lk === 'content-length' || lk === 'transfer-encoding') return;
            hdrs[k] = v;
          });
          _swrCache.set(cacheKey, {
            ts: Date.now(),
            data: null,
            responseFactory: function () {
              return new Response(isNullBody ? null : bodyText, { status: statusCode, headers: hdrs });
            }
          });
        }
        return res;
      } catch (err) {
        if (err && err.name !== 'AbortError') reportNetworkResult(false);
        throw err;
      } finally {
        if (tid) clearTimeout(tid);
        if (isGet) _swrInflight.delete(cacheKey);
      }
    })();

    if (isGet && staleTimeMs > 0) _swrInflight.set(cacheKey, run);
    var result = await run;
    return isGet && typeof result.clone === 'function' ? result.clone() : result;
  }

  window.mlopsUI = {
    MODEL_EXTS: MODEL_EXTS,
    translateError: translateError,
    renderErrorBanner: renderErrorBanner,
    toast: toast,
    copyText: copyText,
    confirmDestructive: confirmDestructive,
    validate: validate,
    withButtonLock: withButtonLock,
    swrFetch: swrFetch,
    invalidateCache: invalidateCache,
    getCsrfToken: getCsrfToken,
    isOffline: function () { return offlineState; },
    onOfflineChange: function (cb) {
      if (typeof cb === 'function') offlineListeners.push(cb);
    },
    reportNetworkResult: reportNetworkResult,
    setOffline: setOffline
  };
  window.mlopsToast = toast;
  window.mlopsConfirmDestructive = confirmDestructive;
})();
