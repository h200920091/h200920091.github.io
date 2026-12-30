(function() {
  "use strict";
  if (!window.PFBG || typeof PFBG.register !== "function") return;
  var PI = Math.PI, TAU = PI * 2;
  var sin = Math.sin, cos = Math.cos, floor = Math.floor, ceil = Math.ceil, exp = Math.exp, sqrt = Math.sqrt, abs = Math.abs, min = Math.min, max = Math.max;
  function clamp(v, a, b) {
    return v < a ? a : v > b ? b : v;
  }
  function mod(a, n) {
    return (a % n + n) % n;
  }
  function sstep(a, b, v) {
    var x = clamp((v - a) / (b - a), 0, 1);
    return x * x * (3 - 2 * x);
  }
  function hash(n) {
    n = Math.imul(n ^ n >>> 16, 2146121005);
    n = Math.imul(n ^ n >>> 15, 2221713035);
    return ((n ^ n >>> 16) >>> 0) / 4294967296;
  }
  function hh(i, k) {
    return hash(Math.imul(i + 4660, 2654435761) ^ Math.imul(k + 77, 2246822507));
  }
  function rgba(c, a) {
    a = a < 0 ? 0 : a > 1 ? 1 : a;
    return "rgba(" + c[0] + "," + c[1] + "," + c[2] + "," + Math.round(a * 4e3) / 4e3 + ")";
  }
  function layer(w, h, dpr) {
    var c = document.createElement("canvas");
    c.width = Math.max(1, Math.round(w * dpr));
    c.height = Math.max(1, Math.round(h * dpr));
    var x = c.getContext("2d");
    x.scale(c.width / Math.max(1, w), c.height / Math.max(1, h));
    return {
      c: c,
      x: x
    };
  }
  function monoFont() {
    var v = "";
    try {
      v = getComputedStyle(document.documentElement).getPropertyValue("--font-mono").trim();
    } catch (e) {}
    return v || 'ui-monospace, "SF Mono", Menlo, Consolas, monospace';
  }
  function whenFontsReady(cb) {
    try {
      if (document.fonts && document.fonts.ready && document.fonts.ready.then) document.fonts.ready.then(cb);
    } catch (e) {}
  }
  function ptrEase(env, st, dt) {
    var p = env.pointer, on = !!(p && p.active && env.fine);
    if (dt > 0) {
      if (on) {
        if (st.pa < .02) {
          st.px = p.x;
          st.py = p.y;
        }
        st.px += (p.x - st.px) * min(1, dt * 12);
        st.py += (p.y - st.py) * min(1, dt * 12);
        st.pa += (1 - st.pa) * min(1, dt * 5);
      } else st.pa -= st.pa * min(1, dt * 2.5);
    }
    return st.pa > .01;
  }
  function createPixels(env) {
    var ctx = env.ctx, W = 0, H = 0, dpr = 1, pitch = 15, size = 6, nx = 0, ny = 0, ox = 0, oy = 0;
    var base = null, hv = new Float32Array(0), cx = new Float32Array(0), cy = new Float32Array(0), cb = new Uint8Array(0), cn = 0;
    var NQ = 6, stN = [], stG = [], ptr = {
      pa: 0,
      px: 0,
      py: 0
    };
    function resize() {
      W = env.w;
      H = env.h;
      dpr = env.dpr;
      pitch = env.mobile ? 12 : 15;
      size = Math.round(pitch * .4);
      nx = floor(W / pitch);
      ny = floor(H / pitch);
      ox = (W - nx * pitch) / 2 + (pitch - size) / 2;
      oy = (H - ny * pitch) / 2 + (pitch - size) / 2;
      hv = new Float32Array(nx * ny);
      for (var i = 0; i < hv.length; i++) hv[i] = hh(i, 5);
      var cap = min(nx * ny, 4200);
      cx = new Float32Array(cap);
      cy = new Float32Array(cap);
      cb = new Uint8Array(cap);
      theme();
    }
    function theme() {
      if (!nx || !ny) return;
      var k = env.k, dark = env.tok.dark, ink = env.tok.rgb("ink"), gr = env.tok.rgb("green");
      var a0 = (dark ? .062 : .054) * k, i, j, idx = 0, a, q, last = -1, e;
      base = layer(W, H, dpr);
      for (j = 0; j < ny; j++) {
        e = .6 + .4 * (1 - j / ny);
        for (i = 0; i < nx; i++, idx++) {
          a = a0 * e * (.8 + .4 * hv[idx]);
          q = Math.round(a * 4e3);
          if (q !== last) {
            base.x.fillStyle = rgba(ink, q / 4e3);
            last = q;
          }
          base.x.fillRect(ox + i * pitch, oy + j * pitch, size, size);
        }
      }
      var mN = (dark ? .1 : .07) * k, mG = (dark ? .32 : .2) * k;
      for (q = 0; q < NQ; q++) {
        stN[q] = rgba(ink, mN * (q + 1) / NQ);
        stG[q] = rgba(gr, mG * (q + 1) / NQ);
      }
    }
    function add(x, y, b) {
      if (cn < cb.length) {
        cx[cn] = x;
        cy[cn] = y;
        cb[cn] = b;
        cn++;
      }
    }
    function frame(t, dt) {
      if (!base) return;
      var i, j, x, y, d, w, h, idx, b, xcy, i0, i1, per = 26, skew = .3;
      ctx.drawImage(base.c, 0, 0, W, H);
      cn = 0;
      var span = W + H * skew + 1100, xc = -500 + mod(t / per, 1) * span;
      for (j = 0; j < ny; j++) {
        y = oy + j * pitch;
        xcy = xc + skew * (y + size * .5);
        i0 = max(0, floor((xcy - 780 - ox) / pitch));
        i1 = min(nx - 1, ceil((xcy + 200 - ox) / pitch));
        for (i = i0; i <= i1; i++) {
          x = ox + i * pitch;
          d = x + size * .5 - xcy;
          w = d >= 0 ? exp(-(d * d) / 7200) : exp(d / 300);
          if (w < .06) continue;
          idx = j * nx + i;
          h = hv[idx];
          if (h < .4) add(x, y, NQ + min(NQ - 1, floor(w * NQ))); else add(x, y, min(NQ - 1, floor(w * (.35 + .65 * h) * NQ)));
        }
      }
      if (ptrEase(env, ptr, dt)) {
        var R = 130, pxx = ptr.px, pyy = ptr.py, j0 = max(0, floor((pyy - R - oy) / pitch)), j1 = min(ny - 1, ceil((pyy + R - oy) / pitch));
        var k0 = max(0, floor((pxx - R - ox) / pitch)), k1 = min(nx - 1, ceil((pxx + R - ox) / pitch)), f;
        for (j = j0; j <= j1; j++) for (i = k0; i <= k1; i++) {
          x = ox + i * pitch;
          y = oy + j * pitch;
          d = sqrt((x + size * .5 - pxx) * (x + size * .5 - pxx) + (y + size * .5 - pyy) * (y + size * .5 - pyy));
          if (d >= R) continue;
          f = 1 - d / R;
          f = f * f * ptr.pa;
          if (f < .06) continue;
          add(x, y, NQ + min(NQ - 1, floor(f * NQ)));
        }
      }
      for (b = 0; b < NQ * 2; b++) {
        var started = false;
        for (i = 0; i < cn; i++) {
          if (cb[i] !== b) continue;
          if (!started) {
            ctx.fillStyle = b < NQ ? stN[b] : stG[b - NQ];
            started = true;
          }
          ctx.fillRect(cx[i], cy[i], size, size);
        }
      }
    }
    return {
      frame: frame,
      resize: resize,
      theme: theme,
      destroy: function() {
        base = null;
      }
    };
  }
  var GLOW_COL = {
    light: [ [ 22, 163, 74 ], [ 96, 156, 186 ], [ 236, 190, 132 ] ],
    dark: [ [ 40, 200, 120 ], [ 58, 108, 170 ], [ 138, 96, 188 ] ]
  };
  var GLOW_AL = {
    light: [ .2, .15, .17 ],
    dark: [ .19, .16, .13 ]
  };
  function createGlow(env) {
    var ctx = env.ctx, W = 0, H = 0, spr = [], pat = null, dk = null;
    var BX = [ .82, .13, .6 ], BY = [ .18, .58, 1 ];
    var AX = [ .21, .16, .24 ], AY = [ .12, .22, .09 ];
    var TX = [ 31, 27, 38 ], TY = [ 24, 34, 28 ];
    var TR = [ 23, 31, 27 ], TS = [ 36, 25, 44 ], TA = [ 47, 39, 52 ], TB = [ 21, 28, 24 ];
    function sprite(c) {
      var cv = document.createElement("canvas");
      cv.width = cv.height = 256;
      var x = cv.getContext("2d"), g = x.createRadialGradient(128, 128, 0, 128, 128, 128);
      g.addColorStop(0, rgba(c, 1));
      g.addColorStop(.18, rgba(c, .82));
      g.addColorStop(.38, rgba(c, .46));
      g.addColorStop(.58, rgba(c, .2));
      g.addColorStop(.78, rgba(c, .06));
      g.addColorStop(1, rgba(c, 0));
      x.fillStyle = g;
      x.fillRect(0, 0, 256, 256);
      return cv;
    }
    function resize() {
      W = env.w;
      H = env.h;
      if (!spr.length) theme();
    }
    function theme() {
      dk = !!env.tok.dark;
      var cols = dk ? GLOW_COL.dark : GLOW_COL.light, i;
      spr = [];
      for (i = 0; i < 3; i++) spr.push(sprite(cols[i]));
      var N = 160, cv = document.createElement("canvas");
      cv.width = cv.height = N;
      var x = cv.getContext("2d"), im = x.createImageData(N, N), d = im.data, p, v;
      for (i = 0; i < N * N; i++) {
        p = i * 4;
        v = hash(i * 7 + 3) < .5 ? 0 : 255;
        d[p] = d[p + 1] = d[p + 2] = dk ? v ? 255 : 20 : v ? 255 : 30;
        d[p + 3] = (dk ? 8 : 7) + floor(hash(i * 11 + 5) * 6);
      }
      x.putImageData(im, 0, 0);
      pat = ctx.createPattern(cv, "repeat");
    }
    function frame(t) {
      if (!spr.length) return;
      var k = env.k, al = dk ? GLOW_AL.dark : GLOW_AL.light, i, cxx, cyy, r, sx, ang, tt = (t - 9) * TAU;
      var R = max(W, H), S = sqrt(W * H);
      for (i = 0; i < 3; i++) {
        cxx = W * BX[i] + AX[i] * S * sin(tt / TX[i]);
        cyy = H * BY[i] + AY[i] * S * sin(tt / TY[i]);
        r = R * (.52 + .045 * sin(tt / TR[i]));
        sx = 1 + .17 * sin(tt / TS[i]);
        ang = .55 * sin(tt / TA[i]);
        ctx.globalAlpha = min(1, al[i] * k * (1 + .1 * sin(tt / TB[i])));
        ctx.save();
        ctx.translate(cxx, cyy);
        ctx.rotate(ang);
        ctx.scale(sx, 1 / sx);
        ctx.drawImage(spr[i], -r, -r, r * 2, r * 2);
        ctx.restore();
      }
      if (pat) {
        ctx.globalAlpha = min(1, .85 * k);
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.fillStyle = pat;
        ctx.fillRect(0, 0, env.canvas.width, env.canvas.height);
      }
    }
    return {
      frame: frame,
      resize: resize,
      theme: theme,
      destroy: function() {
        spr = [];
        pat = null;
      }
    };
  }
  function createBinary(env) {
    var ctx = env.ctx, W = 0, H = 0, dpr = 1, fs = 12, rowH = 26, tokW = 58, pitchX = 80, nTok = 0, nRows = 0, stripW = 0, font = monoFont();
    var strip = null, vig = null, bits = [], rowDir = [], rowSpd = [], rowA = [], rowPh = [], flipAcc = 0, ptr = {
      pa: 0,
      px: 0,
      py: 0
    };
    var G = "rgba(0,0,0,0)", gbase = [ 0, 0, 0 ], inkc = [ 0, 0, 0 ], built = false;
    var SLOT = .55, DUR = 3;
    function tokStr(b) {
      return (b + 256).toString(2).slice(1);
    }
    function drawTok(r, j) {
      var sx = strip.x, x = j * pitchX;
      sx.clearRect(x - 1, r * rowH, pitchX, rowH);
      sx.fillText(tokStr(bits[r][j]), x, r * rowH + rowH * .72);
    }
    function build() {
      var r, j;
      W = env.w;
      H = env.h;
      dpr = env.dpr;
      font = monoFont();
      fs = env.mobile ? 11 : 12;
      rowH = env.mobile ? 22 : 26;
      var sc = document.createElement("canvas").getContext("2d");
      sc.font = fs + "px " + font;
      tokW = sc.measureText("00000000").width || fs * 4.8;
      pitchX = Math.round(tokW * 1.42);
      nTok = ceil((W + pitchX * 2) / pitchX) + 2;
      stripW = nTok * pitchX;
      nRows = ceil(H / rowH) + 1;
      strip = layer(stripW, nRows * rowH, dpr);
      strip.x.font = fs + "px " + font;
      strip.x.textBaseline = "alphabetic";
      strip.x.fillStyle = rgba(env.tok.rgb("ink"), 1);
      bits = [];
      rowDir = [];
      rowSpd = [];
      rowA = [];
      rowPh = [];
      var dark = env.tok.dark, k = env.k;
      for (r = 0; r < nRows; r++) {
        bits[r] = new Uint8Array(nTok);
        for (j = 0; j < nTok; j++) {
          bits[r][j] = floor(hh(r * 977 + j, 21) * 256);
          drawTok(r, j);
        }
        rowDir[r] = r % 2 ? 1 : -1;
        rowSpd[r] = 7 + 11 * hh(r, 3);
        rowPh[r] = hh(r, 9) * stripW;
        rowA[r] = (.074 + .05 * hh(r, 4)) * (hh(r, 6) < .18 ? .55 : 1) * (dark ? 1.22 : 1) * k;
      }
      vig = layer(W, H, dpr);
      var vx = vig.x, vg;
      vx.save();
      vx.translate(W * .5, H * .5);
      vx.scale(W / H, 1);
      vg = vx.createRadialGradient(0, 0, 0, 0, 0, H * .62 * 1.15);
      vg.addColorStop(0, "rgba(0,0,0,0.26)");
      vg.addColorStop(.39, "rgba(0,0,0,0.32)");
      vg.addColorStop(.78, "rgba(0,0,0,0.95)");
      vg.addColorStop(1, "rgba(0,0,0,1)");
      vx.fillStyle = vg;
      vx.fillRect(-W * 2, -H * 2, W * 4, H * 4);
      vx.restore();
      vx.globalCompositeOperation = "destination-in";
      vg = vx.createLinearGradient(0, 0, 0, H);
      vg.addColorStop(0, "rgba(0,0,0,0.35)");
      vg.addColorStop(min(1, 96 / H), "rgba(0,0,0,1)");
      vg.addColorStop(1, "rgba(0,0,0,1)");
      vx.fillStyle = vg;
      vx.fillRect(0, 0, W, H);
      built = true;
    }
    function resize() {
      build();
    }
    function theme() {
      build();
    }
    function rowX(r, t) {
      return -mod(rowDir[r] * rowSpd[r] * t + rowPh[r], stripW);
    }
    function frame(t, dt) {
      if (!built) return;
      var r, j, e, e0, e1, age, x, y, a, x0, rowPx = strip.c.height / nRows, spw = strip.c.width;
      var k = env.k, dark = env.tok.dark, gr = env.tok.rgb("green");
      if (dt > 0) {
        flipAcc += dt * 2.2;
        while (flipAcc >= 1) {
          flipAcc -= 1;
          r = floor(env.rand() * nRows);
          j = floor(env.rand() * nTok);
          bits[r][j] ^= 1 << floor(env.rand() * 8);
          drawTok(r, j);
        }
      }
      for (r = 0; r < nRows; r++) {
        ctx.globalAlpha = min(1, rowA[r] * (.82 + .18 * sin(t * .33 + r * .55)));
        x0 = rowX(r, t);
        y = r * rowH;
        ctx.drawImage(strip.c, 0, r * rowPx, spw, rowPx, x0, y, stripW, rowH);
        if (x0 + stripW < W) ctx.drawImage(strip.c, 0, r * rowPx, spw, rowPx, x0 + stripW, y, stripW, rowH);
      }
      ctx.globalAlpha = 1;
      ctx.font = fs + "px " + font;
      ctx.textBaseline = "alphabetic";
      e1 = floor(t / SLOT);
      e0 = floor((t - DUR) / SLOT);
      for (e = e0; e <= e1; e++) {
        age = t - e * SLOT;
        if (age < 0 || age > DUR) continue;
        r = floor(hh(e, 31) * nRows);
        j = floor(hh(e, 32) * nTok);
        x = j * pitchX + rowX(r, t);
        if (x < -tokW) x += stripW;
        if (x > W) continue;
        a = sin(PI * age / DUR);
        a = a * a * (dark ? .36 : .3) * k;
        ctx.fillStyle = rgba(gr, a);
        ctx.fillText(tokStr(bits[r][j]), x, r * rowH + rowH * .72);
      }
      if (ptrEase(env, ptr, dt)) {
        var R = 150, pr0 = max(0, floor((ptr.py - R) / rowH)), pr1 = min(nRows - 1, floor((ptr.py + R) / rowH)), cxm, cym, d, f;
        for (r = pr0; r <= pr1; r++) {
          x0 = rowX(r, t);
          cym = r * rowH + rowH * .5;
          for (j = floor((ptr.px - R - x0) / pitchX) - 1; j <= ceil((ptr.px + R - x0) / pitchX) + 1; j++) {
            var jj = mod(j, nTok);
            x = j * pitchX + x0;
            if (x + stripW < W && x < 0) x += stripW;
            cxm = x + tokW * .5;
            d = sqrt((cxm - ptr.px) * (cxm - ptr.px) + (cym - ptr.py) * (cym - ptr.py));
            if (d >= R) continue;
            f = 1 - d / R;
            f = f * f * ptr.pa * (dark ? .42 : .34) * k;
            if (f < .01) continue;
            ctx.fillStyle = rgba(gr, f);
            ctx.fillText(tokStr(bits[r][jj]), x, r * rowH + rowH * .72);
          }
        }
      }
      if (vig) {
        ctx.globalAlpha = 1;
        ctx.globalCompositeOperation = "destination-in";
        ctx.drawImage(vig.c, 0, 0, W, H);
        ctx.globalCompositeOperation = "source-over";
      }
    }
    whenFontsReady(function() {
      if (built) build();
    });
    return {
      frame: frame,
      resize: resize,
      theme: theme,
      destroy: function() {
        strip = null;
        vig = null;
        built = false;
      }
    };
  }
  var DIFF = [ [ "@", "events/publish.py" ], [ " ", "def record_event(req, event):" ], [ "-", "    db.analytics.insert(event)              # runs inside the request" ], [ "+", "    with db.transaction():" ], [ "+", "        db.outbox.insert(event)             # same transaction as the write" ], [ " ", "    return Response(status=202)" ], [ " ", "" ], [ "@", "outbox/relay.py" ], [ "+", "def relay(batch=500):" ], [ "+", '    rows = db.outbox.claim(batch, lease="30s")' ], [ "+", "    for row in rows:" ], [ "+", "        topic.publish(row.payload, key=row.id)" ], [ "+", "    db.outbox.mark_sent(rows)" ], [ " ", "" ], [ "@", "cutover/compare.py" ], [ " ", 'def compare(old, new, window="7d"):' ], [ " ", "    rows = sample(old, new, window)" ], [ " ", "    bad = [r for r in rows if r.old != r.new]" ], [ "-", "    return len(bad) == 0" ], [ "+", "    report(mismatched=len(bad), total=len(rows))" ], [ "+", "    return not bad" ], [ " ", "" ], [ "@", "alerts/rules.yaml" ], [ "-", "- alert: job_failed" ], [ "-", "  expr: job_failures_total > 0" ], [ "+", "- alert: events_lost" ], [ "+", "  expr: increase(events_dropped_total[5m]) > 0" ], [ "+", "  severity: page" ], [ "+", "- alert: queue_stuck" ], [ "+", "  expr: queue_oldest_age_seconds > 600" ], [ "+", "  severity: warn" ], [ " ", "" ], [ "@", "search/query.py" ], [ "-", "def search(q):" ], [ "-", '    return es.search(index="items", body=build_query(q))' ], [ "+", "def search(q):" ], [ "+", "    return db.execute(FTS_QUERY, [q, LIMIT])   # full-text search in the database" ], [ " ", "" ], [ "@", "sync/webhook.py" ], [ "+", "def on_change(payload):" ], [ "+", "    if seen(payload.id, payload.version):" ], [ "+", "        return                              # idempotent: same change, same result" ], [ "+", "    apply(payload)" ], [ "+", "    mark_seen(payload.id, payload.version)" ], [ " ", "" ], [ "@", "flags/cutover.py" ], [ " ", "if compare(old, new).mismatched == 0:" ], [ "+", '    flags.enable("new_pipeline", percent=100)' ], [ "+", '    old.retire(after="7d")' ], [ " ", "" ] ];
  function createDiff(env) {
    var ctx = env.ctx, W = 0, H = 0, dpr = 1, LH = 21, fs = 13, Wc = 800, Hs = 0, x0 = 0, spT = null, spB = null, mask = null, font = monoFont(), speed = 9, off = 0;
    function soften(src, w, h, f) {
      var s = layer(w / f, h / f, dpr), o = layer(w, h, dpr);
      s.x.imageSmoothingEnabled = true;
      s.x.imageSmoothingQuality = "high";
      o.x.imageSmoothingEnabled = true;
      o.x.imageSmoothingQuality = "high";
      s.x.drawImage(src, 0, 0, w / f, h / f);
      o.x.drawImage(s.c, 0, 0, w, h);
      return o;
    }
    function build() {
      W = env.w;
      H = env.h;
      dpr = env.dpr;
      font = monoFont();
      fs = env.mobile ? 12 : 13;
      LH = env.mobile ? 19 : 21;
      Wc = env.mobile ? max(360, W + 40) : max(420, min(800, floor(W * .58)));
      x0 = env.mobile ? -20 : W - Wc - floor(W * .03);
      Hs = (DIFF.length + 2) * LH;
      var ink = env.tok.rgb("ink"), gr = env.tok.rgb("green"), gy = env.tok.rgb("grey");
      var bl = layer(Wc, Hs, dpr), tl = layer(Wc, Hs, dpr), b = bl.x, x = tl.x;
      var i, row, kind, text, y, ci, code, com, w, nw, bar = b.createLinearGradient(0, 0, Wc, 0);
      bar.addColorStop(0, rgba(gr, .55));
      bar.addColorStop(.55, rgba(gr, .32));
      bar.addColorStop(1, rgba(gr, 0));
      x.font = fs + "px " + font;
      x.textBaseline = "alphabetic";
      nw = x.measureText("0").width || fs * .6;
      for (i = 0; i < DIFF.length; i++) {
        row = DIFF[i];
        kind = row[0];
        text = row[1];
        y = (i + 1) * LH;
        if (kind === "@") {
          x.globalAlpha = .9;
          x.fillStyle = rgba(gy, 1);
          x.fillText("@@  " + text + "  @@", 12 + nw * 7, y);
          continue;
        }
        if (kind === "+") {
          b.fillStyle = bar;
          b.fillRect(0, y - LH + 5, Wc, LH);
        }
        x.globalAlpha = .6;
        x.fillStyle = rgba(gy, 1);
        x.fillText(String(i + 1), 12, y);
        x.globalAlpha = 1;
        x.fillStyle = kind === "+" ? rgba(gr, 1) : rgba(ink, kind === "-" ? .75 : 1);
        x.fillText(kind === " " ? "" : kind, 12 + nw * 5, y);
        ci = text.indexOf("  #");
        code = ci >= 0 ? text.slice(0, ci) : text;
        com = ci >= 0 ? text.slice(ci) : "";
        x.fillText(code, 12 + nw * 7, y);
        w = x.measureText(code).width;
        if (kind === "-" && code.trim()) {
          x.globalAlpha = .7;
          x.fillRect(12 + nw * 7, y - fs * .32, w, 1);
          x.globalAlpha = 1;
        }
        if (com) {
          x.fillStyle = rgba(gy, 1);
          x.globalAlpha = .9;
          x.fillText(com, 12 + nw * 7 + w, y);
          x.globalAlpha = 1;
        }
      }
      x.globalAlpha = 1;
      spB = soften(bl.c, Wc, Hs, 2);
      spT = soften(tl.c, Wc, Hs, env.mobile ? 2 : 3);
      mask = layer(W, H, dpr);
      var m = mask.x, g;
      m.fillStyle = "#000";
      m.fillRect(0, 0, W, H);
      m.globalCompositeOperation = "destination-in";
      g = m.createLinearGradient(x0, 0, x0 + Wc, 0);
      g.addColorStop(0, "rgba(0,0,0,0)");
      g.addColorStop(min(.35, 200 / Wc), "rgba(0,0,0,1)");
      g.addColorStop(max(.65, 1 - 150 / Wc), "rgba(0,0,0,1)");
      g.addColorStop(1, "rgba(0,0,0,0)");
      m.fillStyle = g;
      m.fillRect(0, 0, W, H);
      g = m.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, "rgba(0,0,0,0)");
      g.addColorStop(min(.3, 120 / H), "rgba(0,0,0,1)");
      g.addColorStop(max(.7, 1 - 120 / H), "rgba(0,0,0,1)");
      g.addColorStop(1, "rgba(0,0,0,0)");
      m.fillStyle = g;
      m.fillRect(0, 0, W, H);
    }
    function frame(t) {
      if (!spT) return;
      var k = env.k, dark = env.tok.dark, Ab = (dark ? .16 : .13) * k * (env.mobile ? .7 : 1), At = Ab * 2, c, y0;
      off = mod(t * speed, Hs);
      for (c = 0; c < 2; c++) {
        y0 = c * Hs - off;
        if (y0 > H || y0 + Hs < 0) continue;
        ctx.globalAlpha = min(1, Ab);
        ctx.drawImage(spB.c, x0, y0, Wc, Hs);
        ctx.globalAlpha = min(1, At);
        ctx.drawImage(spT.c, x0, y0, Wc, Hs);
      }
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = "destination-in";
      ctx.drawImage(mask.c, 0, 0, W, H);
      ctx.globalCompositeOperation = "source-over";
    }
    whenFontsReady(function() {
      if (spT) build();
    });
    return {
      frame: frame,
      resize: build,
      theme: build,
      destroy: function() {
        spT = null;
        spB = null;
        mask = null;
      }
    };
  }
  var LABELS = [ "api", "queue", "db", "cache", "worker", "gateway", "sync", "search", "alerts", "jobs" ];
  function createTraces(env) {
    var ctx = env.ctx, W = 0, H = 0, dpr = 1, tr = [], lay = null, font = monoFont();
    var TAIL = 150, PUL = [ [ 140, .07 ], [ 90, .12 ], [ 50, .22 ], [ 20, .4 ] ];
    function gen() {
      tr = [];
      var nT = env.mobile ? 6 : 9, i, g, x, y, dir, pts, L, jog, n, cum, tot, p, s, labelAt;
      for (i = 0; i < nT; i++) {
        dir = hh(i, 1) < .5 ? 1 : -1;
        y = Math.round(H * (.06 + .88 * (i + .12 + .76 * hh(i, 2)) / nT)) + .5;
        x = dir > 0 ? -40 : W + 40;
        pts = [ x, y ];
        g = 0;
        while ((dir > 0 ? x < W + 40 : x > -40) && g < 44) {
          g++;
          L = 110 + hh(i * 53 + g, 3) * 290;
          x += dir * L;
          pts.push(x, y);
          if (hh(i * 53 + g, 4) < .8) {
            jog = (22 + hh(i * 53 + g, 5) * 66) * (hh(i * 53 + g, 6) < .5 ? -1 : 1);
            if (y + jog < 28 || y + jog > H - 28) jog = -jog;
            x += dir * abs(jog);
            y = Math.round(y + jog) + .5;
            pts.push(x, y);
          }
        }
        n = pts.length / 2;
        cum = new Float32Array(n);
        tot = 0;
        for (p = 1; p < n; p++) {
          tot += sqrt((pts[p * 2] - pts[p * 2 - 2]) * (pts[p * 2] - pts[p * 2 - 2]) + (pts[p * 2 + 1] - pts[p * 2 - 1]) * (pts[p * 2 + 1] - pts[p * 2 - 1]));
          cum[p] = tot;
        }
        s = new Path2D;
        s.moveTo(pts[0], pts[1]);
        for (p = 1; p < n; p++) s.lineTo(pts[p * 2], pts[p * 2 + 1]);
        labelAt = 2 + floor(hh(i, 11) * max(1, n - 4));
        tr.push({
          pts: pts,
          n: n,
          cum: cum,
          tot: tot,
          path: s,
          per: 13 + 10 * hh(i, 7),
          ph: hh(i, 8) * 40,
          label: LABELS[floor(hh(i, 12) * LABELS.length)],
          la: labelAt
        });
      }
    }
    function gutters() {
      var L = W, R = 0, els, i, r;
      try {
        els = document.querySelectorAll("main h1, main h2, main h3, main p, main li, main a, main button, header a, header button");
        for (i = 0; i < els.length; i++) {
          r = els[i].getBoundingClientRect();
          if (r.width < 2 || r.height < 2) continue;
          if (r.left < L) L = r.left;
          if (r.right > R) R = r.right;
        }
      } catch (e) {}
      return R > L ? {
        L: L,
        R: R
      } : {
        L: 0,
        R: W
      };
    }
    function paint() {
      lay = layer(W, H, dpr);
      var x = lay.x, ink = env.tok.rgb("ink"), dark = env.tok.dark, k = env.k, i, p, q, t, ax, ay, gt = gutters(), tw, m, pp, placed = [], j, ok;
      x.lineWidth = 1;
      x.lineJoin = "round";
      x.lineCap = "round";
      x.font = (env.mobile ? 9 : 10) + "px " + font;
      x.textBaseline = "middle";
      for (i = 0; i < tr.length; i++) {
        t = tr[i];
        x.strokeStyle = rgba(ink, (dark ? .085 : .07) * k);
        x.stroke(t.path);
        x.fillStyle = rgba(ink, 1);
        for (p = 1; p < t.n - 1; p++) {
          ax = t.pts[p * 2];
          ay = t.pts[p * 2 + 1];
          if (ax < 0 || ax > W) continue;
          x.strokeStyle = rgba(ink, (dark ? .15 : .12) * k);
          x.beginPath();
          x.arc(ax, ay, 2.4, 0, TAU);
          x.stroke();
        }
        tw = x.measureText(t.label).width;
        for (m = 0; m < t.n - 2; m++) {
          pp = 1 + (t.la + m) % (t.n - 2);
          ax = t.pts[pp * 2];
          ay = t.pts[pp * 2 + 1];
          if (env.mobile) break;
          if (ax >= 14 && ax + 10 + tw <= gt.L - 10 || ax - 4 >= gt.R + 10 && ax + 10 + tw <= W - 8) {
            for (ok = true, j = 0; j < placed.length; j++) if (abs(placed[j][0] - ay) < 16 && ax - 4 < placed[j][2] + 8 && ax + 10 + tw > placed[j][1] - 8) ok = false;
            if (!ok) continue;
            placed.push([ ay, ax - 4, ax + 10 + tw ]);
            x.strokeStyle = rgba(ink, (dark ? .2 : .15) * k);
            x.strokeRect(ax - 4, ay - 4, 8, 8);
            x.fillStyle = rgba(ink, (dark ? .26 : .2) * k);
            x.fillText(t.label, ax + 10, ay + .5);
            break;
          }
        }
      }
    }
    function resize() {
      W = env.w;
      H = env.h;
      dpr = env.dpr;
      font = monoFont();
      gen();
      paint();
    }
    function theme() {
      if (tr.length) paint();
    }
    function pointAt(t, d) {
      var p = 1;
      while (p < t.n - 1 && t.cum[p] < d) p++;
      var d0 = t.cum[p - 1], f = t.cum[p] > d0 ? (d - d0) / (t.cum[p] - d0) : 0;
      return [ t.pts[p * 2 - 2] + (t.pts[p * 2] - t.pts[p * 2 - 2]) * f, t.pts[p * 2 - 1] + (t.pts[p * 2 + 1] - t.pts[p * 2 - 1]) * f ];
    }
    function frame(t) {
      if (!lay) return;
      var k = env.k, dark = env.tok.dark, gr = env.tok.rgb("green"), i, j, s, pos, hd;
      ctx.drawImage(lay.c, 0, 0, W, H);
      ctx.lineWidth = 1.6;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      for (i = 0; i < tr.length; i++) {
        s = tr[i];
        pos = mod(t + s.ph, s.per) / s.per * (s.tot + TAIL * 2) - TAIL;
        for (j = 0; j < PUL.length; j++) {
          ctx.setLineDash([ PUL[j][0], 1e6 ]);
          ctx.lineDashOffset = PUL[j][0] - pos;
          ctx.strokeStyle = rgba(gr, PUL[j][1] * (dark ? 1.25 : 1) * k * 1.5);
          ctx.stroke(s.path);
        }
        ctx.setLineDash([]);
        if (pos > 0 && pos < s.tot) {
          hd = pointAt(s, pos);
          ctx.fillStyle = rgba(gr, .55 * (dark ? 1.15 : 1) * min(1.2, k));
          ctx.beginPath();
          ctx.arc(hd[0], hd[1], 2.3, 0, TAU);
          ctx.fill();
        }
      }
    }
    return {
      frame: frame,
      resize: resize,
      theme: theme,
      destroy: function() {
        tr = [];
        lay = null;
      }
    };
  }
  PFBG.register({
    id: "pixels",
    group: "calm",
    knock: 0,
    quiet: 0,
    gain: 1,
    name: {
      en: "Pixels",
      zh: "方格"
    },
    note: {
      en: "The hero squares across the whole page; a green sweep passes now and then.",
      zh: "首屏的方格鋪滿整頁，偶爾有一道綠色掃過。"
    },
    create: createPixels
  });
  PFBG.register({
    id: "glow",
    group: "calm",
    knock: 0,
    quiet: 0,
    gain: 1,
    name: {
      en: "Glow",
      zh: "柔光"
    },
    note: {
      en: "Soft colour that drifts and breathes, with a fine grain.",
      zh: "緩緩飄移、起伏的柔和色彩，帶一點細顆粒。"
    },
    create: createGlow
  });
  PFBG.register({
    id: "binary",
    group: "code",
    knock: 0,
    quiet: 0,
    gain: 1,
    name: {
      en: "Binary",
      zh: "二進位"
    },
    note: {
      en: "Rows of bytes drifting sideways, clearest at the edges; a few glow green.",
      zh: "一排排位元組緩緩橫移，越靠邊越清楚，偶爾有幾組亮起綠色。"
    },
    create: createBinary
  });
  PFBG.register({
    id: "diff",
    group: "code",
    knock: 0,
    quiet: 0,
    gain: 1,
    name: {
      en: "Code change",
      zh: "程式碼變更"
    },
    note: {
      en: "A code change scrolling slowly, softly out of focus.",
      zh: "緩緩捲動、微微失焦的程式碼變更。"
    },
    create: createDiff
  });
  PFBG.register({
    id: "traces",
    group: "systems",
    knock: 0,
    quiet: 0,
    gain: 1,
    name: {
      en: "Traces",
      zh: "線路"
    },
    note: {
      en: "Circuit-like lines with small pulses of data.",
      zh: "像電路板的線路，上面有小小的資料脈衝。"
    },
    create: createTraces
  });
})();