(function() {
  "use strict";
  var bar = document.querySelector(".top-bar");
  if (!bar) return;
  var root = document.documentElement;
  var STUCK_AT = 24;
  var HIDE_AFTER = 120;
  var DOWN = 10, UP = 14;
  var ZONE = 56;
  var LEAVE_DELAY = 450;
  var css = document.createElement("style");
  css.id = "pf-topbar-style";
  css.textContent = [ ".top-bar{position:sticky;top:0;z-index:100;transition:transform .3s cubic-bezier(.22,.8,.3,1)}", '.top-bar::before{content:"";position:absolute;inset:0;z-index:-1;pointer-events:none;opacity:0;transition:opacity .25s;background:var(--paper);', "background:color-mix(in srgb,var(--paper) 80%,transparent);-webkit-backdrop-filter:blur(14px) saturate(1.3);backdrop-filter:blur(14px) saturate(1.3);box-shadow:0 1px 0 var(--rule)}", ".top-bar.is-stuck::before{opacity:1}", ".top-bar.is-hidden{transform:translateY(calc(-100% - 2px))}", "@media (prefers-reduced-motion:reduce){.top-bar,.top-bar::before{transition:none}}", "@media print{.top-bar{position:static}.top-bar::before{display:none}}" ].join("\n");
  document.head.appendChild(css);
  var hidden = false, stuck = false, lastY = 0, run = 0;
  var pointerInside = false, forceHide = false, suppressUntil = 0, leaveT = 0;
  var touchLike = false;
  try {
    touchLike = window.matchMedia("(hover: none)").matches;
  } catch (e) {}
  function y() {
    return window.pageYOffset || root.scrollTop || 0;
  }
  function menuOpen() {
    var b = document.getElementById("pf-bgbtn");
    return !!b && b.getAttribute("aria-expanded") === "true";
  }
  function kbFocus() {
    try {
      return !!bar.querySelector(":focus-visible");
    } catch (e) {
      return false;
    }
  }
  function canHide() {
    return y() > HIDE_AFTER && !menuOpen() && !kbFocus() && (forceHide || touchLike || !pointerInside);
  }
  function show() {
    clearTimeout(leaveT);
    if (hidden) {
      hidden = false;
      bar.classList.remove("is-hidden");
    }
  }
  function hide() {
    if (!hidden && canHide()) {
      hidden = true;
      bar.classList.add("is-hidden");
    }
  }
  function later() {
    clearTimeout(leaveT);
    leaveT = setTimeout(hide, LEAVE_DELAY);
  }
  function onScroll() {
    var cy = y(), dy = cy - lastY;
    lastY = cy;
    var s = cy > STUCK_AT;
    if (s !== stuck) {
      stuck = s;
      bar.classList.toggle("is-stuck", s);
    }
    if (cy <= HIDE_AFTER) {
      forceHide = false;
      run = 0;
      show();
      return;
    }
    if (dy === 0) return;
    if (dy > 0 === run > 0) run += dy; else run = dy;
    if (run > DOWN) hide(); else if (touchLike && run < -UP) show();
  }
  window.addEventListener("scroll", onScroll, {
    passive: true
  });
  bar.addEventListener("pointerenter", function(e) {
    if (e.pointerType === "touch") return;
    pointerInside = true;
    clearTimeout(leaveT);
  });
  bar.addEventListener("pointerleave", function(e) {
    if (e.pointerType === "touch") return;
    pointerInside = false;
    later();
  });
  document.addEventListener("pointermove", function(e) {
    if (e.pointerType === "touch") return;
    if (e.clientY <= ZONE && performance.now() >= suppressUntil) {
      forceHide = false;
      show();
    }
  }, {
    passive: true
  });
  if (window.MutationObserver) {
    new MutationObserver(function() {
      if (!menuOpen()) later();
    }).observe(bar, {
      subtree: true,
      attributes: true,
      attributeFilter: [ "aria-expanded" ]
    });
  }
  bar.addEventListener("focusin", function() {
    if (kbFocus()) show();
  });
  bar.addEventListener("focusout", function() {
    setTimeout(function() {
      if (!kbFocus()) later();
    }, 0);
  });
  bar.addEventListener("click", function(e) {
    var a = e.target.closest && e.target.closest('a[href^="#"]');
    if (a) {
      forceHide = true;
      pointerInside = false;
      suppressUntil = performance.now() + 1200;
    }
  });
  lastY = y();
  onScroll();
})();