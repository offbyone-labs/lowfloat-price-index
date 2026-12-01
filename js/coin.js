/* CA strip + social links. Reads window.COIN / window.LINKS from config.js. */
(function () {
  "use strict";
  var COIN = window.COIN || {};
  var LINKS = window.LINKS || {};
  var ticker = "$" + String(COIN.ticker || "PIDX").replace(/^\$/, "");
  var ca = typeof COIN.ca === "string" && COIN.ca.trim() ? COIN.ca.trim() : null;
  var isUrl = function (u) { return typeof u === "string" && /^https:\/\//i.test(u); };

  function $(sel) { return document.querySelector(sel); }
  function all(sel) { return Array.prototype.slice.call(document.querySelectorAll(sel)); }

  all('[data-coin="ticker"], [data-coin="ticker-big"]').forEach(function (el) { el.textContent = ticker; });

  var caEl = $('[data-coin="ca"]');
  var copyBtn = $('[data-coin="copy"]');
  var buyBtn = $('[data-coin="buy"]');
  var expBtn = $('[data-coin="explorer"]');

  function disable(el, why) {
    el.setAttribute("aria-disabled", "true");
    el.removeAttribute("href");
    el.title = why;
    el.tabIndex = -1;
  }
  function enableLink(el, url) {
    el.removeAttribute("aria-disabled");
    el.removeAttribute("role");
    el.href = url;
    el.target = "_blank";
    el.rel = "noopener";
    el.removeAttribute("title");
    el.tabIndex = 0;
  }

  if (!ca) {
    caEl.textContent = "launching today on Pons";
    disable(copyBtn, "Available after launch");
    disable(buyBtn, "Available after launch");
    disable(expBtn, "Available after launch");
  } else {
    caEl.textContent = ca;
    caEl.title = ca;
    copyBtn.removeAttribute("aria-disabled");
    copyBtn.removeAttribute("title");
    copyBtn.tabIndex = 0;
    var label = copyBtn.querySelector("span");
    copyBtn.addEventListener("click", function () {
      copyText(ca).then(function (ok) {
        label.textContent = ok ? "Copied" : "Copy failed";
        setTimeout(function () { label.textContent = "Copy CA"; }, 1600);
      });
    });
    if (isUrl(COIN.ponsUrl)) enableLink(buyBtn, COIN.ponsUrl); else disable(buyBtn, "Pons link not set yet");
    if (isUrl(COIN.explorerBase)) enableLink(expBtn, COIN.explorerBase + encodeURIComponent(ca)); else disable(expBtn, "Explorer link not set yet");
  }
  // Disabled controls must not act.
  [copyBtn, buyBtn, expBtn].forEach(function (el) {
    el.addEventListener("click", function (e) { if (el.getAttribute("aria-disabled") === "true") e.preventDefault(); });
  });

  var pons = $('[data-coin="pons-foot"]');
  if (pons && isUrl(COIN.ponsUrl)) pons.href = COIN.ponsUrl;

  // Social links: shown only when set.
  [["nav-gh", LINKS.github], ["foot-gh", LINKS.github], ["nav-x", LINKS.x], ["foot-x", LINKS.x]].forEach(function (p) {
    var el = document.getElementById(p[0]);
    if (el && isUrl(p[1])) { el.href = p[1]; el.target = "_blank"; el.rel = "noopener"; el.hidden = false; }
  });

  function copyText(text) {
    if (navigator.clipboard && window.isSecureContext) {
      return navigator.clipboard.writeText(text).then(function () { return true; }, function () { return legacy(text); });
    }
    return Promise.resolve(legacy(text));
  }
  function legacy(text) {
    try {
      var ta = document.createElement("textarea");
      ta.value = text; ta.setAttribute("readonly", ""); ta.style.position = "fixed"; ta.style.opacity = "0";
      document.body.appendChild(ta); ta.select(); ta.setSelectionRange(0, text.length);
      var ok = document.execCommand("copy"); document.body.removeChild(ta); return ok;
    } catch (e) { return false; }
  }
  window.__copyText = copyText;
})();
