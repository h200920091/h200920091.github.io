(function() {
  "use strict";
  var root = document.documentElement;
  var sec = document.getElementById("work");
  if (!sec || !sec.hasAttribute("data-story")) return;
  var HOLD = 1.5;
  var CHANGE = .6;
  function mq(q) {
    return window.matchMedia ? window.matchMedia(q) : null;
  }
  function clamp(v, a, b) {
    return v < a ? a : v > b ? b : v;
  }
  function ease(x) {
    return x * x * (3 - 2 * x);
  }
  function onChange(m, fn) {
    if (!m) return;
    if (m.addEventListener) m.addEventListener("change", fn); else if (m.addListener) m.addListener(fn);
  }
  function fmt(v, d) {
    return v.toLocaleString("en-US", {
      minimumFractionDigits: d,
      maximumFractionDigits: d
    });
  }
  function all(el, sel) {
    return [].slice.call(el.querySelectorAll(sel));
  }
  function r4(v) {
    return Math.round(v * 1e4) / 1e4;
  }
  var stickQ = mq("(min-width: 1000px) and (min-height: 700px) and (prefers-reduced-motion: no-preference)");
  var reduceQ = mq("(prefers-reduced-motion: reduce)");
  var hasIO = "IntersectionObserver" in window;
  var pinned = false;
  var blocks = sec.getAttribute("data-mode") === "blocks";
  var scrubNums = sec.getAttribute("data-nummode") === "scrub";
  function reduce() {
    return !!(reduceQ && reduceQ.matches);
  }
  var hub = {
    step: [],
    frame: [],
    mode: []
  };
  function fire(ev, a, b, c) {
    hub[ev].forEach(function(fn) {
      try {
        fn(a, b, c);
      } catch (e) {}
    });
  }
  function collect(el, i, sel) {
    var list = all(el, sel);
    all(sec, sel + '[data-sc="' + i + '"]').forEach(function(n) {
      if (list.indexOf(n) < 0) list.push(n);
    });
    return list;
  }
  var scenes = all(sec, ".sc").map(function(el, i) {
    var s = {
      el: el,
      i: i,
      n: parseInt(el.getAttribute("data-steps"), 10) || 3,
      step: -1,
      landed: false,
      live: false,
      v: {},
      track: null
    };
    s.w = parseFloat(el.getAttribute("data-w")) || s.n - 1 + HOLD;
    s.vizs = all(el, ".viz").filter(function(v) {
      return !v.hasAttribute("data-ghost");
    });
    s.lis = collect(el, i, ".steps li");
    s.sqs = collect(el, i, ".prog .sq");
    s.pns = collect(el, i, ".pn");
    s.nums = collect(el, i, ".num");
    s.st = {
      p: 0,
      u: 0,
      t: [ 0, 0, 0, 0 ],
      o: 0,
      vis: 1,
      nv: 0
    };
    el._s = s;
    return s;
  });
  var tracks = all(sec, "[data-track]").map(function(el) {
    var T = {
      el: el,
      stage: el.querySelector("[data-stage]") || el,
      scenes: [],
      total: 0,
      gap: parseFloat(el.getAttribute("data-gap")) || 0,
      c: 0
    };
    all(el, ".sc").forEach(function(e) {
      T.scenes.push(e._s);
      e._s.track = T;
    });
    var pos = 0;
    T.scenes.forEach(function(s, k) {
      s.a = pos;
      s.b = pos + s.w;
      pos = s.b + (k < T.scenes.length - 1 ? T.gap : 0);
    });
    T.total = pos || 1;
    return T;
  });
  var marks = all(sec, "[data-for]");
  var gotos = all(sec, "[data-goto]");
  function setVar(s, name, v) {
    var t = String(v);
    if (s.v[name] !== t) {
      s.v[name] = t;
      s.el.style.setProperty(name, t);
    }
  }
  function decOf(el) {
    return parseInt(el.getAttribute("data-ndec"), 10) || 0;
  }
  function countUp(el) {
    var from = parseFloat(el.getAttribute("data-nfrom")), to = parseFloat(el.getAttribute("data-nto")), dec = decOf(el);
    var tok = el._tok = (el._tok || 0) + 1, t0 = null, dur = 1500;
    if (reduce()) {
      el.textContent = fmt(to, dec);
      return;
    }
    function frame(ts) {
      if (el._tok !== tok) return;
      if (t0 === null) t0 = ts;
      var k = Math.min((ts - t0) / dur, 1), e = 1 - Math.pow(1 - k, 3);
      el.textContent = fmt(from + (to - from) * e, dec);
      if (k < 1) requestAnimationFrame(frame); else el.textContent = fmt(to, dec);
    }
    requestAnimationFrame(frame);
  }
  function setVals(num, atEnd) {
    all(num, "[data-nto]").forEach(function(el) {
      el._tok = (el._tok || 0) + 1;
      el.textContent = fmt(parseFloat(el.getAttribute(atEnd ? "data-nto" : "data-nfrom")), decOf(el));
    });
  }
  function land(s) {
    if (s.landed) return;
    s.landed = true;
    s.nums.forEach(function(num) {
      num.classList.add("land", "in");
      if (!(scrubNums && pinned)) all(num, "[data-nto]").forEach(countUp);
    });
  }
  function unland(s) {
    if (!s.landed) return;
    s.landed = false;
    s.nums.forEach(function(num) {
      num.classList.remove("land", "in");
      if (!scrubNums && !reduce()) setVals(num, false);
    });
  }
  function scrubNumber(s, nv) {
    s.nums.forEach(function(num) {
      all(num, "[data-nto]").forEach(function(el) {
        var from = parseFloat(el.getAttribute("data-nfrom")), to = parseFloat(el.getAttribute("data-nto"));
        el.textContent = fmt(from + (to - from) * ease(nv), decOf(el));
      });
    });
  }
  function applyStep(s, k) {
    if (k === s.step) return;
    var prev = s.step;
    s.step = k;
    s.el.setAttribute("data-step", String(k));
    for (var j = 1; j <= 3; j++) {
      var on = k >= j;
      s.el.classList.toggle("ge" + j, on);
      s.vizs.forEach(function(v) {
        v.classList.toggle("ge" + j, on);
      });
    }
    s.lis.forEach(function(li, i) {
      li.classList.toggle("act", i === k);
      li.classList.toggle("past", i < k);
    });
    s.sqs.forEach(function(q, i) {
      q.classList.toggle("on", i <= k);
    });
    s.pns.forEach(function(pn) {
      pn.textContent = String(k + 1);
    });
    if (k === s.n - 1) land(s); else unland(s);
    fire("step", s, k, prev);
  }
  function mapStep(p, n) {
    var q = p * (n - 1 + HOLD), k, u;
    if (q < 1) {
      k = 0;
      u = 0;
    } else {
      k = Math.min(n - 1, Math.floor(q));
      u = k - 1 + ease(clamp((q - k) / CHANGE, 0, 1));
    }
    return {
      k: k,
      u: u
    };
  }
  function putScene(s, p, u, k, o, vis) {
    var st = s.st;
    st.p = p;
    st.u = u;
    st.o = o;
    st.vis = vis;
    for (var j = 1; j <= 3; j++) st.t[j] = clamp(u - (j - 1), 0, 1);
    setVar(s, "--p", r4(p));
    setVar(s, "--u", r4(u));
    setVar(s, "--t1", r4(st.t[1]));
    setVar(s, "--t2", r4(st.t[2]));
    setVar(s, "--t3", r4(st.t[3]));
    setVar(s, "--o", r4(o));
    setVar(s, "--vis", r4(vis));
    var nv = clamp(u - (s.n - 2), 0, 1);
    if (s.n < 2) nv = 1;
    st.nv = nv;
    setVar(s, "--nv", r4(nv));
    var shown = vis > .02;
    if (shown !== s.shown) {
      s.shown = shown;
      s.el.classList.toggle("on", shown);
    }
    applyStep(s, k);
    if (scrubNums) {
      scrubNumber(s, nv);
      s.nums.forEach(function(num) {
        num.classList.toggle("land", nv > .98);
      });
    }
    fire("frame", s, st);
  }
  var raf = 0, curScene = -1;
  function frameTrack(T) {
    var r = T.el.getBoundingClientRect(), vh = window.innerHeight;
    if (r.bottom < -vh * .6 || r.top > vh * 1.6) return;
    var span = r.height - T.stage.offsetHeight;
    var P = span > 0 ? clamp(-r.top / span, 0, 1) : r.top <= 0 ? 1 : 0;
    var y = P * T.total, i = 0, c;
    for (var k = 0; k < T.scenes.length; k++) if (y >= T.scenes[k].a) i = k;
    var cur = T.scenes[i];
    if (y <= cur.b || i === T.scenes.length - 1) c = i; else c = i + ease(clamp((y - cur.b) / (T.gap || 1), 0, 1));
    T.c = c;
    T.el.style.setProperty("--P", String(r4(P)));
    T.el.style.setProperty("--c", String(r4(c)));
    T.scenes.forEach(function(s, k2) {
      var p = clamp((y - s.a) / (s.b - s.a), 0, 1);
      var m = mapStep(p, s.n);
      var o = k2 - c;
      putScene(s, p, m.u, m.k, o, Math.max(0, 1 - Math.abs(o)));
    });
    var near = Math.round(c);
    if (T.scenes.length > 1 && near !== curScene) {
      curScene = near;
      marks.forEach(function(m) {
        m.classList.toggle("cur", parseInt(m.getAttribute("data-for"), 10) === near);
      });
    }
  }
  function plateau(f) {
    return ease(clamp((f - .35) / .3, 0, 1));
  }
  function frameBlocks(s) {
    var bl = s.blocks || (s.blocks = all(s.el, ".sb"));
    if (!bl.length) return;
    var vh = window.innerHeight, ref = vh * .5, r0 = s.el.getBoundingClientRect();
    if (r0.bottom < -vh || r0.top > vh * 2) return;
    var cs = bl.map(function(b) {
      var r = b.getBoundingClientRect();
      return r.top + r.height / 2;
    });
    var u = 0, n = s.n;
    if (ref <= cs[0]) u = 0; else if (ref >= cs[cs.length - 1]) u = n - 1; else for (var k = 0; k < cs.length - 1; k++) {
      if (ref >= cs[k] && ref < cs[k + 1]) {
        u = k + plateau((ref - cs[k]) / (cs[k + 1] - cs[k]));
        break;
      }
    }
    var step = Math.min(n - 1, Math.max(0, Math.round(u)));
    putScene(s, n > 1 ? u / (n - 1) : 1, u, step, 0, 1);
  }
  function update() {
    raf = 0;
    if (!pinned) return;
    if (blocks) scenes.forEach(frameBlocks); else tracks.forEach(frameTrack);
  }
  function queue() {
    if (!raf) raf = requestAnimationFrame(update);
  }
  var nio = null;
  function finalState(s) {
    s.step = -1;
    s.shown = undefined;
    s.el.removeAttribute("data-step");
    s.el.classList.remove("on");
    for (var j = 1; j <= 3; j++) {
      var on = j < s.n;
      s.el.classList.toggle("ge" + j, on);
      s.vizs.forEach(function(v) {
        v.classList.toggle("ge" + j, on);
      });
    }
    s.lis.forEach(function(li) {
      li.classList.remove("act", "past");
    });
    s.sqs.forEach(function(q) {
      q.classList.remove("on");
    });
    s.landed = false;
    s.nums.forEach(function(num) {
      num.classList.remove("land", "in");
    });
    [ "--p", "--u", "--t1", "--t2", "--t3", "--o", "--vis", "--nv" ].forEach(function(n) {
      s.el.style.removeProperty(n);
    });
    s.v = {};
  }
  function stackedNumbers() {
    scenes.forEach(function(s) {
      if (reduce() || !hasIO) {
        s.landed = true;
        s.nums.forEach(function(num) {
          num.classList.add("land", "in");
          setVals(num, true);
        });
        return;
      }
      s.nums.forEach(function(num) {
        setVals(num, false);
      });
    });
    if (hasIO && !reduce() && !nio) {
      nio = new IntersectionObserver(function(es) {
        es.forEach(function(e) {
          if (!e.isIntersecting || pinned) return;
          var s = e.target.closest(".sc") && e.target.closest(".sc")._s;
          nio.unobserve(e.target);
          if (s && !s.landed) land(s);
        });
      }, {
        threshold: .6
      });
      scenes.forEach(function(s) {
        if (s.nums[0]) nio.observe(s.nums[0]);
      });
    }
  }
  function setMode() {
    pinned = !!(stickQ && stickQ.matches);
    root.classList.toggle("st-pin", pinned);
    all(sec, "[data-hide-pinned]").forEach(function(el) {
      if (pinned) el.setAttribute("aria-hidden", "true"); else el.removeAttribute("aria-hidden");
    });
    if (pinned) {
      scenes.forEach(function(s) {
        s.step = -1;
        s.landed = false;
        s.shown = undefined;
        s.v = {};
        s.nums.forEach(function(num) {
          num.classList.remove("land", "in");
          if (!scrubNums) setVals(num, false);
        });
      });
      curScene = -1;
      update();
    } else {
      scenes.forEach(finalState);
      stackedNumbers();
    }
    fire("mode", pinned);
  }
  if (hasIO) {
    var lio = new IntersectionObserver(function(es) {
      es.forEach(function(e) {
        var s = e.target._s;
        if (s) {
          s.live = e.isIntersecting;
          e.target.classList.toggle("live", e.isIntersecting);
        }
      });
    }, {
      rootMargin: "10% 0px"
    });
    scenes.forEach(function(s) {
      lio.observe(s.el);
    });
    tracks.forEach(function(T) {
      new IntersectionObserver(function(es) {
        es.forEach(function(e) {
          T.scenes.forEach(function(s) {
            s.el.classList.toggle("live", e.isIntersecting);
          });
        });
      }, {
        rootMargin: "10% 0px"
      }).observe(T.el);
    });
  } else {
    scenes.forEach(function(s) {
      s.el.classList.add("live");
    });
  }
  function gotoScene(i) {
    var s = scenes[i];
    if (!s) return;
    var smooth = reduce() ? "auto" : "smooth";
    if (!pinned || !s.track) {
      s.el.scrollIntoView({
        behavior: smooth,
        block: "start"
      });
      return;
    }
    var T = s.track, r = T.el.getBoundingClientRect(), span = r.height - T.stage.offsetHeight;
    var P = T.scenes.length > 1 ? (s.a + 1e-4) / T.total : 1e-4;
    window.scrollTo({
      top: Math.round(window.pageYOffset + r.top + P * span + (T.scenes.length > 1 ? 1 : 0)),
      behavior: smooth
    });
  }
  gotos.forEach(function(el) {
    el.addEventListener("click", function(e) {
      e.preventDefault();
      gotoScene(parseInt(el.getAttribute("data-goto"), 10));
    });
  });
  window.addEventListener("scroll", queue, {
    passive: true
  });
  window.addEventListener("resize", queue);
  onChange(stickQ, setMode);
  onChange(reduceQ, setMode);
  root.classList.add("st-ready");
  setMode();
  window.PFS = {
    sec: sec,
    scenes: scenes,
    tracks: tracks,
    on: function(ev, fn) {
      if (hub[ev]) hub[ev].push(fn);
    },
    pinned: function() {
      return pinned;
    },
    refresh: queue,
    goto: gotoScene,
    HOLD: HOLD
  };
})();