(function() {
  "use strict";
  if (window.PFBG) return;
  var VERSION = 2;
  var STATIC_T = 9;
  var PAD = 14;
  var KDIV = 8;
  var QUIET = .3;
  var GAIN = {
    subtle: [ 1.5, 1.4 ],
    normal: [ 2.4, 2.2 ],
    strong: [ 3.4, 3.1 ]
  };
  var KNOCK_EXP = .5;
  var REBUILD_MS = 150, SETTLE_MS = 40, FADE_S = .5, RCAP = 700, ZCAP = 24;
  var K = {
    bg: "pf-bg",
    strength: "pf-bg-strength",
    motion: "pf-bg-motion"
  };
  var GROUP_KNOCK = {
    calm: .3,
    systems: .6,
    code: .85
  };
  var TAGS = [ "h1", "h2", "h3", "h4", "h5", "h6", "p", "li", "dt", "dd", "summary", "figure", "figcaption", "svg", "canvas", "img", "video", "pre", "blockquote", "td", "th", "label", "a", "button", "span", ".btn", ".viz", '[role="img"]' ];
  var SEL_MAIN = "main " + TAGS.join(",main ") + ",header.top,footer,[data-bg-text]";
  var SEL_ANY = TAGS.join(",") + ",header.top,footer,[data-bg-text]";
  var SEL_QUIET = "[data-bg-quiet],.hero";
  function sget(k) {
    try {
      return localStorage.getItem(k);
    } catch (e) {
      return null;
    }
  }
  function sset(k, v) {
    try {
      localStorage.setItem(k, v);
    } catch (e) {}
  }
  function sdel(k) {
    try {
      localStorage.removeItem(k);
    } catch (e) {}
  }
  function clamp(v, a, b) {
    return v < a ? a : v > b ? b : v;
  }
  function warn(msg, e) {
    if (window.console && console.error) console.error(msg, e);
  }
  function mq(q) {
    try {
      return window.matchMedia ? window.matchMedia(q) : null;
    } catch (e) {
      return null;
    }
  }
  function seed(str) {
    var h = 1779033703 ^ str.length;
    for (var i = 0; i < str.length; i++) {
      h = Math.imul(h ^ str.charCodeAt(i), 3432918353);
      h = h << 13 | h >>> 19;
    }
    return h >>> 0;
  }
  function prng(a) {
    return function() {
      a |= 0;
      a = a + 1831565813 | 0;
      var t = Math.imul(a ^ a >>> 15, 1 | a);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }
  function lang() {
    return document.documentElement.getAttribute("data-lang") === "zh" ? "zh" : "en";
  }
  var TOKMAP = {
    paper: "--paper",
    ink: "--ink",
    grey: "--grey",
    rule: "--rule",
    green: "--green",
    greenTint: "--green-tint",
    muted: "--muted"
  };
  var TOKDEF = {
    paper: "#f7f7f5",
    ink: "#14161a",
    grey: "#8b9098",
    rule: "#e3e4e6",
    green: "#17a34a",
    greenTint: "#e3f5ea",
    muted: "#5b616b"
  };
  var TOKDEF_DARK = {
    paper: "#0f1113",
    ink: "#ecedee",
    grey: "#6e747c",
    rule: "#272b30",
    green: "#3ddc84",
    greenTint: "#152921",
    muted: "#9aa0a8"
  };
  function parseColor(s) {
    s = String(s || "").trim();
    var m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(s);
    if (m) {
      var h = m[1];
      if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
      var n = parseInt(h, 16);
      return [ n >> 16 & 255, n >> 8 & 255, n & 255 ];
    }
    m = /^rgba?\(\s*(\d+(?:\.\d+)?)[\s,]+(\d+(?:\.\d+)?)[\s,]+(\d+(?:\.\d+)?)/i.exec(s);
    if (m) return [ Math.round(+m[1]), Math.round(+m[2]), Math.round(+m[3]) ];
    return null;
  }
  var rootTokens = true;
  var bodyPaper = "";
  var tok = {
    dark: false,
    rgb: function(k) {
      return this._c[k] || [ 128, 128, 128 ];
    },
    rgba: function(k, a) {
      var c = this.rgb(k);
      return "rgba(" + c[0] + "," + c[1] + "," + c[2] + "," + a + ")";
    },
    _c: {}
  };
  function readTokens() {
    var cs = getComputedStyle(document.documentElement), changed = false, k, v, c, b = document.body && getComputedStyle(document.body), dk = false;
    for (k in TOKMAP) {
      v = cs.getPropertyValue(TOKMAP[k]).trim();
      if (k === "paper") rootTokens = !!v;
      c = parseColor(v);
      if (!c && b) {
        var alt = k === "paper" ? bodyPaper || b.backgroundColor : k === "ink" ? b.color : "";
        c = parseColor(alt);
        if (c && k === "paper" && /,\s*0\)$/.test(alt)) c = null;
        if (c) v = alt;
      }
      if (!c) {
        v = (dk ? TOKDEF_DARK : TOKDEF)[k];
        c = parseColor(v);
      }
      if (k === "paper") dk = .2126 * c[0] + .7152 * c[1] + .0722 * c[2] < 100;
      if (tok[k] !== v) {
        changed = true;
        tok[k] = v;
        tok._c[k] = c;
      }
    }
    var p = tok._c.paper, d = .2126 * p[0] + .7152 * p[1] + .0722 * p[2] < 100;
    if (d !== tok.dark) {
      tok.dark = d;
      changed = true;
    }
    return changed;
  }
  var DEFS = [], cur = null, ready = false, userChose = false, pendingId = null, failed = {};
  var cv = null, cx = null, ghost = null, gx = null, W = 0, H = 0, DPR = 1, fadeTouched = false;
  var HAS_LVH = !!(window.CSS && CSS.supports && CSS.supports("height", "100lvh"));
  var raf = 0, nextDue = 0, last = 0, clock = 0, hold = null, level = 0, errs = 0, thSum = 0, thN = 0;
  var strength = "normal", motionPref = null, motion = "on", reducedPref = false;
  var rmq = mq("(prefers-reduced-motion: reduce)"), fcq = mq("(forced-colors: active)"), phq = mq("(max-width: 860px)");
  var ptr = {
    x: -9999,
    y: -9999,
    active: false
  };
  var stat = {
    n: 0,
    avg: 0,
    max: 0,
    first: 0,
    ko: 0,
    rebuilds: 0,
    kn: 0,
    kt: 0,
    kmax: 0
  };
  var env = {
    canvas: null,
    ctx: null,
    w: 0,
    h: 0,
    dpr: 1,
    tok: tok,
    reduced: false,
    paused: false,
    mobile: false,
    fine: true,
    pointer: ptr,
    scrollY: 0,
    content: {
      left: 0,
      right: 0
    },
    rand: Math.random,
    gain: 1
  };
  Object.defineProperty(env, "k", {
    enumerable: true,
    get: function() {
      var g = GAIN[strength] || GAIN.normal, n = GAIN.normal, i = tok.dark ? 1 : 0;
      return g[i] / n[i];
    }
  });
  function find(id) {
    for (var i = 0; i < DEFS.length; i++) if (DEFS[i].id === id) return DEFS[i];
    return null;
  }
  function isStatic() {
    return hold !== null || motion === "paused";
  }
  function suspended() {
    return !!(fcq && fcq.matches);
  }
  function gapMs() {
    return level === 0 ? env.mobile ? 41.7 : 33.3 : level === 1 ? 50 : 66.7;
  }
  var tc = null, tg = null, sc = null, sg = null, KW = 2, KH = 2;
  var rects = new Float32Array(RCAP * 4), rfix = new Uint8Array(RCAP), drop = new Uint8Array(RCAP), nR = 0;
  var zones = new Float32Array(ZCAP * 4), nZ = 0;
  var koVer = 1, kPaintVer = 0, kSy = -1, kSx = -1, kKnock = -1, kGain = 0, koAny = false;
  var rbTimer = 0, lastBuild = -1e9;
  var koMode = "canvas", MASK = "0,0,0", FILL_CORE = "#000", L_TEXT = [], L_ZONE = [], koAcc = 0, koRaf = 0;
  function layers(targets) {
    var out = [], prev = 0;
    for (var i = 0; i < targets.length; i++) {
      var c = targets[i][1], a = 1 - (1 - c) / (1 - prev);
      out.push([ targets[i][0], "rgba(" + MASK + "," + a.toFixed(3) + ")" ]);
      prev = c;
    }
    return out;
  }
  function setMask(rgb) {
    MASK = rgb;
    FILL_CORE = "rgb(" + MASK + ")";
    L_TEXT = layers([ [ 2, .2 ], [ 1, .58 ] ]);
    L_ZONE = layers([ [ 10, .05 ], [ 8, .18 ], [ 6, .4 ], [ 4, .66 ], [ 2, .88 ], [ 1, .96 ] ]);
  }
  setMask(MASK);
  function koPick() {
    var cs = getComputedStyle(document.documentElement), c = parseColor(cs.backgroundColor), p = tok._c.paper;
    var flat = !!c && !/,\s*0\)$/.test(cs.backgroundColor) && cs.backgroundImage === "none" && c[0] === p[0] && c[1] === p[1] && c[2] === p[2];
    var q = /[?&]bgko=(canvas|overlay)/.exec(location.search), want = q ? q[1] : "canvas", was = koMode;
    koMode = want === "overlay" && flat ? "overlay" : "canvas";
    setMask(koMode === "overlay" ? p.join(",") : "0,0,0");
    if (sc) attachMask();
    koVer++;
    return was !== koMode;
  }
  function attachMask() {
    if (koMode === "overlay") {
      if (!sc.parentNode && cv && cv.parentNode) cv.parentNode.insertBefore(sc, cv.nextSibling);
    } else if (sc.parentNode) sc.parentNode.removeChild(sc);
  }
  function koSetup() {
    if (!tc) {
      tc = document.createElement("canvas");
      tg = tc.getContext("2d");
      sc = document.createElement("canvas");
      sg = sc.getContext("2d");
      sc.id = "pf-bg-ko";
      sc.setAttribute("aria-hidden", "true");
      sc.setAttribute("data-bg-ignore", "");
      sc.style.cssText = "position:fixed;left:0;top:0;width:100%;height:" + (HAS_LVH ? "100lvh" : "100%") + ";z-index:-1;pointer-events:none;display:none";
    }
    KW = Math.max(2, Math.ceil(W / KDIV));
    KH = Math.max(2, Math.ceil(H / KDIV));
    if (tc.width !== KW || tc.height !== KH) {
      tc.width = KW;
      tc.height = KH;
      sc.width = KW;
      sc.height = KH;
    }
    attachMask();
    koVer++;
  }
  function collect() {
    var sx = window.pageXOffset || 0, sy = window.pageYOffset || 0, i, j, n = 0, el, r, fx, o, list;
    list = document.querySelectorAll(document.querySelector("main") ? SEL_MAIN : SEL_ANY);
    for (i = 0; i < list.length && n < RCAP; i++) {
      el = list[i];
      if (el.closest("[data-bg-ignore]")) continue;
      r = el.getBoundingClientRect();
      if (r.width < 2 || r.height < 2) continue;
      fx = el.offsetParent === null && getComputedStyle(el).position === "fixed" ? 1 : 0;
      o = n * 4;
      rects[o] = r.left + (fx ? 0 : sx) - PAD;
      rects[o + 1] = r.top + (fx ? 0 : sy) - PAD;
      rects[o + 2] = r.right + (fx ? 0 : sx) + PAD;
      rects[o + 3] = r.bottom + (fx ? 0 : sy) + PAD;
      rfix[n] = fx;
      n++;
    }
    for (i = 0; i < n; i++) drop[i] = 0;
    for (i = 0; i < n; i++) {
      var a = i * 4;
      for (j = 0; j < n; j++) {
        if (j === i || drop[j] || rfix[j] !== rfix[i]) continue;
        var b = j * 4;
        if (rects[b] <= rects[a] + .5 && rects[b + 1] <= rects[a + 1] + .5 && rects[b + 2] >= rects[a + 2] - .5 && rects[b + 3] >= rects[a + 3] - .5) {
          var same = Math.abs(rects[b] - rects[a]) < 1 && Math.abs(rects[b + 1] - rects[a + 1]) < 1 && Math.abs(rects[b + 2] - rects[a + 2]) < 1 && Math.abs(rects[b + 3] - rects[a + 3]) < 1;
          if (!same || j < i) {
            drop[i] = 1;
            break;
          }
        }
      }
    }
    var m = 0;
    for (i = 0; i < n; i++) {
      if (drop[i]) continue;
      if (m !== i) {
        rects[m * 4] = rects[i * 4];
        rects[m * 4 + 1] = rects[i * 4 + 1];
        rects[m * 4 + 2] = rects[i * 4 + 2];
        rects[m * 4 + 3] = rects[i * 4 + 3];
        rfix[m] = rfix[i];
      }
      m++;
    }
    nR = m;
    list = document.querySelectorAll(SEL_QUIET);
    nZ = 0;
    for (i = 0; i < list.length && nZ < ZCAP; i++) {
      el = list[i];
      if (el.closest("[data-bg-ignore]")) continue;
      r = el.getBoundingClientRect();
      if (r.width < 2 || r.height < 2) continue;
      zones[nZ * 4] = r.left + sx;
      zones[nZ * 4 + 1] = r.top + sy;
      zones[nZ * 4 + 2] = r.right + sx;
      zones[nZ * 4 + 3] = r.bottom + sy;
      nZ++;
    }
    stat.rebuilds++;
    koVer++;
  }
  function rebuildNow() {
    lastBuild = performance.now();
    collect();
    updateContent();
    koChanged();
  }
  function koChanged() {
    if (!cur) return;
    if (koMode === "overlay") koSync(); else if (isStatic()) redraw();
  }
  function scheduleRebuild() {
    if (rbTimer || !cv) return;
    rbTimer = setTimeout(function() {
      rbTimer = 0;
      rebuildNow();
    }, Math.max(SETTLE_MS, REBUILD_MS - (performance.now() - lastBuild)));
  }
  function zoneK(top, bottom, sy) {
    var v = Math.min(bottom, sy + H) - Math.max(top, sy);
    if (v <= 0) return 0;
    var den = Math.min(bottom - top, H), f = den > 0 ? Math.min(1, v / den * 1.03) : 1;
    return f * f * (3 - 2 * f);
  }
  function fillBox(c, l, t, r, b, e) {
    c.fillRect(l - e, t - e, r - l + 2 * e, b - t + 2 * e);
  }
  function lift(k) {
    return k <= 0 ? 0 : 1 - (1 - k) / Math.pow(Math.max(1, env.gain), KNOCK_EXP);
  }
  function koPaint(sx, sy) {
    var fx = KW / W, fy = KH / H, i, o, any = false, L, ly, x0, y0, x1, y1, ox, oy, drawn, k;
    sg.clearRect(0, 0, KW, KH);
    var kn = lift(cur.def.knock), qz = lift(typeof cur.def.quiet === "number" ? cur.def.quiet : QUIET);
    if (kn > .003 && nR > 0) {
      tg.clearRect(0, 0, KW, KH);
      drawn = 0;
      for (L = 0; L <= L_TEXT.length; L++) {
        ly = L < L_TEXT.length ? L_TEXT[L] : null;
        tg.fillStyle = ly ? ly[1] : FILL_CORE;
        for (i = 0; i < nR; i++) {
          o = i * 4;
          ox = rfix[i] ? 0 : sx;
          oy = rfix[i] ? 0 : sy;
          x0 = (rects[o] - ox) * fx;
          y0 = (rects[o + 1] - oy) * fy;
          x1 = (rects[o + 2] - ox) * fx;
          y1 = (rects[o + 3] - oy) * fy;
          if (x1 < 0 || x0 > KW || y1 < 0 || y0 > KH) continue;
          fillBox(tg, x0, y0, x1, y1, ly ? ly[0] : 0);
          if (!ly) drawn++;
        }
      }
      if (drawn) {
        sg.globalAlpha = kn;
        sg.drawImage(tc, 0, 0);
        sg.globalAlpha = 1;
        any = true;
      }
    }
    for (i = 0; i < nZ && qz > .003; i++) {
      o = i * 4;
      k = zoneK(zones[o + 1], zones[o + 3], sy);
      if (k < .004) continue;
      x0 = (zones[o] - sx) * fx;
      y0 = (zones[o + 1] - sy) * fy;
      x1 = (zones[o + 2] - sx) * fx;
      y1 = (zones[o + 3] - sy) * fy;
      tg.clearRect(0, 0, KW, KH);
      for (L = 0; L <= L_ZONE.length; L++) {
        ly = L < L_ZONE.length ? L_ZONE[L] : null;
        tg.fillStyle = ly ? ly[1] : FILL_CORE;
        fillBox(tg, x0, y0, x1, y1, ly ? ly[0] : 0);
      }
      sg.globalAlpha = qz * k;
      sg.drawImage(tc, 0, 0);
      sg.globalAlpha = 1;
      any = true;
    }
    koAny = any;
  }
  function koFresh() {
    var sx = window.pageXOffset || 0, sy = window.pageYOffset || 0;
    if (kPaintVer !== koVer || kSy !== sy || kSx !== sx || kKnock !== cur.def.knock || kGain !== env.gain) {
      var a = performance.now();
      koPaint(sx, sy);
      kPaintVer = koVer;
      kSy = sy;
      kSx = sx;
      kKnock = cur.def.knock;
      kGain = env.gain;
      var d = performance.now() - a;
      koAcc += d;
      stat.kn++;
      stat.kt += d;
      if (d > stat.kmax) stat.kmax = d;
    }
  }
  function koApply() {
    koFresh();
    if (!koAny) return;
    cx.globalAlpha = 1;
    cx.globalCompositeOperation = "destination-out";
    cx.imageSmoothingEnabled = true;
    if ("imageSmoothingQuality" in cx) cx.imageSmoothingQuality = "low";
    cx.drawImage(sc, 0, 0, KW, KH, 0, 0, W, H);
    cx.globalCompositeOperation = "source-over";
  }
  function koSync() {
    if (!sc || koMode !== "overlay") return;
    if (!cur) {
      sc.style.display = "none";
      return;
    }
    koFresh();
    sc.style.display = koAny ? "block" : "none";
  }
  function koScroll() {
    if (koRaf) return;
    koRaf = requestAnimationFrame(function koFrame() {
      koRaf = 0;
      if (!cur) return;
      if (koMode === "overlay") koSync(); else if ((isStatic() || !raf) && !(phq && phq.matches && !cur.def.knock)) redraw();
    });
  }
  function updateContent() {
    var wrap = document.querySelector("main .wrap") || document.querySelector(".wrap");
    if (wrap) {
      var r = wrap.getBoundingClientRect(), cs = getComputedStyle(wrap);
      env.content.left = r.left + (parseFloat(cs.paddingLeft) || 0);
      env.content.right = r.right - (parseFloat(cs.paddingRight) || 0);
    } else {
      env.content.left = 0;
      env.content.right = W;
    }
  }
  function measure() {
    var r = cv.getBoundingClientRect();
    W = Math.round(r.width) || window.innerWidth;
    H = Math.round(r.height) || window.innerHeight;
    DPR = Math.min(window.devicePixelRatio || 1, W < 700 ? 1 : 1.5);
    var bw = Math.round(W * DPR), bh = Math.round(H * DPR);
    if (cv.width !== bw) cv.width = bw;
    if (cv.height !== bh) cv.height = bh;
    cx.setTransform(DPR, 0, 0, DPR, 0, 0);
    env.w = W;
    env.h = H;
    env.dpr = DPR;
    env.mobile = W < 700;
    var pm = mq("(pointer: fine)");
    env.fine = !pm || pm.matches;
    updateContent();
  }
  function clearMain() {
    cx.setTransform(1, 0, 0, 1, 0, 0);
    cx.globalAlpha = 1;
    cx.globalCompositeOperation = "source-over";
    cx.clearRect(0, 0, cv.width, cv.height);
    cx.setTransform(DPR, 0, 0, DPR, 0, 0);
  }
  function render(t, dt) {
    clearMain();
    env.scrollY = window.pageYOffset || 0;
    cx.save();
    try {
      cur.inst.frame(t, dt);
      errs = 0;
    } catch (e) {
      cx.restore();
      fail(e);
      return;
    }
    cx.restore();
    if (koMode === "canvas") koApply();
  }
  function redraw() {
    if (cur && cv) render(hold !== null ? hold : clock, 0);
  }
  function fail(e) {
    warn('PFBG: "' + (cur ? cur.def.id : "?") + '" frame error', e);
    if (++errs >= 3 && cur) {
      var id = cur.def.id;
      failed[id] = true;
      stop();
      destroyCur();
      clearMain();
      syncUI();
      warn('PFBG: "' + id + '" switched off after repeated errors');
      try {
        window.dispatchEvent(new CustomEvent("pfbg:change", {
          detail: {
            id: "none"
          }
        }));
      } catch (x) {}
    }
  }
  function destroyCur() {
    if (cur && cur.inst && cur.inst.destroy) {
      try {
        cur.inst.destroy();
      } catch (e) {
        warn("PFBG: destroy error", e);
      }
    }
    cur = null;
  }
  function tick(ts) {
    raf = requestAnimationFrame(tick);
    if (!cur || document.hidden) return;
    if (!nextDue) nextDue = ts;
    if (ts + 2 < nextDue) return;
    var gap = gapMs(), first = !last, dt = first ? 1 / 30 : Math.min((ts - last) / 1e3, .1);
    last = ts;
    nextDue += gap;
    if (nextDue <= ts) nextDue = ts + gap;
    if (!first) clock += dt;
    var a = performance.now();
    render(clock, dt);
    if (!cur) return;
    var d = performance.now() - a;
    stat.n++;
    stat.avg += (d - stat.avg) / Math.min(stat.n, 120);
    if (d > stat.max) stat.max = d;
    stat.ko += (koAcc - stat.ko) / Math.min(stat.n, 120);
    koAcc = 0;
    thSum += d;
    if (++thN >= 60) {
      if (thSum / thN > 6 && level < 2) level++;
      thSum = 0;
      thN = 0;
    }
  }
  function start() {
    if (raf || !cur || isStatic() || document.hidden || suspended()) return;
    last = 0;
    nextDue = 0;
    raf = requestAnimationFrame(tick);
  }
  function stop() {
    if (raf) {
      cancelAnimationFrame(raf);
      raf = 0;
    }
  }
  function ensureGhost() {
    if (ghost) return;
    ghost = document.createElement("canvas");
    ghost.id = "pf-bg-ghost";
    ghost.setAttribute("aria-hidden", "true");
    ghost.setAttribute("data-bg-ignore", "");
    ghost.style.cssText = cv.style.cssText + ";opacity:0";
    gx = ghost.getContext("2d");
    cv.parentNode.insertBefore(ghost, cv.nextSibling);
  }
  function fadeOutOld(from) {
    ensureGhost();
    if (ghost.width !== cv.width || ghost.height !== cv.height) {
      ghost.width = cv.width;
      ghost.height = cv.height;
    } else gx.clearRect(0, 0, ghost.width, ghost.height);
    gx.drawImage(cv, 0, 0);
    ghost.style.transition = "none";
    ghost.style.opacity = String(from);
    void ghost.offsetWidth;
    ghost.style.transition = "opacity " + FADE_S + "s ease";
    ghost.style.opacity = "0";
    fadeTouched = true;
  }
  function fadeInNew() {
    cv.style.transition = "none";
    cv.style.opacity = "0";
    void cv.offsetWidth;
    cv.style.transition = "opacity " + FADE_S + "s ease";
    cv.style.opacity = "1";
    fadeTouched = true;
  }
  function instantOpacity() {
    if (!fadeTouched) return;
    cv.style.transition = "none";
    cv.style.opacity = "1";
    if (ghost) {
      ghost.style.transition = "none";
      ghost.style.opacity = "0";
    }
    fadeTouched = false;
  }
  function use(id, opts) {
    opts = opts || {};
    id = String(id == null ? "none" : id);
    var def = id === "none" ? null : find(id);
    if (id !== "none" && !def) return false;
    if (!cv) {
      pendingId = id;
      return true;
    }
    if (!opts.auto) userChose = true;
    var fade = !opts.instant && hold === null && !isStatic() && !reducedPref && ready, prev = 1;
    if (fade) {
      try {
        prev = parseFloat(getComputedStyle(cv).opacity);
      } catch (e) {}
      if (!(prev >= 0)) prev = 1;
    }
    stop();
    if (fade && cur) fadeOutOld(prev);
    destroyCur();
    clearMain();
    if (opts.persist !== false) sset(K.bg, def ? def.id : "none");
    koVer++;
    errs = 0;
    stat.n = 0;
    stat.avg = 0;
    stat.max = 0;
    stat.first = 0;
    stat.ko = 0;
    env.gain = gainFor(def);
    if (def) {
      env.rand = prng(seed(def.id));
      clock = hold !== null ? hold : isStatic() ? STATIC_T : 0;
      var inst = null, a0 = performance.now();
      try {
        inst = def.create(env);
      } catch (e) {
        warn('PFBG: "' + def.id + '" create error', e);
      }
      if (inst && typeof inst.frame === "function") {
        cur = {
          def: def,
          inst: inst
        };
        try {
          if (inst.resize) inst.resize();
        } catch (e2) {
          warn('PFBG: "' + def.id + '" resize error', e2);
        }
        render(clock, 0);
        stat.first = performance.now() - a0;
        if (cur) {
          failed[def.id] = false;
          if (fade) fadeInNew(); else instantOpacity();
          start();
        }
      } else {
        failed[def.id] = true;
        if (inst) warn('PFBG: "' + def.id + '" create() returned no frame()');
      }
    }
    if (!cur) instantOpacity();
    koSync();
    try {
      window.dispatchEvent(new CustomEvent("pfbg:change", {
        detail: {
          id: cur ? cur.def.id : "none"
        }
      }));
    } catch (e3) {}
    syncUI();
    return !def || !!cur;
  }
  function wanted() {
    var q = /[?&]bg=([a-z0-9_-]+)/i.exec(location.search), s, d;
    if (q && !failed[q[1]] && (q[1] === "none" || find(q[1]))) return q[1];
    if (pendingId && !failed[pendingId] && (pendingId === "none" || find(pendingId))) return pendingId;
    s = sget(K.bg);
    if (s && !failed[s] && (s === "none" || find(s))) return s;
    d = PFBG.defaultId;
    if (d && !failed[d] && (d === "none" || find(d))) return d;
    for (var i = 0; i < DEFS.length; i++) if (!failed[DEFS[i].id]) return DEFS[i].id;
    return "none";
  }
  function autoPick() {
    if (!cv || userChose) return;
    var id = wanted();
    if (id !== PFBG.current()) use(id, {
      auto: true,
      persist: false
    });
  }
  function calcMotion() {
    return phq && phq.matches ? "paused" : motionPref || (reducedPref ? "paused" : "on");
  }
  function applyMotion() {
    motion = calcMotion();
    env.reduced = reducedPref && motionPref !== "on";
    env.paused = isStatic();
    if (!cur) return;
    if (isStatic()) {
      stop();
      redraw();
    } else start();
  }
  function normStrength(s) {
    return s === "subtle" || s === "strong" ? s : "normal";
  }
  function gainFor(def) {
    var g = GAIN[strength] || GAIN.normal, w = def && def.gain > 0 ? def.gain : 1;
    return Math.round((tok.dark ? g[1] : g[0]) * w * 1e3) / 1e3;
  }
  function setStrength(s, persist) {
    s = normStrength(s);
    if (persist !== false) sset(K.strength, s);
    if (s !== strength) {
      strength = s;
      koVer++;
      var g = gainFor(cur && cur.def);
      if (g !== env.gain) {
        env.gain = g;
        if (cur && cur.inst.theme) {
          try {
            cur.inst.theme();
          } catch (e) {
            warn("PFBG: theme error", e);
          }
        }
      }
      koChanged();
      try {
        window.dispatchEvent(new CustomEvent("pfbg:strength", {
          detail: {
            value: s
          }
        }));
      } catch (e2) {}
    }
    syncUI();
  }
  function setMotion(m, persist) {
    m = m === "paused" ? "paused" : "on";
    motionPref = m;
    if (persist !== false) {
      if (m === "paused" || !reducedPref) sset(K.motion, m); else sdel(K.motion);
    }
    applyMotion();
    syncUI();
    try {
      window.dispatchEvent(new CustomEvent("pfbg:motion", {
        detail: {
          value: m
        }
      }));
    } catch (e) {}
  }
  function onResize() {
    if (!cv) return;
    var ow = W, oh = H, od = DPR;
    measure();
    syncBtnLayout();
    if (ow !== W || oh !== H || od !== DPR) {
      koSetup();
      if (cur && cur.inst.resize) {
        try {
          cur.inst.resize();
        } catch (e) {
          warn("PFBG: resize error", e);
        }
      }
      if (cur) {
        redraw();
        if (koMode === "overlay") koSync();
      }
      scheduleRebuild();
    }
    if (isOpen) place();
  }
  function onTheme() {
    if (!cv) return;
    if (!readTokens()) return;
    koPick();
    env.gain = gainFor(cur && cur.def);
    if (cur && cur.inst.theme) {
      try {
        cur.inst.theme();
      } catch (e) {
        warn("PFBG: theme error", e);
      }
    }
    if (cur) {
      redraw();
      if (koMode === "overlay") koSync();
    }
    syncUI();
    scheduleRebuild();
  }
  function onLang() {
    syncLabels();
    scheduleRebuild();
  }
  function onKey(e) {
    if (isOpen && (e.key === "Escape" || e.key === "Esc") && !pop.contains(e.target)) {
      closePop(true);
      return;
    }
    if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || e.repeat || e.isComposing) return;
    if (e.key !== "b" && e.key !== "B" && e.code !== "KeyB") return;
    var t = e.target;
    if (t && (t.isContentEditable || /^(input|textarea|select)$/i.test(t.tagName || ""))) return;
    if (pop && pop.contains(document.activeElement)) return;
    PFBG.cycle(e.shiftKey ? -1 : 1);
    announce(true);
  }
  function init() {
    if (cv) return;
    if (!document.body) {
      document.addEventListener("DOMContentLoaded", init);
      return;
    }
    var clr = function(c) {
      return !c || c === "transparent" || /^rgba\(.*,\s*0\)$/.test(c);
    };
    var rootCs = getComputedStyle(document.documentElement), bodyBg = getComputedStyle(document.body).backgroundColor;
    if (!clr(bodyBg)) {
      var hasPaper = !!rootCs.getPropertyValue("--paper").trim();
      if (clr(rootCs.backgroundColor)) document.documentElement.style.backgroundColor = hasPaper ? "var(--paper)" : bodyBg;
      if (!hasPaper) bodyPaper = bodyBg;
      document.body.style.backgroundColor = "transparent";
    }
    var c = document.createElement("canvas");
    c.id = "pf-bg";
    c.setAttribute("aria-hidden", "true");
    c.setAttribute("data-bg-ignore", "");
    c.style.cssText = "position:fixed;left:0;top:0;width:100%;height:" + (HAS_LVH ? "100lvh" : "100%") + ";z-index:-1;pointer-events:none;display:block";
    var ctx2 = c.getContext && c.getContext("2d");
    if (!ctx2) return;
    cv = c;
    cx = ctx2;
    env.canvas = cv;
    env.ctx = cx;
    document.body.insertBefore(cv, document.body.firstChild);
    reducedPref = !!(rmq && rmq.matches);
    var s = sget(K.strength), m = sget(K.motion), qs = /[?&]bgstrength=(subtle|normal|strong)/.exec(location.search), qm = /[?&]bgmotion=(on|paused)/.exec(location.search);
    strength = normStrength(qs ? qs[1] : s);
    motionPref = qm ? qm[1] : m === "paused" ? "paused" : m === "on" && !reducedPref ? "on" : null;
    var f = /[?&]bgfreeze=([0-9.]+)/.exec(location.search);
    if (f) hold = parseFloat(f[1]);
    readTokens();
    koPick();
    measure();
    koSetup();
    applyMotion();
    collect();
    lastBuild = performance.now();
    ensureButton();
    window.addEventListener("resize", onResize);
    window.addEventListener("scroll", koScroll, {
      passive: true
    });
    window.addEventListener("load", function() {
      onResize();
      scheduleRebuild();
    });
    window.addEventListener("pointermove", function(e) {
      if (e.pointerType === "touch") {
        ptr.active = false;
        return;
      }
      ptr.x = e.clientX;
      ptr.y = e.clientY;
      ptr.active = true;
    }, {
      passive: true
    });
    window.addEventListener("pointerdown", function(e) {
      if (e.pointerType === "touch") ptr.active = false;
    }, {
      passive: true
    });
    document.documentElement.addEventListener("pointerleave", function() {
      ptr.active = false;
    });
    document.addEventListener("pointerout", function(e) {
      if (!e.relatedTarget) ptr.active = false;
    });
    window.addEventListener("blur", function() {
      ptr.active = false;
    });
    document.addEventListener("visibilitychange", function() {
      last = 0;
      nextDue = 0;
      if (document.hidden) stop(); else start();
    });
    window.addEventListener("pageshow", function(e) {
      if (e.persisted) {
        last = 0;
        nextDue = 0;
        start();
      }
    });
    var onRm = function() {
      reducedPref = !!rmq.matches;
      applyMotion();
      syncUI();
    };
    if (rmq) {
      if (rmq.addEventListener) rmq.addEventListener("change", onRm); else if (rmq.addListener) rmq.addListener(onRm);
    }
    if (fcq) {
      var onFc = function() {
        if (suspended()) stop(); else start();
      };
      if (fcq.addEventListener) fcq.addEventListener("change", onFc); else if (fcq.addListener) fcq.addListener(onFc);
    }
    if (window.MutationObserver) {
      new MutationObserver(function(recs) {
        var th = false, lg = false;
        for (var i = 0; i < recs.length; i++) {
          var n = recs[i].attributeName;
          if (n === "data-lang" || n === "lang") lg = true; else th = true;
        }
        if (th) onTheme();
        if (lg) onLang();
      }).observe(document.documentElement, {
        attributes: true,
        attributeFilter: [ "data-theme", "class", "data-lang", "lang" ]
      });
    }
    var dm = mq("(prefers-color-scheme: dark)");
    if (dm) {
      if (dm.addEventListener) dm.addEventListener("change", onTheme); else if (dm.addListener) dm.addListener(onTheme);
    }
    if (window.ResizeObserver) new ResizeObserver(scheduleRebuild).observe(document.body);
    document.addEventListener("toggle", scheduleRebuild, true);
    if (document.fonts) {
      try {
        document.fonts.addEventListener("loadingdone", scheduleRebuild);
        if (document.fonts.ready) document.fonts.ready.then(scheduleRebuild);
      } catch (e) {}
    }
    document.addEventListener("keydown", onKey);
    ready = true;
    use(wanted(), {
      auto: true,
      persist: false
    });
  }
  var STR = {
    btn: [ "Page background", "頁面背景" ],
    bg: [ "Background", "背景" ],
    none: [ "None", "無" ],
    noneNote: [ "A plain page, no texture.", "單純的頁面，沒有紋理。" ],
    strength: [ "Strength", "強度" ],
    subtle: [ "Subtle", "柔和" ],
    normal: [ "Normal", "標準" ],
    strong: [ "Strong", "明顯" ],
    motion: [ "Motion", "動態" ],
    on: [ "On", "開" ],
    paused: [ "Paused", "暫停" ]
  };
  var GROUP_STR = {
    calm: [ "Calm", "平靜" ],
    code: [ "Code", "程式碼" ],
    systems: [ "Systems", "系統" ],
    other: [ "Other", "其他" ]
  };
  var ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">' + '<rect x="4" y="4" width="6.5" height="6.5" rx="1.6"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.6"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.6"/><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.6" fill="currentColor"/></svg>';
  var MONO = "var(--font-mono,ui-monospace,SFMono-Regular,Menlo,Consolas,monospace)", SANS = 'var(--font-sans,system-ui,-apple-system,"Segoe UI","Noto Sans TC","PingFang TC","Microsoft JhengHei",sans-serif)';
  var CSS_TEXT = [ "#pf-bgbtn{all:unset;cursor:pointer;box-sizing:border-box;flex:none;width:36px;height:36px;display:inline-grid;place-items:center;border:1px solid var(--rule,#e3e4e6);border-radius:999px;background:var(--paper,#f7f7f5);color:var(--ink,#14161a);transition:background .2s,color .2s;-webkit-tap-highlight-color:transparent}", "@media (hover:hover){#pf-bgbtn:hover{background:var(--ink,#14161a);color:var(--paper,#f7f7f5)}}", '#pf-bgbtn[aria-expanded="true"]{background:var(--ink,#14161a);color:var(--paper,#f7f7f5)}', "#pf-bgbtn:focus-visible{outline:2px solid var(--ink,#14161a);outline-offset:2px}", "#pf-bgbtn svg{width:17px;height:17px;display:block}", "#pf-bgbtn.pf-fixed{position:fixed;top:14px;right:14px;z-index:2147482000}", "@media (max-width:420px){.top:has(>#pf-bgbtn){column-gap:12px}}", "@media (max-width:340px){.top:has(>#pf-bgbtn){column-gap:6px}}", ".pf-bgpop{position:fixed;z-index:2147482000;top:var(--pf-top,64px);right:var(--pf-right,16px);box-sizing:border-box;width:320px;max-width:calc(100vw - 32px);max-height:calc(100vh - var(--pf-top,64px) - 72px);max-height:calc(100dvh - var(--pf-top,64px) - 72px - env(safe-area-inset-bottom,0px));overflow:auto;overscroll-behavior:contain;padding:8px;background:var(--paper,#f7f7f5);color:var(--ink,#14161a);border:1px solid var(--rule,#e3e4e6);border-radius:14px;box-shadow:0 12px 36px rgba(20,22,26,.12),0 2px 8px rgba(20,22,26,.06);font:400 14px/1.4 " + SANS + ";-webkit-font-smoothing:antialiased;text-align:left;animation:pf-in .16s ease-out}", ".pf-bgpop[data-dark]{box-shadow:0 16px 48px rgba(0,0,0,.6),0 2px 10px rgba(0,0,0,.45)}", ".pf-bgpop[hidden],.pf-toast[hidden]{display:none!important}", ".pf-bgpop:focus{outline:none}", "@keyframes pf-in{from{opacity:0;transform:translateY(-4px)}to{opacity:1;transform:none}}", "@media (max-width:600px){.pf-bgpop{left:16px;right:16px;width:auto;max-width:none}}", 'html[data-lang="zh"] .pf-bgpop .en,html[data-lang="zh"] .pf-toast .en{display:none!important}html:not([data-lang="zh"]) .pf-bgpop .zh,html:not([data-lang="zh"]) .pf-toast .zh{display:none!important}', ".pf-h,.pf-cl{font:500 11px/1 " + MONO + ";letter-spacing:.1em;text-transform:uppercase;color:var(--muted,#5b616b)}", 'html[data-lang="zh"] .pf-h,html[data-lang="zh"] .pf-cl,html[data-lang="zh"] .pf-g{font-size:12px;letter-spacing:.06em}', ".pf-h{padding:8px 10px 6px}", ".pf-g{padding:14px 10px 4px;font:500 10.5px/1 " + MONO + ";letter-spacing:.1em;text-transform:uppercase;color:var(--muted,#5b616b)}", ".pf-row{all:unset;box-sizing:border-box;cursor:pointer;display:flex;align-items:center;gap:12px;width:100%;min-height:44px;padding:6px 10px;border-radius:10px}", "@media (hover:hover){.pf-row:hover{background:var(--rule,#e3e4e6)}}", '.pf-row[aria-checked="true"]{background:var(--green-tint,#e3f5ea)}', ".pf-row:focus-visible,.pf-opt:focus-visible{outline:2px solid var(--ink,#14161a);outline-offset:-2px}", ".pf-mk{flex:none;width:8px;height:8px;box-sizing:border-box;border-radius:2px;border:1px solid var(--rule,#e3e4e6)}", '.pf-row[aria-checked="true"] .pf-mk{background:var(--green,#17a34a);border-color:var(--green,#17a34a)}', ".pf-tx{display:flex;flex-direction:column;gap:1px;min-width:0}", ".pf-n{font:600 14.5px/1.3 " + SANS + "}", ".pf-d{font:400 12.5px/1.4 " + SANS + ";color:var(--muted,#5b616b)}", ".pf-foot{position:sticky;bottom:0;z-index:1;margin:8px -8px -8px;padding:8px 8px 8px;background:var(--paper,#f7f7f5)}", ".pf-ctl{display:grid;grid-template-columns:auto minmax(0,1fr);align-items:center;gap:10px 14px;padding:12px 10px 2px;border-top:1px solid var(--rule,#e3e4e6)}", ".pf-cg{display:contents}", ".pf-seg{display:grid;grid-auto-flow:column;grid-auto-columns:1fr;padding:2px;border:1px solid var(--rule,#e3e4e6);border-radius:999px;background:var(--paper,#f7f7f5)}", ".pf-opt{all:unset;box-sizing:border-box;cursor:pointer;min-height:30px;padding:0 4px;display:flex;align-items:center;justify-content:center;border-radius:999px;font:600 12.5px/1 " + SANS + ";letter-spacing:.02em;color:var(--muted,#5b616b);transition:background .2s,color .2s}", '.pf-opt[aria-checked="true"]{background:var(--ink,#14161a);color:var(--paper,#f7f7f5)}', ".pf-opt:focus-visible{outline-offset:2px}", ".pf-hint{margin:12px 10px 4px;font:400 11.5px/1.5 " + MONO + ";color:var(--muted,#5b616b)}", ".pf-hint kbd{font:600 11px/1 " + MONO + ";padding:2px 5px;border:1px solid var(--rule,#e3e4e6);border-radius:4px;color:var(--ink,#14161a)}", ".pf-toast{position:fixed;z-index:2147482000;top:var(--pf-top,64px);right:var(--pf-right,16px);box-sizing:border-box;padding:9px 14px;border:1px solid var(--rule,#e3e4e6);border-radius:999px;background:var(--paper,#f7f7f5);color:var(--ink,#14161a);font:600 12.5px/1 " + SANS + ";box-shadow:0 8px 24px rgba(20,22,26,.12);pointer-events:none;animation:pf-toast 1.9s ease both}", ".pf-toast[data-dark]{box-shadow:0 8px 24px rgba(0,0,0,.5)}", "@keyframes pf-toast{0%{opacity:0;transform:translateY(-4px)}10%{opacity:1;transform:none}82%{opacity:1}100%{opacity:0}}", ".pf-live{position:absolute;width:1px;height:1px;margin:-1px;padding:0;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap;border:0}", "@media (prefers-reduced-motion:reduce){#pf-bgbtn,.pf-opt{transition:none}.pf-bgpop{animation:none}.pf-toast{animation:none}}", "@media (forced-colors:active),print{#pf-bg,#pf-bg-ghost,#pf-bg-ko,#pf-bgbtn,.pf-bgpop,.pf-toast{display:none!important}}" ].join("\n");
  var btn = null, pop = null, toast = null, live = null, isOpen = false, uiBuilt = false, uiDirty = true, toastTimer = 0;
  function el(tag, cls, attrs) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (attrs) for (var k in attrs) e.setAttribute(k, attrs[k]);
    return e;
  }
  function bi(tag, cls, pair) {
    var e = el(tag, cls), a = el("span", "en"), b = el("span", "zh", {
      lang: "zh-Hant"
    });
    a.textContent = pair[0];
    b.textContent = pair[1];
    e.appendChild(a);
    e.appendChild(b);
    return e;
  }
  function pairOf(o, fallback) {
    if (o && typeof o === "object") {
      if (o.length) return [ o[0] || fallback, o[1] || o[0] || fallback ];
      return [ o.en || fallback, o.zh || o.en || fallback ];
    }
    return o ? [ String(o), String(o) ] : [ fallback, fallback ];
  }
  function focusEl(e) {
    try {
      e.focus({
        preventScroll: true
      });
    } catch (x) {
      e.focus();
    }
    reveal(e);
  }
  function reveal(e) {
    if (!pop || !e || !pop.contains(e) || pop.scrollHeight <= pop.clientHeight + 1) return;
    var foot = pop.querySelector(".pf-foot");
    if (foot && foot.contains(e)) return;
    if (e.getAttribute("data-id") === "none") {
      pop.scrollTop = 0;
      return;
    }
    var pr = pop.getBoundingClientRect(), r = e.getBoundingClientRect(), pv = e.previousElementSibling, lim = pr.bottom - 8;
    var top = pv && pv.className === "pf-g" ? pv.getBoundingClientRect().top : r.top;
    if (foot) lim = Math.min(lim, foot.getBoundingClientRect().top - 4);
    if (top < pr.top + 8) pop.scrollTop -= pr.top + 8 - top; else if (r.bottom > lim) pop.scrollTop += r.bottom - lim;
  }
  function syncBtnLayout() {
    if (!btn) return;
    var th = document.getElementById("theme");
    if (th && btn.previousElementSibling === th) {
      var cs = getComputedStyle(th), par = getComputedStyle(th.parentNode), gap = parseFloat(par.columnGap) || 0;
      btn.style.order = cs.order;
      btn.style.marginLeft = gap > 8 ? 8 - gap + "px" : "0";
    }
  }
  function syncLabels() {
    if (!btn) return;
    var z = lang() === "zh", label = z ? STR.btn[1] : STR.btn[0];
    btn.setAttribute("aria-label", label);
    btn.title = label + " (B)";
    pop.setAttribute("aria-label", label);
  }
  function ensureButton() {
    if (btn || !document.body) return;
    var theme = document.getElementById("theme");
    if (!theme && document.readyState === "loading") return;
    var st = el("style", "", {
      id: "pf-bgstyle"
    });
    st.textContent = CSS_TEXT;
    (document.head || document.documentElement).appendChild(st);
    btn = el("button", "", {
      id: "pf-bgbtn",
      type: "button",
      "aria-haspopup": "dialog",
      "aria-expanded": "false",
      "aria-controls": "pf-bgpop",
      "data-bg-ignore": ""
    });
    btn.innerHTML = ICON;
    if (theme && theme.parentNode) theme.parentNode.insertBefore(btn, theme.nextSibling); else {
      btn.className = "pf-fixed";
      document.body.appendChild(btn);
    }
    pop = el("div", "pf-bgpop", {
      id: "pf-bgpop",
      role: "dialog",
      tabindex: "-1",
      "data-bg-ignore": ""
    });
    pop.hidden = true;
    toast = el("div", "pf-toast", {
      "aria-hidden": "true",
      "data-bg-ignore": ""
    });
    toast.hidden = true;
    live = el("div", "pf-live", {
      role: "status",
      "aria-live": "polite",
      "aria-atomic": "true",
      "data-bg-ignore": ""
    });
    document.body.appendChild(pop);
    document.body.appendChild(toast);
    document.body.appendChild(live);
    btn.addEventListener("click", function() {
      if (isOpen) closePop(false); else openPop();
    });
    pop.addEventListener("click", onPopClick);
    pop.addEventListener("keydown", onPopKey);
    syncLabels();
    syncBtnLayout();
    syncUI();
  }
  function row(id, name, note) {
    var b = el("button", "pf-row", {
      type: "button",
      role: "radio",
      "aria-checked": "false",
      tabindex: "-1",
      "data-id": id
    }), tx = el("span", "pf-tx");
    b.appendChild(el("span", "pf-mk", {
      "aria-hidden": "true"
    }));
    tx.appendChild(bi("span", "pf-n", pairOf(name, id)));
    if (note) tx.appendChild(bi("span", "pf-d", pairOf(note, "")));
    b.appendChild(tx);
    return b;
  }
  function seg(grp, title, opts) {
    var g = el("div", "pf-cg"), lab = bi("div", "pf-cl", title), box = el("div", "pf-seg", {
      role: "radiogroup"
    }), i, b;
    lab.id = "pf-bgl-" + grp;
    box.setAttribute("aria-labelledby", lab.id);
    for (i = 0; i < opts.length; i++) {
      b = el("button", "pf-opt", {
        type: "button",
        role: "radio",
        "aria-checked": "false",
        tabindex: "-1",
        "data-grp": grp,
        "data-val": opts[i][0]
      });
      b.appendChild(bi("span", "", opts[i][1]));
      box.appendChild(b);
    }
    g.appendChild(lab);
    g.appendChild(box);
    return g;
  }
  function buildPop() {
    var head = bi("div", "pf-h", STR.bg), list = el("div", "pf-list", {
      role: "radiogroup",
      "aria-labelledby": "pf-bgh"
    }), order = [ "calm", "code", "systems" ], i, g, j, members;
    pop.textContent = "";
    head.id = "pf-bgh";
    pop.appendChild(head);
    list.appendChild(row("none", STR.none, STR.noneNote));
    for (i = 0; i < DEFS.length; i++) if (order.indexOf(DEFS[i].group) < 0) order.push(DEFS[i].group);
    for (i = 0; i < order.length; i++) {
      g = order[i];
      members = [];
      for (j = 0; j < DEFS.length; j++) if (DEFS[j].group === g) members.push(DEFS[j]);
      if (!members.length) continue;
      list.appendChild(bi("div", "pf-g", GROUP_STR[g] || [ g.charAt(0).toUpperCase() + g.slice(1), g.charAt(0).toUpperCase() + g.slice(1) ]));
      list.lastChild.setAttribute("aria-hidden", "true");
      for (j = 0; j < members.length; j++) list.appendChild(row(members[j].id, members[j].name, members[j].note));
    }
    pop.appendChild(list);
    var foot = el("div", "pf-foot"), ctl = el("div", "pf-ctl");
    ctl.appendChild(seg("strength", STR.strength, [ [ "subtle", STR.subtle ], [ "normal", STR.normal ], [ "strong", STR.strong ] ]));
    ctl.appendChild(seg("motion", STR.motion, [ [ "on", STR.on ], [ "paused", STR.paused ] ]));
    foot.appendChild(ctl);
    var hint = el("p", "pf-hint"), a = el("span", "en"), b = el("span", "zh", {
      lang: "zh-Hant"
    }), k1 = el("kbd"), k2 = el("kbd");
    k1.textContent = "B";
    k2.textContent = "B";
    a.appendChild(document.createTextNode("Press "));
    a.appendChild(k1);
    a.appendChild(document.createTextNode(" to switch backgrounds"));
    b.appendChild(document.createTextNode("按 "));
    b.appendChild(k2);
    b.appendChild(document.createTextNode(" 可切換背景"));
    hint.appendChild(a);
    hint.appendChild(b);
    foot.appendChild(hint);
    pop.appendChild(foot);
    uiBuilt = true;
    uiDirty = false;
  }
  function syncVars() {
    if (rootTokens || !btn) return;
    var els = [ btn, pop, toast ], i, k;
    for (i = 0; i < els.length; i++) for (k in TOKMAP) els[i].style.setProperty(TOKMAP[k], tok[k]);
  }
  function syncUI() {
    if (!pop) return;
    syncVars();
    pop.toggleAttribute("data-dark", !!tok.dark);
    toast.toggleAttribute("data-dark", !!tok.dark);
    if (!uiBuilt) return;
    var radios = pop.querySelectorAll('[role="radio"]'), i, r, on, g, v;
    for (i = 0; i < radios.length; i++) {
      r = radios[i];
      g = r.getAttribute("data-grp");
      v = r.getAttribute("data-val");
      on = g === "strength" ? v === strength : g === "motion" ? v === motion : r.getAttribute("data-id") === PFBG.current();
      r.setAttribute("aria-checked", on ? "true" : "false");
      r.tabIndex = on ? 0 : -1;
    }
  }
  function place() {
    if (!btn) return;
    var r = btn.getBoundingClientRect(), cw = document.documentElement.clientWidth || window.innerWidth;
    var top = Math.min(Math.max(8, Math.round(r.bottom + 8)), Math.max(8, window.innerHeight - 160)), right = Math.max(8, Math.round(cw - r.right));
    pop.style.setProperty("--pf-top", top + "px");
    pop.style.setProperty("--pf-right", right + "px");
    toast.style.setProperty("--pf-top", top + "px");
    toast.style.setProperty("--pf-right", right + "px");
  }
  function onDocDown(e) {
    if (isOpen && !pop.contains(e.target) && !btn.contains(e.target)) closePop(false);
  }
  function onDocFocus(e) {
    if (isOpen && !pop.contains(e.target) && e.target !== btn) closePop(false);
  }
  function openPop() {
    if (isOpen || !btn) return;
    if (!uiBuilt || uiDirty) buildPop();
    hideToast();
    syncUI();
    place();
    pop.hidden = false;
    isOpen = true;
    btn.setAttribute("aria-expanded", "true");
    document.addEventListener("pointerdown", onDocDown, true);
    document.addEventListener("focusin", onDocFocus);
    window.addEventListener("scroll", place, {
      passive: true
    });
    var t = pop.querySelector('[role="radio"][tabindex="0"]') || pop;
    focusEl(t);
  }
  function closePop(restore) {
    if (!isOpen) return;
    isOpen = false;
    pop.hidden = true;
    btn.setAttribute("aria-expanded", "false");
    document.removeEventListener("pointerdown", onDocDown, true);
    document.removeEventListener("focusin", onDocFocus);
    window.removeEventListener("scroll", place);
    if (restore) focusEl(btn);
  }
  function activate(r) {
    var g = r.getAttribute("data-grp"), v = r.getAttribute("data-val");
    if (g === "strength") setStrength(v); else if (g === "motion") setMotion(v); else if (r.hasAttribute("data-id")) use(r.getAttribute("data-id"));
  }
  function onPopClick(e) {
    var r = e.target.closest && e.target.closest('[role="radio"]');
    if (r && pop.contains(r)) activate(r);
  }
  function onPopKey(e) {
    var k = e.key, t = e.target;
    if (k === "Escape" || k === "Esc") {
      e.preventDefault();
      e.stopPropagation();
      closePop(true);
      return;
    }
    if (k === "Tab") {
      var stops = pop.querySelectorAll('[role="radio"][tabindex="0"]');
      if (stops.length && (!e.shiftKey && t === stops[stops.length - 1] || e.shiftKey && t === stops[0])) closePop(true);
      return;
    }
    if (!t.getAttribute || t.getAttribute("role") !== "radio") return;
    var d = k === "ArrowDown" || k === "ArrowRight" ? 1 : k === "ArrowUp" || k === "ArrowLeft" ? -1 : 0, grp = t.parentNode;
    while (grp && grp.getAttribute && grp.getAttribute("role") !== "radiogroup") grp = grp.parentNode;
    if (!grp || !grp.querySelectorAll) return;
    var radios = grp.querySelectorAll('[role="radio"]'), i = Array.prototype.indexOf.call(radios, t), j;
    if (d) j = (i + d + radios.length) % radios.length; else if (k === "Home") j = 0; else if (k === "End") j = radios.length - 1; else return;
    e.preventDefault();
    focusEl(radios[j]);
    activate(radios[j]);
  }
  function hideToast() {
    if (toast) toast.hidden = true;
    clearTimeout(toastTimer);
    toastTimer = 0;
  }
  function announce(visible) {
    if (!live) return;
    var id = PFBG.current(), d = id === "none" ? null : find(id), nm = d ? pairOf(d.name, id) : STR.none, z = lang() === "zh";
    live.textContent = (z ? "背景：" : "Background: ") + (z ? nm[1] : nm[0]);
    if (!visible || isOpen) return;
    place();
    toast.textContent = "";
    toast.appendChild(bi("span", "", nm));
    toast.toggleAttribute("data-dark", !!tok.dark);
    toast.hidden = false;
    toast.style.animation = "none";
    void toast.offsetWidth;
    toast.style.animation = "";
    clearTimeout(toastTimer);
    toastTimer = setTimeout(hideToast, 1900);
  }
  var PFBG = window.PFBG = {
    version: VERSION,
    defaultId: null,
    register: function(def) {
      if (!def || !def.id || typeof def.create !== "function") return;
      def.group = def.group ? String(def.group) : "other";
      var k = typeof def.knock === "number" && def.knock === def.knock ? def.knock : GROUP_KNOCK[def.group] != null ? GROUP_KNOCK[def.group] : .5;
      def.knock = clamp(k, 0, 1);
      def.gain = typeof def.gain === "number" && def.gain > 0 ? clamp(def.gain, .25, 4) : 1;
      def.quiet = typeof def.quiet === "number" && def.quiet === def.quiet ? clamp(def.quiet, 0, 1) : null;
      var old = -1;
      for (var i = 0; i < DEFS.length; i++) if (DEFS[i].id === def.id) old = i;
      if (old >= 0) DEFS[old] = def; else DEFS.push(def);
      uiDirty = true;
      ensureButton();
      autoPick();
    },
    list: function() {
      return DEFS.slice();
    },
    current: function() {
      return cur ? cur.def.id : "none";
    },
    use: use,
    cycle: function(dir) {
      var ids = [ "none" ], i, k, id;
      dir = dir < 0 ? -1 : 1;
      for (i = 0; i < DEFS.length; i++) ids.push(DEFS[i].id);
      var at = ids.indexOf(PFBG.current());
      if (at < 0) at = 0;
      for (k = 1; k <= ids.length; k++) {
        id = ids[((at + dir * k) % ids.length + ids.length) % ids.length];
        if (failed[id] && k < ids.length) continue;
        if (use(id)) return true;
      }
      return false;
    },
    setStrength: function(s) {
      setStrength(s);
    },
    getStrength: function() {
      return strength;
    },
    setMotion: function(m) {
      setMotion(m);
    },
    getMotion: function() {
      return motion;
    },
    openPicker: function() {
      ensureButton();
      openPop();
    },
    closePicker: function() {
      closePop(false);
    },
    refresh: function() {
      if (cv) rebuildNow();
    },
    renderAt: function(t) {
      hold = t;
      clock = t;
      stop();
      instantOpacity();
      applyMotion();
    },
    resume: function() {
      hold = null;
      applyMotion();
    },
    stats: function() {
      return {
        frames: stat.n,
        avgMs: +stat.avg.toFixed(2),
        maxMs: +stat.max.toFixed(2),
        firstMs: +stat.first.toFixed(2),
        koMs: +stat.ko.toFixed(2),
        gapMs: +gapMs().toFixed(1),
        rects: nR,
        rebuilds: stat.rebuilds,
        koMode: koMode,
        koPaints: stat.kn,
        koPaintMs: stat.kn ? +(stat.kt / stat.kn).toFixed(3) : 0,
        koPaintMax: +stat.kmax.toFixed(2),
        gain: env.gain
      };
    },
    env: env
  };
  if (document.readyState === "loading") {
    ensureButton();
    document.addEventListener("DOMContentLoaded", function() {
      setTimeout(init, 0);
    });
  } else setTimeout(init, 0);
})();