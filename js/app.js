/* Lowfloat Labs — AI Model Price Index
 * Everything on the page is computed from data/prices.json. No hard-coded prices here. */
(function () {
  "use strict";

  var MAX_PICK = 4;
  var DAYS_PER_MONTH = 30;
  var DEFAULT_PICKS = ["claude-sonnet-5-5", "gpt-6.2-sol", "gemini-4-hydrogen", "deepseek-flash"];
  var SAMPLE = { req: 10000, inTok: 2000, outTok: 500 };

  var state = {
    data: null,
    models: [],
    byId: {},
    sort: { key: "blend", dir: "asc" },
    q: "",
    providers: new Set(),
    verifiedOnly: false,
    minCtx: 0,
    picked: [],
    mode: "req",
    req: 10000, inTok: 2000, outTok: 500,
    tin: 20000000, tout: 5000000,
    cache: 0
  };

  /* ---------- helpers ---------- */
  function $(id) { return document.getElementById(id); }
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function fmtPrice(p) {
    if (p == null) return "—";
    var s = Number(p).toFixed(4).replace(/0+$/, "");
    var dec = (s.split(".")[1] || "").length;
    if (dec < 2) s = Number(p).toFixed(2);
    return "$" + s;
  }
  function fmtUSD(n) {
    if (!isFinite(n)) return "—";
    if (n === 0) return "$0.00";
    if (n >= 1000) return "$" + Math.round(n).toLocaleString("en-US");
    if (n >= 0.01) return "$" + n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    return fmtPer(n);
  }
  /* Per-request costs: keep 3 significant figures below $1 so small differences stay visible. */
  function fmtPer(n) {
    if (!isFinite(n)) return "—";
    if (n >= 1 || n === 0) return fmtUSD(n);
    if (n < 0.000001) return "<$0.000001";
    var s = Number(n.toPrecision(3)).toFixed(Math.min(8, 2 - Math.floor(Math.log10(n)))).replace(/0+$/, "");
    if ((s.split(".")[1] || "").length < 2) s = Number(s).toFixed(2);
    return "$" + s;
  }
  function fmtCtx(n) {
    if (!n) return "—";
    if (n >= 1e6) return String(Math.round(n / 1e4) / 100) + "M";
    if (n >= 1000) return Math.round(n / 1000) + "K";
    return String(n);
  }
  function fmtInt(n) { return Math.round(n).toLocaleString("en-US"); }
  function fmtThreshold(from) {
    // `from` = first prompt size billed at the higher rate.
    return (from - 1) % 1000 === 0 ? ">" + fmtCtx(from - 1) : "≥" + fmtCtx(from);
  }
  function host(u) { try { return new URL(u).hostname.replace(/^www\./, ""); } catch (e) { return "source"; } }
  function provName(m) { return state.data.providers[m.provider] ? state.data.providers[m.provider].name : m.provider; }
  function num(v, fallback) { var n = Number(v); return isFinite(n) && n >= 0 ? n : fallback; }

  /* Rates for a given prompt size (tokens per request). null prompt = unknown -> base tier. */
  function rates(m, prompt) {
    var useLong = !!(m.long && prompt != null && prompt >= m.long.from);
    var src = useLong ? m.long : m;
    var cached = src.cached_input != null ? src.cached_input : null;
    return { input: src.input, cached: cached, output: src.output, long: useLong };
  }
  /* Cost in USD for `inTok` input + `outTok` output tokens. */
  function cost(m, inTok, outTok, prompt, cacheShare) {
    var r = rates(m, prompt);
    var share = r.cached != null ? cacheShare : 0;
    var c = (inTok * (1 - share) * r.input + inTok * share * r.cached + outTok * r.output) / 1e6;
    return { usd: c, long: r.long, cacheApplied: r.cached != null };
  }

  /* ---------- UTC clock + DeepSeek window (real, from the clock) ---------- */
  function deepseekPeak(d) {
    var day = d.getUTCDay(), h = d.getUTCHours();
    if (day === 0 || day === 6) return false;
    return (h >= 1 && h < 4) || (h >= 6 && h < 10);
  }
  function tick() {
    var d = new Date();
    $("utc-clock").textContent = d.toISOString().slice(11, 19);
    var dz = $("dz-peak");
    if (state.data && state.byId["deepseek-flash"]) {
      dz.hidden = false;
      dz.innerHTML = "DeepSeek price window now: <b>" + (deepseekPeak(d) ? "PEAK" : "OFF-PEAK") + "</b>";
      dz.title = "From DeepSeek's published UTC peak hours. Chinese public holidays (always off-peak) are not detected.";
    }
  }

  /* ---------- table ---------- */
  function sortVal(m, key) {
    switch (key) {
      case "model": return m.model.toLowerCase();
      case "provider": return provName(m).toLowerCase() + " " + m.model.toLowerCase();
      case "cached": return m.cached_input;
      case "status": return m.status === "VERIFIED" ? 0 : 1;
      default: return m[key];
    }
  }
  function visible() {
    var q = state.q.trim().toLowerCase();
    var rows = state.models.filter(function (m) {
      if (state.providers.size && !state.providers.has(m.provider)) return false;
      if (state.verifiedOnly && m.status !== "VERIFIED") return false;
      if (state.minCtx && (m.context || 0) < state.minCtx) return false;
      if (q && (m.model + " " + provName(m) + " " + m.id).toLowerCase().indexOf(q) === -1) return false;
      return true;
    });
    var k = state.sort.key, dir = state.sort.dir === "asc" ? 1 : -1;
    rows.sort(function (a, b) {
      var va = sortVal(a, k), vb = sortVal(b, k);
      if (va == null && vb == null) return 0;
      if (va == null) return 1;      // missing values always last
      if (vb == null) return -1;
      if (va < vb) return -1 * dir;
      if (va > vb) return 1 * dir;
      return a.blend - b.blend;
    });
    return rows;
  }
  function tierLine(m, field) {
    if (!m.long) return "";
    return '<span class="tier">' + esc(fmtThreshold(m.long.from)) + ": " + fmtPrice(m.long[field]) + "</span>";
  }
  function renderTable() {
    var rows = visible();
    var body = $("price-body");
    if (!rows.length) {
      body.innerHTML = '<tr><td colspan="9" class="empty">No models match these filters. <button class="btn small ghost" type="button" id="clear-filters">Clear filters</button></td></tr>';
      $("clear-filters").addEventListener("click", clearFilters);
    } else {
      body.innerHTML = rows.map(function (m) {
        var picked = state.picked.indexOf(m.id) !== -1;
        var star = m.long ? "*" : "";
        var notes = (m.notes || []).length ? '<div class="m-notes">' + m.notes.map(esc).join(" ") + "</div>" : "";
        return '<tr data-id="' + esc(m.id) + '"' + (picked ? ' class="picked"' : "") + ">" +
          '<td class="cell-model"><div><span class="m-name">' + esc(m.model) + '</span><span class="m-prov">' + esc(provName(m)) + "</span>" + notes + "</div></td>" +
          '<td class="num" data-label="Input / 1M">' + fmtPrice(m.input) + star + tierLine(m, "input") + "</td>" +
          '<td class="num" data-label="Cached in / 1M">' + fmtPrice(m.cached_input) + "</td>" +
          '<td class="num" data-label="Output / 1M">' + fmtPrice(m.output) + star + tierLine(m, "output") + "</td>" +
          '<td class="num" data-label="Blend 3:1">' + fmtPrice(m.blend) + "</td>" +
          '<td class="num" data-label="Context">' + fmtCtx(m.context) + "</td>" +
          '<td class="cell-status" data-label="Status"><span class="badge ' + (m.status === "VERIFIED" ? "ok" : "unv") + '">' + esc(m.status) + "</span></td>" +
          '<td class="cell-src" data-label="Source"><a class="src" href="' + esc(m.source_url) + '" target="_blank" rel="noopener" title="Checked ' + esc(m.checked) + '">' + esc(host(m.source_url)) + ' <svg class="i" style="width:12px;height:12px;vertical-align:-1px"><use href="#i-ext"/></svg></a></td>' +
          '<td class="cell-add"><button type="button" class="add-btn" data-add="' + esc(m.id) + '" aria-pressed="' + picked + '" aria-label="Compare ' + esc(m.model) + ' in calculator"><svg class="i" aria-hidden="true"><use href="' + (picked ? "#i-check" : "#i-plus") + '"/></svg></button></td>' +
          "</tr>";
      }).join("");
    }
    var unv = rows.filter(function (m) { return m.status !== "VERIFIED"; }).length;
    setCount("Showing " + rows.length + " of " + state.models.length + " models" + (unv ? " · " + unv + " unverified" : ""));
    // header sort state
    Array.prototype.forEach.call(document.querySelectorAll("#price-table th[data-sort]"), function (th) {
      var on = th.getAttribute("data-sort") === state.sort.key;
      if (on) th.setAttribute("aria-sort", state.sort.dir === "asc" ? "ascending" : "descending"); else th.removeAttribute("aria-sort");
      th.querySelector(".arr").textContent = on ? (state.sort.dir === "asc" ? "▲" : "▼") : "";
    });
    // Keep the sort <select> truthful: show "Custom" when a header sort has no matching option.
    var sel = $("sort-sel"), v = state.sort.key + ":" + state.sort.dir;
    var has = Array.prototype.some.call(sel.options, function (o) { return o.value === v; });
    sel.value = has ? v : "custom";
  }
  /* Re-render while keeping keyboard focus on the same logical control. */
  function keepFocus(fn) {
    var a = document.activeElement, sel = null;
    if (a && a !== document.body) {
      ["data-add", "data-prov", "data-remove"].some(function (attr) {
        var v = a.getAttribute(attr);
        if (v != null) { sel = "[" + attr + '="' + (window.CSS && CSS.escape ? CSS.escape(v) : v) + '"]'; return true; }
        return false;
      });
    }
    fn();
    if (!sel) return;
    var el = document.querySelector(sel);
    if (el) el.focus({ preventScroll: true });
    else if (/data-remove/.test(sel)) $("add-sel").focus({ preventScroll: true });
  }
  var countTimer = null, countText = "";
  function setCount(text) { countText = text; if (!countTimer) $("count-line").textContent = text; }
  function flashCount(msg) {
    clearTimeout(countTimer);
    $("count-line").textContent = msg;
    countTimer = setTimeout(function () { countTimer = null; $("count-line").textContent = countText; }, 2600);
  }
  function clearFilters() {
    state.q = ""; $("q").value = "";
    state.providers.clear(); state.verifiedOnly = false; $("verified-only").checked = false;
    state.minCtx = 0; $("ctx-sel").value = "0";
    renderChips(); renderTable();
  }
  function renderChips() {
    var ids = Object.keys(state.data.providers);
    var html = '<button class="chip" type="button" data-prov="" aria-pressed="' + (state.providers.size === 0) + '">All</button>';
    html += ids.map(function (id) {
      var n = state.models.filter(function (m) { return m.provider === id; }).length;
      return '<button class="chip" type="button" data-prov="' + esc(id) + '" aria-pressed="' + state.providers.has(id) + '">' + esc(state.data.providers[id].name) + " (" + n + ")</button>";
    }).join("");
    $("chips").innerHTML = html;
  }

  /* ---------- calculator ---------- */
  function togglePick(id) {
    var i = state.picked.indexOf(id);
    if (i !== -1) state.picked.splice(i, 1);
    else if (state.picked.length >= MAX_PICK) { flashCount("The calculator holds " + MAX_PICK + " models. Remove one first."); return; }
    else state.picked.push(id);
    keepFocus(function () { renderTable(); renderCalc(); });
  }
  function renderPicker() {
    var list = $("picked-list");
    list.innerHTML = state.picked.length ? state.picked.map(function (id) {
      var m = state.byId[id];
      return '<div class="picked-item"><span>' + esc(m.model) + (m.status !== "VERIFIED" ? ' <span class="badge unv">UNVERIFIED</span>' : "") +
        '</span><button type="button" data-remove="' + esc(id) + '" aria-label="Remove ' + esc(m.model) + '"><svg class="i" aria-hidden="true" style="width:14px;height:14px"><use href="#i-close"/></svg></button></div>';
    }).join("") : '<p class="hint">No models picked. Add one below or tap + in the table.</p>';
    var sel = $("add-sel");
    var full = state.picked.length >= MAX_PICK;
    var groups = Object.keys(state.data.providers).map(function (pid) {
      var opts = state.models.filter(function (m) { return m.provider === pid && state.picked.indexOf(m.id) === -1; })
        .map(function (m) { return '<option value="' + esc(m.id) + '">' + esc(m.model) + (m.status !== "VERIFIED" ? " (UNVERIFIED)" : "") + "</option>"; }).join("");
      return opts ? '<optgroup label="' + esc(state.data.providers[pid].name) + '">' + opts + "</optgroup>" : "";
    }).join("");
    sel.innerHTML = '<option value="">' + (full ? "Calculator full (" + MAX_PICK + "/" + MAX_PICK + ")" : "Choose a model…") + "</option>" + groups;
    sel.disabled = full;
    $("add-btn").disabled = full;
  }
  function readInputs() {
    state.req = num($("f-req").value, 0);
    state.inTok = num($("f-in").value, 0);
    state.outTok = num($("f-out").value, 0);
    state.tin = num($("f-tin").value, 0);
    state.tout = num($("f-tout").value, 0);
    state.cache = Math.min(0.9, num($("f-cache").value, 0) / 100);
    $("cache-val").textContent = Math.round(state.cache * 100) + "%";
  }
  function writeInputs() {
    $("f-req").value = state.req; $("f-in").value = state.inTok; $("f-out").value = state.outTok;
    $("f-tin").value = state.tin; $("f-tout").value = state.tout;
    $("f-cache").value = Math.round(state.cache * 100);
    $("cache-val").textContent = Math.round(state.cache * 100) + "%";
    setMode(state.mode, true);
  }
  function setMode(mode, silent) {
    state.mode = mode;
    $("mode-req").setAttribute("aria-pressed", mode === "req");
    $("mode-tok").setAttribute("aria-pressed", mode === "tok");
    $("req-fields").hidden = mode !== "req";
    $("tok-fields").hidden = mode !== "tok";
    if (!silent) renderCalc();
  }
  /* A request the API would reject: prompt over the max input, or prompt + output over the context window. */
  function tooBig(m) {
    if (state.mode !== "req") return false;
    var maxIn = m.max_input || m.context;
    return !!((maxIn && state.inTok > maxIn) || (m.context && state.inTok + state.outTok > m.context));
  }
  function computeRow(m) {
    if (state.mode === "req") {
      var per = cost(m, state.inTok, state.outTok, state.inTok, state.cache);
      return { m: m, per: per.usd, day: per.usd * state.req, long: per.long, cacheApplied: per.cacheApplied, over: tooBig(m) };
    }
    var d = cost(m, state.tin, state.tout, null, state.cache);
    return { m: m, per: null, day: d.usd, long: false, cacheApplied: d.cacheApplied, over: false };
  }
  var statusTimer = null;
  function announce(text) {
    clearTimeout(statusTimer);
    statusTimer = setTimeout(function () { $("calc-status").textContent = text; }, 600);
  }
  function renderCalc() {
    renderPicker();
    var body = $("calc-body");
    if (!state.picked.length) {
      body.innerHTML = '<tr><td colspan="5" style="text-align:left">Add a model to see costs.</td></tr>';
      $("calc-note").textContent = "";
      announce("No models in the calculator.");
      return;
    }
    var rows = state.picked.map(function (id) { return computeRow(state.byId[id]); });
    rows.sort(function (a, b) { return (a.over - b.over) || (a.day - b.day); });
    var ok = rows.filter(function (r) { return !r.over; });
    var days = ok.map(function (r) { return r.day; });
    var max = Math.max.apply(null, days.concat([0])) || 1;
    var minDay = days.length ? Math.min.apply(null, days) : null;
    // Cheapest = every fitting row at the minimum, only when there is something pricier to compare against.
    var hasCheapest = ok.length > 1 && minDay < Math.max.apply(null, days);
    body.innerHTML = rows.map(function (r) {
      var cheap = hasCheapest && !r.over && r.day === minDay;
      var tags = "";
      if (r.m.status !== "VERIFIED") tags += ' <span class="badge unv">UNVERIFIED</span>';
      if (r.over) tags += ' <span class="badge unv">EXCEEDS CONTEXT</span>';
      else if (r.long) tags += ' <span class="badge">LONG-PROMPT RATE</span>';
      if (cheap) tags += ' <span class="badge ok">CHEAPEST</span>';
      var dash = "<td>—</td>";
      return '<tr' + (cheap ? ' class="cheapest"' : "") + ">" +
        '<td><span class="m-name">' + esc(r.m.model) + "</span>" + tags + '<span class="m-prov">' + esc(provName(r.m)) + "</span></td>" +
        (r.over ? dash + dash + dash + '<td class="bar-cell"></td>' :
        "<td>" + (r.per == null ? "—" : fmtPer(r.per)) + "</td>" +
        '<td class="big">' + fmtUSD(r.day) + "</td>" +
        '<td class="big">' + fmtUSD(r.day * DAYS_PER_MONTH) + "</td>" +
        '<td class="bar-cell"><div class="bar" style="width:' + Math.max(1, (r.day / max) * 100).toFixed(1) + '%"></div></td>') + "</tr>";
    }).join("");
    var low = ok[0];
    announce(low ? (hasCheapest ? "Cheapest: " : "Lowest: ") + low.m.model + ", " + fmtUSD(low.day) + " per day, " + fmtUSD(low.day * DAYS_PER_MONTH) + " per month." : "No picked model fits this prompt size.");

    var notes = [];
    if (state.mode === "req") {
      notes.push(fmtInt(state.req) + " requests/day × (" + fmtInt(state.inTok) + " in + " + fmtInt(state.outTok) + " out) = " +
        fmtInt(state.req * state.inTok) + " input and " + fmtInt(state.req * state.outTok) + " output tokens per day.");
      if (rows.some(function (r) { return r.long && !r.over; })) notes.push("LONG-PROMPT RATE: the prompt size is over that model's threshold, so its higher rate is used for the whole request.");
      var over = rows.filter(function (r) { return r.over; }).map(function (r) { return r.m.model + " (" + fmtCtx(r.m.max_input || r.m.context) + (r.m.max_input ? " max input" : " context") + ")"; });
      if (over.length) notes.push("EXCEEDS CONTEXT: a request this size won't fit " + over.join(", ") + ", so no cost is shown.");
    } else {
      notes.push("Token mode doesn't know your prompt size, so base-tier rates are used. Switch to Requests / day to apply long-prompt tiers.");
    }
    if (state.cache > 0) {
      var noCache = rows.filter(function (r) { return !r.cacheApplied; }).map(function (r) { return r.m.model; });
      notes.push(Math.round(state.cache * 100) + "% of input billed at the cached-input price." + (noCache.length ? " No cached price listed for " + noCache.join(", ") + ", so full input price is used." : "") + " Cache-write fees are not included.");
    }
    if (rows.some(function (r) { return r.m.provider === "deepseek"; })) notes.push("DeepSeek uses its peak-hour price; off-peak is half.");
    notes.push("Month = " + DAYS_PER_MONTH + " days. Standard tier, before tax; excludes batch discounts and tool or search fees.");
    $("calc-note").textContent = notes.join(" ");
  }

  /* ---------- share link (state in the URL hash) ---------- */
  function shareUrl() {
    var p = new URLSearchParams();
    p.set("c", state.picked.join(","));
    p.set("m", state.mode);
    if (state.mode === "req") { p.set("r", state.req); p.set("i", state.inTok); p.set("o", state.outTok); }
    else { p.set("ti", state.tin); p.set("to", state.tout); }
    if (state.cache) p.set("k", Math.round(state.cache * 100));
    return location.origin + location.pathname + "#" + p.toString();
  }
  function readHash() {
    var h = location.hash.replace(/^#/, "");
    if (h.indexOf("c=") !== 0) return false;
    var p = new URLSearchParams(h);
    var ids = (p.get("c") || "").split(",").filter(function (id) { return state.byId[id]; });
    state.picked = ids.filter(function (id, i) { return ids.indexOf(id) === i; }).slice(0, MAX_PICK);
    state.mode = p.get("m") === "tok" ? "tok" : "req";
    // Missing keys keep the current value (Number(null) would be 0).
    function hnum(k, f) { var v = p.get(k); return v == null || v === "" ? f : num(v, f); }
    state.req = hnum("r", state.req); state.inTok = hnum("i", state.inTok); state.outTok = hnum("o", state.outTok);
    state.tin = hnum("ti", state.tin); state.tout = hnum("to", state.tout);
    // Snap to the slider's 5% step so the slider and state always agree.
    state.cache = Math.min(0.9, Math.round(hnum("k", 0) / 5) * 5 / 100);
    return true;
  }
  function applyHash() {
    if (!readHash()) return;
    writeInputs(); renderTable(); renderCalc();
    $("calc").scrollIntoView();
    $("calc-h").focus({ preventScroll: true });
  }

  /* ---------- sample card, marquee, stats ---------- */
  function renderSample() {
    var verified = state.models.filter(function (m) { return m.status === "VERIFIED"; });
    var rows = verified.map(function (m) {
      var c = cost(m, SAMPLE.inTok, SAMPLE.outTok, SAMPLE.inTok, 0).usd * SAMPLE.req * DAYS_PER_MONTH;
      return { m: m, month: c };
    }).sort(function (a, b) { return a.month - b.month; });
    $("io-n").textContent = rows.length + " verified";
    if (!rows.length) { $("io-result").innerHTML = '<p class="mono">No verified rows.</p>'; return; }
    var lo = rows[0], hi = rows[rows.length - 1];
    var spread = lo.month > 0 ? hi.month / lo.month : 0;
    $("io-result").innerHTML =
      '<p class="mono" style="margin:0">Cheapest: ' + esc(lo.m.model) + " (" + esc(provName(lo.m)) + ")</p>" +
      '<div class="io-big">' + fmtUSD(lo.month) + "<small style=\"font-size:.45em\">/mo</small></div>" +
      '<dl class="kv">' +
      "<dt>Priciest</dt><dd>" + esc(hi.m.model) + "</dd>" +
      "<dt>Its bill</dt><dd>" + fmtUSD(hi.month) + "/mo</dd>" +
      "<dt>Spread</dt><dd>" + (spread ? Math.round(spread).toLocaleString("en-US") + "×" : "—") + "</dd>" +
      "</dl>" +
      '<p class="hint" style="margin-top:10px">Same workload, same day, prices from the table. <a href="#c=' + encodeURIComponent(lo.m.id + "," + hi.m.id) + '&m=req&r=' + SAMPLE.req + "&i=" + SAMPLE.inTok + "&o=" + SAMPLE.outTok + '" id="io-open">Open in calculator</a></p>';
  }
  function renderMarquee() {
    var items = state.models.slice().sort(function (a, b) { return provName(a).localeCompare(provName(b)) || a.blend - b.blend; });
    var one = items.map(function (m) {
      return '<span class="mq-item"><span class="mq-name">' + esc(m.model) + '</span><span class="mq-price">' + fmtPrice(m.input) + " / " + fmtPrice(m.output) + "</span>" +
        (m.status !== "VERIFIED" ? '<span class="mq-flag">UNVERIFIED</span>' : "") + "</span>";
    }).join("");
    $("marquee").innerHTML = '<span style="display:inline-flex">' + one + '</span><span style="display:inline-flex" aria-hidden="true">' + one + "</span>";
  }
  function renderStats() {
    var provs = Object.keys(state.data.providers).filter(function (p) { return state.models.some(function (m) { return m.provider === p; }); });
    var ver = state.models.filter(function (m) { return m.status === "VERIFIED"; }).length;
    var latest = state.models.map(function (m) { return m.checked; }).sort().pop() || state.data.checked;
    $("st-models").textContent = state.models.length;
    $("st-prov").textContent = provs.length;
    $("st-ver").textContent = ver + "/" + state.models.length;
    $("st-checked").textContent = latest;
    $("live-checked").textContent = latest;
    $("live-count").textContent = state.models.length;
    $("live-prov").textContent = provs.length;
  }

  /* ---------- events ---------- */
  function bind() {
    $("q").addEventListener("input", function (e) { state.q = e.target.value; renderTable(); });
    $("verified-only").addEventListener("change", function (e) { state.verifiedOnly = e.target.checked; renderTable(); });
    $("ctx-sel").addEventListener("change", function (e) { state.minCtx = Number(e.target.value) || 0; renderTable(); });
    $("sort-sel").addEventListener("change", function (e) {
      if (e.target.value === "custom") return;
      var p = e.target.value.split(":"); state.sort = { key: p[0], dir: p[1] }; renderTable();
    });
    $("chips").addEventListener("click", function (e) {
      var b = e.target.closest("[data-prov]"); if (!b) return;
      var id = b.getAttribute("data-prov");
      if (!id) state.providers.clear();
      else if (state.providers.has(id)) state.providers.delete(id);
      else state.providers.add(id);
      if (state.providers.size === Object.keys(state.data.providers).length) state.providers.clear();
      keepFocus(function () { renderChips(); renderTable(); });
    });
    document.querySelector("#price-table thead").addEventListener("click", function (e) {
      var th = e.target.closest("th[data-sort]"); if (!th) return;
      var key = th.getAttribute("data-sort");
      if (state.sort.key === key) state.sort.dir = state.sort.dir === "asc" ? "desc" : "asc";
      else state.sort = { key: key, dir: key === "context" ? "desc" : "asc" };
      renderTable();
    });
    $("price-body").addEventListener("click", function (e) {
      var b = e.target.closest("[data-add]"); if (b) togglePick(b.getAttribute("data-add"));
    });
    $("picked-list").addEventListener("click", function (e) {
      var b = e.target.closest("[data-remove]"); if (b) togglePick(b.getAttribute("data-remove"));
    });
    // Add on an explicit button press (a select "change" fires per arrow key on some platforms).
    $("add-btn").addEventListener("click", function () {
      var v = $("add-sel").value;
      if (v) { togglePick(v); $("add-sel").focus({ preventScroll: true }); }
      else $("add-sel").focus();
    });
    ["f-req", "f-in", "f-out", "f-tin", "f-tout", "f-cache"].forEach(function (id) {
      $(id).addEventListener("input", function () { readInputs(); renderCalc(); });
    });
    $("mode-req").addEventListener("click", function () { setMode("req"); });
    $("mode-tok").addEventListener("click", function () { setMode("tok"); });
    $("presets").addEventListener("click", function (e) {
      var b = e.target.closest("[data-p]"); if (!b) return;
      var v = b.getAttribute("data-p").split(",").map(Number);
      state.req = v[0]; state.inTok = v[1]; state.outTok = v[2]; state.mode = "req";
      writeInputs(); renderCalc();
    });
    $("share-btn").addEventListener("click", function () {
      var url = shareUrl();
      var t = $("share-toast");
      var done = function (ok) { t.textContent = ok ? "Link copied" : url; setTimeout(function () { t.textContent = ""; }, 4000); };
      (window.__copyText ? window.__copyText(url) : Promise.resolve(false)).then(done);
    });
    window.addEventListener("hashchange", applyHash);
    // In-page comparison links (#c=...) apply even if the hash hasn't changed.
    document.addEventListener("click", function (e) {
      var a = e.target.closest('a[href^="#c="]'); if (!a) return;
      e.preventDefault();
      history.replaceState(null, "", a.getAttribute("href"));
      applyHash();
    });
    var mq = $("mq-toggle");
    mq.addEventListener("click", function () {
      var wrap = $("marquee-wrap");
      var nowPaused = !wrap.classList.contains("paused");
      wrap.classList.toggle("paused", nowPaused);
      mq.textContent = nowPaused ? "Play" : "Pause";
      mq.setAttribute("aria-label", (nowPaused ? "Play" : "Pause") + " scrolling prices");
    });
  }

  /* ---------- boot ---------- */
  function boot(data) {
    state.data = data;
    state.models = (data.models || []).filter(function (m) {
      return m && m.id && typeof m.input === "number" && typeof m.output === "number" && m.source_url;
    }).map(function (m) {
      m.blend = (3 * m.input + m.output) / 4;
      return m;
    });
    state.models.forEach(function (m) { state.byId[m.id] = m; });
    var fromHash = readHash();
    if (!fromHash) state.picked = DEFAULT_PICKS.filter(function (id) { return state.byId[id]; });
    renderChips(); renderStats(); renderMarquee(); renderSample();
    writeInputs(); renderTable(); renderCalc(); tick();
    if (fromHash) { $("calc").scrollIntoView(); $("calc-h").focus({ preventScroll: true }); }
  }

  setInterval(tick, 1000); tick();
  bind();
  fetch("data/prices.json", { cache: "no-cache" })
    .then(function (r) { if (!r.ok) throw new Error("HTTP " + r.status); return r.json(); })
    .then(boot)
    .catch(function (err) {
      $("price-body").innerHTML = '<tr><td colspan="9" class="empty">Could not load prices (' + esc(err.message) + '). <a href="">Reload</a> or open <a href="data/prices.json">the raw JSON</a>.</td></tr>';
      $("count-line").textContent = "Prices failed to load";
      $("io-result").innerHTML = '<p class="mono">Prices failed to load.</p>';
      if (window.console) console.warn("prices.json failed:", err);
    });
})();
