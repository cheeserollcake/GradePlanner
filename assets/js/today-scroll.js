/*
 * 오늘 날짜 구역을 화면 맨 위로 (월간 시간표·반별 일정·강좌별 시간표·특별실 시간표)
 *  - 페이지가 오늘 칸에 data-today 속성을 붙이면, 처음 나타날 때 그 칸이 위쪽 고정 머리줄(메뉴·요일 줄) 바로 아래에 오도록 스크롤합니다.
 *  - 자료가 늦게 들어오거나 글꼴·폭이 바뀌어 표 높이가 달라져도 같은 위치로 다시 맞춥니다.
 *  - 사용자가 스크롤·클릭·키보드를 쓰면 그때부터는 더 이상 움직이지 않습니다(달·반을 바꿔도 그대로).
 */
(function () {
  var active = true, timer = null, spacer = null;
  var STICKY = 'header, thead, thead th, .sticky, [class*="sticky-header"]';

  function scrollerOf(el) {
    for (var p = el.parentElement; p && p !== document.body && p !== document.documentElement; p = p.parentElement) {
      var oy = getComputedStyle(p).overflowY;
      if ((oy === 'auto' || oy === 'scroll') && p.scrollHeight > p.clientHeight + 1) return p;
    }
    return document.scrollingElement || document.documentElement;
  }
  // 스크롤해도 위에 붙어 있는 머리줄이 가리는 높이
  function coverOf(sc, isDoc, top, measured, tTop) {   // measured: 이미 스크롤한 뒤라 머리줄이 붙어 있는 실제 위치로 계산
    var max = 0;
    document.querySelectorAll(STICKY).forEach(function (s) {
      if (!isDoc && !sc.contains(s)) return;
      var cs = getComputedStyle(s); if (cs.position !== 'sticky' || cs.top === 'auto') return;
      var r = s.getBoundingClientRect(); if (measured && r.top > tTop) return;   // 오늘 칸보다 아래에 있는 건 가리지 않음
      max = Math.max(max, measured ? r.bottom - top : (parseFloat(cs.top) || 0) + r.height);
    });
    return max;
  }
  function align() {
    if (!active) return;
    var t = document.querySelector('[data-today]'); if (!t) return;
    alignY(t, false); alignY(t, true); alignX(t);
  }
  function alignY(t, measured) {
    var sc = scrollerOf(t), isDoc = sc === document.scrollingElement || sc === document.documentElement;
    var top = isDoc ? 0 : sc.getBoundingClientRect().top + sc.clientTop;
    var d = t.getBoundingClientRect().top - top - coverOf(sc, isDoc, top, measured, t.getBoundingClientRect().top) - 4;
    // 표 끝 쪽 주(마지막 주 등)는 더 내려갈 곳이 없어 맨 위로 못 올라오므로, 맨 아래에 빈 공간을 덧붙임
    var room = sc.scrollHeight - sc.clientHeight - sc.scrollTop;
    if (d > room + 1) {
      if (!spacer) { spacer = document.createElement('div'); spacer.setAttribute('aria-hidden', 'true'); spacer.style.cssText = 'height:0;pointer-events:none'; }
      if (spacer.parentNode !== (isDoc ? document.body : sc)) (isDoc ? document.body : sc).appendChild(spacer);
      spacer.style.height = Math.ceil((parseFloat(spacer.style.height) || 0) + d - room) + 'px';
    }
    if (Math.abs(d) > 1) sc.scrollTop += d;
  }
  function alignX(t) {
    // 표가 화면보다 넓어 오늘 칸이 옆으로 가려져 있으면 가로로도 보이게
    for (var p = t.parentElement; p && p !== document.body; p = p.parentElement) {
      var ox = getComputedStyle(p).overflowX;
      if ((ox === 'auto' || ox === 'scroll') && p.scrollWidth > p.clientWidth + 1) {
        var r = t.getBoundingClientRect(), c = p.getBoundingClientRect();
        if (r.right > c.right) p.scrollLeft += Math.min(r.right - c.right + 8, r.left - c.left - 60);
        else if (r.left < c.left) p.scrollLeft -= c.left - r.left + 60;
        break;
      }
    }
  }
  function schedule() { if (!active) return; clearTimeout(timer); timer = setTimeout(align, 30); }
  function stop() { active = false; clearTimeout(timer); mo.disconnect(); if (ro) ro.disconnect(); }

  var mo = new MutationObserver(schedule);
  var ro = window.ResizeObserver ? new ResizeObserver(schedule) : null;
  function start() {
    mo.observe(document.body, { childList: true, subtree: true });
    if (ro) ro.observe(document.body);
    ['wheel', 'touchstart', 'pointerdown', 'keydown'].forEach(function (ev) { window.addEventListener(ev, stop, { passive: true, capture: true }); });
    window.addEventListener('resize', schedule);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(schedule);
    setTimeout(stop, 20000);   // 혹시 모를 뒤늦은 움직임 방지: 20초 뒤에는 멈춤
    schedule();
  }
  if (document.body) start(); else document.addEventListener('DOMContentLoaded', start);
})();
