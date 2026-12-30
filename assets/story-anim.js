(function() {
  "use strict";
  var PFS = window.PFS;
  if (!PFS) return;
  var root = document.documentElement;
  var NS = "http://www.w3.org/2000/svg";
  var NAMES = [ "fade", "draw", "wipe", "gather", "spotlight", "camera", "flow", "layers", "pop", "pixels" ];
  var done = {};
  function clamp(v, a, b) {
    return v < a ? a : v > b ? b : v;
  }
  function ease(x) {
    return x * x * (3 - 2 * x);
  }
  function mk(tag, attrs) {
    var el = document.createElementNS(NS, tag);
    for (var k in attrs) if (attrs.hasOwnProperty(k)) el.setAttribute(k, attrs[k]);
    return el;
  }
  function all(el, sel) {
    return [].slice.call(el.querySelectorAll(sel));
  }
  function rnd(seed) {
    var x = Math.sin(seed * 127.1 + 311.7) * 43758.5453;
    return x - Math.floor(x);
  }
  var vizs = [];
  all(PFS.sec, ".viz").forEach(function(viz, vi) {
    var svg = viz.querySelector(".vbox > svg");
    if (!svg) return;
    var vb = (viz.getAttribute("data-vb") || "0 0 640 290").split(" ").map(Number);
    var V = {
      viz: viz,
      svg: svg,
      vb: vb,
      id: "z" + vi,
      layers: {},
      scene: viz.closest(".sc"),
      ghost: viz.hasAttribute("data-ghost")
    };
    var focus = [];
    try {
      focus = JSON.parse(viz.getAttribute("data-focus") || "[]");
    } catch (e) {}
    V.focus = focus;
    for (var k = 1; k <= 3; k++) {
      var els = all(svg, ".v" + k);
      if (!els.length) continue;
      V.layers[k] = els;
      els.forEach(function(el, i) {
        el.style.setProperty("--di", i);
        el.style.setProperty("--dn", els.length);
      });
    }
    vizs.push(V);
  });
  function live() {
    return vizs.filter(function(V) {
      return !V.ghost;
    });
  }
  function defsOf(svg) {
    var d = svg.querySelector("defs");
    if (!d) {
      d = mk("defs", {});
      svg.insertBefore(d, svg.firstChild);
    }
    return d;
  }
  function layerOf(el) {
    var n = el;
    while (n && n.nodeType === 1) {
      var c = n.getAttribute && n.getAttribute("class") || "";
      var m = /(?:^|\s)v([123])(?:\s|$)/.exec(c);
      if (m) return {
        k: +m[1],
        el: n
      };
      n = n.parentNode;
    }
    return null;
  }
  var init = {
    fade: function() {},
    draw: function() {
      live().forEach(function(V) {
        var defs = defsOf(V.svg), n = 0;
        [ 1, 2, 3 ].forEach(function(k) {
          (V.layers[k] || []).forEach(function(el) {
            var edges = el.matches("path.e") ? [ el ] : all(el, "path.e");
            var shapes = all(el, ".nd > rect, .pnl > rect, .pill, .badge, .ln, .bracket");
            if (el.matches(".ln, .bracket")) shapes.push(el);
            var isGroup = edges.length || shapes.length;
            if (isGroup) el.setAttribute("data-dg", "");
            edges.forEach(function(p) {
              var L = p.getTotalLength(), id = "dm-" + V.id + "-" + n++, host = layerOf(p);
              var mask = mk("mask", {
                id: id,
                maskUnits: "userSpaceOnUse",
                x: V.vb[0] - 20,
                y: V.vb[1] - 20,
                width: V.vb[2] + 40,
                height: V.vb[3] + 40,
                class: "dm v" + host.k
              });
              var path = mk("path", {
                d: p.getAttribute("d")
              });
              path.style.setProperty("--L", L.toFixed(1));
              path.style.setProperty("--di", host.el.style.getPropertyValue("--di") || "0");
              path.style.setProperty("--dn", host.el.style.getPropertyValue("--dn") || "1");
              mask.appendChild(path);
              defs.appendChild(mask);
              p.setAttribute("data-dm", "");
              p.style.setProperty("--mk", "url(#" + id + ")");
            });
            shapes.forEach(function(s) {
              s.setAttribute("data-dr", "");
              try {
                s.style.setProperty("--L", s.getTotalLength().toFixed(1));
              } catch (e) {
                s.style.setProperty("--L", "400");
              }
            });
            if (isGroup) {
              all(el, "text").forEach(function(t) {
                t.setAttribute("data-dt", "");
              });
              all(el, "circle, rect:not(.pill):not(.badge)").forEach(function(r) {
                if (!r.matches(".nd > rect, .pnl > rect")) r.setAttribute("data-df", "");
              });
            }
          });
        });
      });
    },
    wipe: function() {
      live().forEach(function(V) {
        var defs = defsOf(V.svg);
        V.wp = {};
        [ 1, 2, 3 ].forEach(function(k) {
          if (!V.layers[k]) return;
          var id = "wp-" + V.id + "-" + k;
          var cp = mk("clipPath", {
            id: id,
            clipPathUnits: "userSpaceOnUse"
          });
          var rect = mk("rect", {
            x: V.vb[0] - 20,
            y: V.vb[1] - 20,
            width: 0,
            height: V.vb[3] + 40
          });
          cp.appendChild(rect);
          defs.appendChild(cp);
          var line = mk("line", {
            class: "wl",
            x1: 0,
            x2: 0,
            y1: V.vb[1] - 6,
            y2: V.vb[1] + V.vb[3] + 6
          });
          line.style.opacity = 0;
          V.svg.appendChild(line);
          V.svg.style.setProperty("--cp" + k, "url(#" + id + ")");
          V.wp[k] = {
            rect: rect,
            line: line
          };
        });
      });
    },
    gather: function() {
      live().forEach(function(V, vi) {
        [ 1, 2, 3 ].forEach(function(k) {
          var els = V.layers[k] || [];
          els.forEach(function(el, i) {
            var s = vi * 100 + k * 17 + i * 3.1;
            var sx = rnd(s) < .5 ? -1 : 1, sy = rnd(s + 1) < .5 ? -1 : 1;
            el.style.setProperty("--gx", (sx * (28 + rnd(s + 2) * 62)).toFixed(0));
            el.style.setProperty("--gy", (sy * (18 + rnd(s + 3) * 42)).toFixed(0));
            el.style.setProperty("--gr", ((rnd(s + 4) - .5) * 36).toFixed(0));
            el.style.setProperty("--gd", (els.length > 1 ? i / (els.length - 1) * .4 : 0).toFixed(3));
          });
        });
      });
    },
    spotlight: function() {
      live().forEach(function(V) {
        if (V.spot) return;
        var box = V.viz.querySelector(".vbox");
        V.spot = document.createElement("div");
        V.spot.className = "spot";
        V.spot.setAttribute("aria-hidden", "true");
        box.appendChild(V.spot);
      });
      live().forEach(function(V) {
        if (V.scene && V.scene._s) frameSpot(V.scene._s, V.scene._s.step);
      });
    },
    camera: function() {},
    flow: function() {
      live().forEach(function(V) {
        if (V.flowed) return;
        V.flowed = true;
        all(V.svg, "path.e").forEach(function(p, pi) {
          var cls = (p.getAttribute("class") || "").split(/\s+/).filter(function(c) {
            return c && c !== "e" && c !== "slow";
          });
          var slow = /(^|\s)slow(\s|$)/.test(p.getAttribute("class") || "");
          var dur = slow ? 5.2 : 2.6, d = p.getAttribute("d");
          for (var i = 0; i < 3; i++) {
            var c = mk("circle", {
              r: 3.4,
              cx: 0,
              cy: 0,
              class: "pk " + cls.join(" ")
            });
            var m = mk("animateMotion", {
              dur: dur + "s",
              repeatCount: "indefinite",
              begin: "-" + (i * dur / 3).toFixed(2) + "s",
              path: d,
              calcMode: "linear"
            });
            c.appendChild(m);
            p.parentNode.insertBefore(c, p.nextSibling);
          }
        });
      });
    },
    layers: function() {
      live().forEach(function(V) {
        if (V.stack) return;
        var box = V.viz.querySelector(".vbox");
        var stack = document.createElement("div");
        stack.className = "vlayers";
        stack.setAttribute("aria-hidden", "true");
        var idx = [ 0 ];
        [ 1, 2, 3 ].forEach(function(k) {
          if (V.layers[k]) idx.push(k);
        });
        idx.forEach(function(k) {
          var lw = document.createElement("div");
          lw.className = "lw";
          lw.setAttribute("data-layer", k);
          var c = V.svg.cloneNode(true);
          c.setAttribute("class", "lay");
          all(c, ".wl, .pk, .spot").forEach(function(x) {
            x.parentNode.removeChild(x);
          });
          lw.appendChild(c);
          stack.appendChild(lw);
        });
        box.appendChild(stack);
        V.stack = stack;
      });
    },
    pop: function() {},
    pixels: function() {
      live().forEach(function(V, vi) {
        var defs = defsOf(V.svg), S = 28;
        [ 1, 2, 3 ].forEach(function(k) {
          if (!V.layers[k]) return;
          var id = "px-" + V.id + "-" + k;
          var mask = mk("mask", {
            id: id,
            maskUnits: "userSpaceOnUse",
            x: V.vb[0] - 20,
            y: V.vb[1] - 20,
            width: V.vb[2] + 40,
            height: V.vb[3] + 40,
            class: "pxm l" + k
          });
          var cols = Math.ceil((V.vb[2] + 40) / S), rows = Math.ceil((V.vb[3] + 40) / S), i = 0;
          for (var r = 0; r < rows; r++) for (var c = 0; c < cols; c++) {
            var cell = mk("rect", {
              x: V.vb[0] - 20 + c * S,
              y: V.vb[1] - 20 + r * S,
              width: S + .5,
              height: S + .5
            });
            cell.style.setProperty("--th", (rnd(vi * 1e3 + k * 311 + i++) * .85).toFixed(3));
            mask.appendChild(cell);
          }
          defs.appendChild(mask);
          V.svg.style.setProperty("--mk" + k, "url(#" + id + ")");
        });
      });
    }
  };
  function boxPct(V, f) {
    return {
      x: (f[0] - V.vb[0]) / V.vb[2] * 100,
      y: (f[1] - V.vb[1]) / V.vb[3] * 100,
      w: f[2] / V.vb[2] * 100,
      h: f[3] / V.vb[3] * 100
    };
  }
  function frameSpot(s, step) {
    if (root.getAttribute("data-anim") !== "spotlight" || step < 0) return;
    s.vizs.forEach(function(viz) {
      var V = vizs.filter(function(x) {
        return x.viz === viz;
      })[0];
      if (!V || !V.spot || !V.focus[step]) return;
      var b = boxPct(V, V.focus[step]);
      viz.style.setProperty("--fx", b.x.toFixed(2) + "%");
      viz.style.setProperty("--fy", b.y.toFixed(2) + "%");
      viz.style.setProperty("--fw", b.w.toFixed(2) + "%");
      viz.style.setProperty("--fh", b.h.toFixed(2) + "%");
    });
  }
  PFS.on("step", function(s, k) {
    frameSpot(s, k);
  });
  PFS.on("frame", function(s, st) {
    var anim = root.getAttribute("data-anim");
    if (anim === "wipe") {
      s.vizs.forEach(function(viz) {
        var V = vizs.filter(function(x) {
          return x.viz === viz;
        })[0];
        if (!V || !V.wp) return;
        [ 1, 2, 3 ].forEach(function(k) {
          var w = V.wp[k];
          if (!w) return;
          var t = st.t[k], W = V.vb[2] + 40;
          w.rect.setAttribute("width", (W * t).toFixed(1));
          var x = V.vb[0] - 20 + W * t;
          w.line.setAttribute("x1", x.toFixed(1));
          w.line.setAttribute("x2", x.toFixed(1));
          w.line.style.opacity = t > .003 && t < .997 ? "1" : "0";
        });
      });
    } else if (anim === "camera") {
      var q = st.p * (s.n - 1 + PFS.HOLD);
      var back = clamp((q - (s.n - 1 + .65)) / .4, 0, 1);
      s.vizs.forEach(function(viz) {
        var V = vizs.filter(function(x) {
          return x.viz === viz;
        })[0];
        if (!V || !V.focus.length) return;
        var u = clamp(st.u, 0, V.focus.length - 1), k = Math.min(V.focus.length - 2, Math.floor(u)), f = u - k;
        var a = V.focus[k], b = V.focus[Math.min(k + 1, V.focus.length - 1)];
        if (V.focus.length === 1) b = a;
        var box = [ 0, 1, 2, 3 ].map(function(i) {
          return a[i] + (b[i] - a[i]) * f;
        });
        var whole = [ V.vb[0], V.vb[1], V.vb[2], V.vb[3] ];
        var e = ease(back);
        box = box.map(function(v, i) {
          return v + (whole[i] - v) * e;
        });
        var p = boxPct(V, box);
        var z = clamp(Math.min(100 / p.w, 100 / p.h) * .9, 1, 2.3);
        var cx = clamp(50 - z * (p.x + p.w / 2), 100 - 100 * z, 0), cy = clamp(50 - z * (p.y + p.h / 2), 100 - 100 * z, 0);
        viz.style.setProperty("--cz", z.toFixed(3));
        viz.style.setProperty("--cx", cx.toFixed(2));
        viz.style.setProperty("--cy", cy.toFixed(2));
      });
    } else if (anim === "spotlight") {
      var off = st.u >= s.n - 1 - .001 && st.p > .9;
      s.vizs.forEach(function(viz) {
        viz.classList.toggle("spot-off", off);
      });
    }
  });
  function set(name) {
    if (NAMES.indexOf(name) < 0) name = "fade";
    root.setAttribute("data-anim", name);
    if (!done[name]) {
      done[name] = true;
      try {
        init[name]();
      } catch (e) {
        if (window.console) console.error(e);
      }
    }
    if (name !== "camera") live().forEach(function(V) {
      [ "--cx", "--cy", "--cz" ].forEach(function(p) {
        V.viz.style.removeProperty(p);
      });
    });
    if (name !== "spotlight") live().forEach(function(V) {
      V.viz.classList.remove("spot-off");
    });
    PFS.refresh();
    PFS.scenes.forEach(function(s) {
      if (s.step >= 0) {
        frameSpot(s, s.step);
        PFS.refresh();
      }
    });
    if (window.PFS && window.PFS.afterSet) window.PFS.afterSet(name);
  }
  PFS.setAnim = set;
  PFS.animNames = NAMES;
  if ("IntersectionObserver" in window) {
    var io = new IntersectionObserver(function(es) {
      es.forEach(function(e) {
        var svg = e.target;
        if (!svg.pauseAnimations) return;
        if (e.isIntersecting) svg.unpauseAnimations(); else svg.pauseAnimations();
      });
    }, {
      rootMargin: "10% 0px"
    });
    live().forEach(function(V) {
      io.observe(V.svg);
    });
  }
  set(root.getAttribute("data-anim"));
})();