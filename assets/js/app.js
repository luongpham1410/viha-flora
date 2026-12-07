/* Viha Flora: tương tác của trang. Không dùng thư viện ngoài. */
(function () {
  'use strict';

  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var root = document.documentElement;
  var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var finePointer = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  var PHONE_DISPLAY = '092.307.6789';
  var ICON = function (id, cls) { return '<svg class="ic ' + (cls || '') + '" aria-hidden="true"><use href="#' + id + '"/></svg>'; };

  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function scrollToId(id) {
    var el = document.getElementById(id);
    if (el) el.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'start' });
  }

  /* ---------- Nút mở rộng một danh sách đã gấp bớt trên điện thoại ---------- */
  $$('[data-more]').forEach(function (btn) {
    var box = document.getElementById(btn.getAttribute('data-more'));
    if (!box) return;
    var more = btn.textContent, less = btn.getAttribute('data-less') || more;
    btn.addEventListener('click', function () {
      var open = box.classList.toggle('is-open');
      btn.setAttribute('aria-expanded', open ? 'true' : 'false');
      btn.textContent = open ? less : more;
    });
  });

  /* ---------- Hộp thoại: khóa cuộn nền, nút Quay lại của điện thoại đóng hộp thoại ---------- */
  function openDialog(d) {
    if (d.open) return;
    d.showModal();
    root.classList.add('is-locked');
    history.pushState({ vfDialog: d.id }, '');
  }
  function closeDialog(d, opts) {
    if (!d.open) return;
    d._keepHistory = true;
    d.close();
    // Mở khóa cuộn ngay, để lệnh cuộn tới một phần của trang tính trên bố cục cuối cùng.
    if (!$('dialog[open]')) root.classList.remove('is-locked');
    var top = history.state && history.state.vfDialog === d.id;
    if (opts && opts.hash) {
      // Thay mục lịch sử của hộp thoại bằng địa chỉ phần cần tới, tránh phải lùi rồi tiến.
      if (top) history.replaceState(null, '', '#' + opts.hash); else history.pushState(null, '', '#' + opts.hash);
    } else if (top) {
      history.back();
    }
  }
  $$('dialog').forEach(function (d) {
    d.addEventListener('close', function () {
      if (!$('dialog[open]')) root.classList.remove('is-locked');
      // Đóng bằng phím Esc: trình duyệt tự đóng, cần gỡ mục lịch sử đã thêm.
      if (!d._keepHistory && history.state && history.state.vfDialog === d.id) history.back();
      d._keepHistory = false;
    });
    d.addEventListener('click', function (e) {
      if (e.target === d) closeDialog(d);
    });
    $$('[data-close]', d).forEach(function (b) {
      b.addEventListener('click', function () { closeDialog(d); });
    });
  });
  window.addEventListener('popstate', function () {
    var open = $$('dialog[open]');
    var top = open[open.length - 1];
    if (top) { top._keepHistory = true; top.close(); }
  });

  /* ---------- Thanh đầu trang: ẩn khi cuộn xuống, hiện khi cuộn lên, mục đang xem ---------- */
  var header = $('.site-header');
  var bar = $('#progress-bar');
  var sections = $$('main section[data-nav]');
  var navLinks = $$('.main-nav a[href^="#"], .sheet-nav a[href^="#"]');
  var menuBtn = $('#menu-open');
  var currentId = null;
  var ticking = false;
  var lastY = window.scrollY;
  var headerAway = false;
  var pastFirstScreen = false;
  function setHeaderAway(v) {
    if (v === headerAway) return;
    headerAway = v;
    header.classList.toggle('is-hidden', v);
    root.classList.toggle('header-away', v);
  }

  /* Ảnh nền trôi chậm hơn trang một chút khi cuộn */
  var drift = reduceMotion ? [] : Array.prototype.slice.call(document.querySelectorAll('[data-parallax]'));
  function updateOnScroll() {
    ticking = false;
    var y = window.scrollY;
    for (var d = 0; d < drift.length; d++) {
      var box = drift[d].parentNode.getBoundingClientRect();
      if (box.bottom < -120 || box.top > window.innerHeight + 120) continue;
      var off = (box.top + box.height / 2 - window.innerHeight / 2) / window.innerHeight;
      drift[d].style.setProperty('--py', (Math.max(-1, Math.min(1, off)) * -0.075 * box.height).toFixed(1));
    }
    header.classList.toggle('is-scrolled', y > 8);
    var dy = y - lastY;
    if (y < 160) setHeaderAway(false);
    else if (dy > 6) setHeaderAway(true);
    else if (dy < -6) setHeaderAway(false);
    if (Math.abs(dy) > 6 || y < 160) lastY = y;
    var past = y > window.innerHeight * 0.6;
    if (past !== pastFirstScreen) { pastFirstScreen = past; if (actionBar) syncBar(); }
    var max = root.scrollHeight - window.innerHeight;
    if (bar) bar.style.transform = 'scaleX(' + (max > 0 ? Math.min(1, y / max) : 0) + ')';

    var line = Math.min(window.innerHeight * 0.42, 320);
    var found = null;
    for (var i = 0; i < sections.length; i++) {
      if (sections[i].getBoundingClientRect().top <= line) found = sections[i];
    }
    var id = found ? (found.getAttribute('data-spy') || found.id) : null;
    if (id !== currentId) {
      currentId = id;
      navLinks.forEach(function (a) {
        if (a.getAttribute('href') === '#' + id) a.setAttribute('aria-current', 'true');
        else a.removeAttribute('aria-current');
      });
      menuBtn.setAttribute('aria-label', found ? 'Mở menu. Đang xem: ' + found.getAttribute('data-nav') : 'Mở menu');
    }
  }
  window.addEventListener('scroll', function () {
    if (!ticking) { ticking = true; requestAnimationFrame(updateOnScroll); }
  }, { passive: true });
  window.addEventListener('resize', updateOnScroll);
  updateOnScroll();

  /* ---------- Menu ---------- */
  var menu = $('#menu');
  menuBtn.addEventListener('click', function () { openDialog(menu); });
  $$('a[href^="#"]', menu).forEach(function (a) {
    a.addEventListener('click', function (e) {
      e.preventDefault();
      var id = a.getAttribute('href').slice(1);
      closeDialog(menu, { hash: id });
      if (a.hasAttribute('data-intent') && openSignup(a.getAttribute('data-intent'))) return;
      scrollToId(id);
    });
  });

  /* ---------- Tab ---------- */
  $$('[data-tabs]').forEach(function (box) {
    var list = $('[role="tablist"]', box);
    var tabs = $$('[role="tab"]', list);
    function select(tab, focus) {
      tabs.forEach(function (t) {
        var on = t === tab;
        t.setAttribute('aria-selected', on ? 'true' : 'false');
        t.tabIndex = on ? 0 : -1;
        document.getElementById(t.getAttribute('aria-controls')).hidden = !on;
      });
      if (focus) tab.focus({ preventScroll: true });
      if (list.scrollWidth > list.clientWidth) {
        list.scrollTo({ left: tab.offsetLeft - (list.clientWidth - tab.offsetWidth) / 2, behavior: reduceMotion ? 'auto' : 'smooth' });
      }
    }
    tabs.forEach(function (tab, i) {
      tab.addEventListener('click', function () { select(tab); });
      tab.addEventListener('keydown', function (e) {
        var n = null;
        if (e.key === 'ArrowRight' || e.key === 'ArrowDown') n = tabs[(i + 1) % tabs.length];
        else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') n = tabs[(i - 1 + tabs.length) % tabs.length];
        else if (e.key === 'Home') n = tabs[0];
        else if (e.key === 'End') n = tabs[tabs.length - 1];
        if (n) { e.preventDefault(); select(n, true); }
      });
    });
    /* Đường dẫn có ?tab=... mở sẵn tab đó (trang chủ dẫn thẳng tới mục chống ngập, hạ tầng) */
    var wantTab = /[?&]tab=([a-z0-9-]+)/.exec(location.search);
    if (wantTab) {
      var preset = document.getElementById('tab-' + wantTab[1]);
      if (preset && tabs.indexOf(preset) > -1) select(preset);
    }
  });

  /* ---------- Ảnh: bản AVIF theo nhiều cỡ, ảnh JPEG gốc làm dự phòng ---------- */
  var IMG_STEPS = [480, 800, 1200, 1600];
  function avifSet(src, w) {
    var base = String(src).replace(/\.jpg$/, '');
    var ws = IMG_STEPS.filter(function (x) { return x < w; });
    ws.push(w);
    return ws.map(function (x) { return base + '-' + x + '.avif ' + x + 'w'; }).join(', ');
  }
  function picture(src, w, h, alt, sizes, lazy, cap) {
    w = Number(w); h = Number(h);
    return '<picture><source type="image/avif" srcset="' + esc(avifSet(src, w)) + '" sizes="' + esc(sizes) + '">' +
      '<img src="' + esc(src) + '" width="' + w + '" height="' + h + '" alt="' + esc(alt) + '"' + (lazy ? ' loading="lazy"' : '') +
      (cap ? ' style="max-width:min(100%, ' + w + 'px)"' : '') + ' decoding="async"></picture>';
  }

  /* ---------- Xem ảnh: tên ảnh nằm ngay dưới ảnh, bấm ra ngoài ảnh để đóng ---------- */
  var lb = $('#lightbox');
  var lbTrack = $('#lb-track');
  var lbCaption = $('#lb-caption');
  var lbCount = $('#lb-count');
  var lbItems = [];
  function lbIndex() { return Math.round(lbTrack.scrollLeft / Math.max(1, lbTrack.clientWidth)); }
  function lbSync() {
    var i = Math.max(0, Math.min(lbItems.length - 1, lbIndex()));
    var cap = lbItems[i] ? lbItems[i].caption : '';
    if (lbCaption.textContent !== cap) lbCaption.textContent = cap;
    lbCount.textContent = (i + 1) + ' / ' + lbItems.length;
    $('#lb-prev').disabled = i === 0;
    $('#lb-next').disabled = i === lbItems.length - 1;
  }
  function lbGo(i, smooth) {
    lbTrack.scrollTo({ left: i * lbTrack.clientWidth, behavior: smooth && !reduceMotion ? 'smooth' : 'auto' });
  }
  function openLightbox(items, index) {
    lbItems = items;
    lbTrack.innerHTML = items.map(function (it) {
      return '<figure class="lb-slide">' + picture(it.src, it.w, it.h, it.caption, '100vw', false, true) +
        '<figcaption>' + esc(it.caption) + '</figcaption></figure>';
    }).join('');
    lb.classList.toggle('is-single', items.length < 2);
    openDialog(lb);
    lbGo(index || 0, false);
    lbSync();
    lbTrack.focus({ preventScroll: true });
  }
  var lbTick = false;
  lbTrack.addEventListener('scroll', function () {
    if (!lbTick) { lbTick = true; requestAnimationFrame(function () { lbTick = false; lbSync(); }); }
  }, { passive: true });
  lbTrack.addEventListener('click', function (e) {
    if (e.target.classList && e.target.classList.contains('lb-slide')) closeDialog(lb);
  });
  $('#lb-prev').addEventListener('click', function () { lbGo(lbIndex() - 1, true); });
  $('#lb-next').addEventListener('click', function () { lbGo(lbIndex() + 1, true); });
  lb.addEventListener('keydown', function (e) {
    if (e.key === 'ArrowRight') { e.preventDefault(); lbGo(Math.min(lbItems.length - 1, lbIndex() + 1), true); }
    if (e.key === 'ArrowLeft') { e.preventDefault(); lbGo(Math.max(0, lbIndex() - 1), true); }
  });
  window.addEventListener('resize', function () { if (lb.open) lbSync(); });

  /* ---------- Xem mặt bằng: phóng to thật, kéo hoặc cuộn để xem từng phòng ---------- */
  var pv = $('#planview');
  var pvView = $('#pv-view');
  var pvImg = document.createElement('img');
  pvImg.id = 'pv-img';
  pvImg.decoding = 'async';
  pvView.appendChild(pvImg);
  var pvLevel = $('#pv-level');
  var pvIn = $('#pv-in');
  var pvOut = $('#pv-out');
  var PV_STEPS = [1, 1.6, 2.4, 3.4, 4.8];
  var pvNat = { w: 1, h: 1 };
  var pvBase = 1, pvMax = 1, pvZ = 1;
  function pvMeasure() {
    var cs = getComputedStyle(pvView);
    var vw = pvView.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
    var vh = pvView.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
    // Mức 100% là vừa khít khung nhìn. Phóng tối đa tới 1,5 lần kích thước gốc của ảnh.
    pvBase = Math.min(vw / pvNat.w, vh / pvNat.h, 1.25);
    pvMax = Math.max(1.6, 1.5 / pvBase);
  }
  function pvApply(z, cx, cy) {
    z = Math.max(1, Math.min(pvMax, z));
    var vr = pvView.getBoundingClientRect();
    var r = pvImg.getBoundingClientRect();
    if (cx == null) { cx = vr.left + vr.width / 2; cy = vr.top + vr.height / 2; }
    var fx = r.width ? Math.max(0, Math.min(1, (cx - r.left) / r.width)) : 0.5;
    var fy = r.height ? Math.max(0, Math.min(1, (cy - r.top) / r.height)) : 0.5;
    pvZ = z;
    pvImg.style.width = (pvNat.w * pvBase * z).toFixed(1) + 'px';
    var r2 = pvImg.getBoundingClientRect();
    pvView.scrollLeft += (r2.left + fx * r2.width) - cx;
    pvView.scrollTop += (r2.top + fy * r2.height) - cy;
    pvLevel.textContent = Math.round(z * 100) + '%';
    pvOut.disabled = z <= 1.001;
    pvIn.disabled = z >= pvMax - 0.001;
    pvView.classList.toggle('is-max', z >= pvMax - 0.001);
  }
  function pvLevels() {
    var a = PV_STEPS.filter(function (x) { return x < pvMax - 0.05; });
    a.push(pvMax);
    return a;
  }
  function pvStep(dir, cx, cy) {
    var a = pvLevels(), t = null, i;
    if (dir > 0) { for (i = 0; i < a.length; i++) if (a[i] > pvZ + 0.01) { t = a[i]; break; } }
    else { for (i = a.length - 1; i >= 0; i--) if (a[i] < pvZ - 0.01) { t = a[i]; break; } }
    if (t != null) pvApply(t, cx, cy);
  }
  function openPlan(src, w, h, caption) {
    pvNat = { w: Number(w) || 1, h: Number(h) || 1 };
    $('#pv-title').textContent = caption || 'Mặt bằng';
    pvImg.alt = caption || 'Mặt bằng';
    pvImg.width = pvNat.w; pvImg.height = pvNat.h;
    pvImg.src = src;
    openDialog(pv);
    pvMeasure();
    pvView.scrollLeft = 0; pvView.scrollTop = 0;
    pvApply(1);
    // Màn hình dọc: ảnh ngang vừa khung sẽ rất nhỏ, nên mở sẵn ở mức ảnh cao chừng ba phần tư khung nhìn.
    var roomY = pvView.clientHeight * 0.72 / Math.max(1, pvNat.h * pvBase);
    if (roomY > 1.25) pvApply(Math.min(pvMax, 2.4, roomY));
    pvView.focus({ preventScroll: true });
  }
  pvIn.addEventListener('click', function () { pvStep(1); });
  pvOut.addEventListener('click', function () { pvStep(-1); });
  pv.addEventListener('keydown', function (e) {
    if (e.key === '+' || e.key === '=') { e.preventDefault(); pvStep(1); }
    if (e.key === '-' || e.key === '_') { e.preventDefault(); pvStep(-1); }
    if (e.key === '0') { e.preventDefault(); pvApply(1); }
  });
  // Chuột: kéo để xem khi đã phóng to. Bấm một lần để phóng thêm, ở mức lớn nhất thì bấm để về vừa khung.
  var pvDrag = null, pvMoved = false;
  pvView.addEventListener('pointerdown', function (e) {
    pvMoved = false;
    if (e.pointerType !== 'mouse' || e.button !== 0) return;
    pvDrag = { x: e.clientX, y: e.clientY, l: pvView.scrollLeft, t: pvView.scrollTop };
  });
  pvView.addEventListener('pointermove', function (e) {
    if (!pvDrag) return;
    var dx = e.clientX - pvDrag.x, dy = e.clientY - pvDrag.y;
    if (!pvMoved && Math.abs(dx) + Math.abs(dy) < 5) return;
    pvMoved = true;
    pvView.classList.add('is-dragging');
    pvView.scrollLeft = pvDrag.l - dx;
    pvView.scrollTop = pvDrag.t - dy;
  });
  function pvDragEnd() { pvDrag = null; pvView.classList.remove('is-dragging'); }
  window.addEventListener('pointerup', pvDragEnd);
  window.addEventListener('pointercancel', pvDragEnd);
  pvView.addEventListener('click', function (e) {
    if (pvMoved) { pvMoved = false; return; }
    if (pvZ >= pvMax - 0.001) pvApply(1); else pvStep(1, e.clientX, e.clientY);
  });
  // Điện thoại: chụm hai ngón tay để phóng to, thu nhỏ.
  var pvPinch = null;
  function touchGap(t) { return Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY); }
  pvView.addEventListener('touchstart', function (e) {
    if (e.touches.length === 2) pvPinch = { d: touchGap(e.touches), z: pvZ };
  }, { passive: true });
  pvView.addEventListener('touchmove', function (e) {
    if (!pvPinch || e.touches.length !== 2) return;
    e.preventDefault();
    pvMoved = true;
    pvApply(pvPinch.z * touchGap(e.touches) / Math.max(1, pvPinch.d),
      (e.touches[0].clientX + e.touches[1].clientX) / 2, (e.touches[0].clientY + e.touches[1].clientY) / 2);
  }, { passive: false });
  pvView.addEventListener('touchend', function (e) { if (e.touches.length < 2) pvPinch = null; });
  pvView.addEventListener('touchcancel', function () { pvPinch = null; });
  window.addEventListener('resize', function () {
    if (!pv.open) return;
    pvMeasure();
    pvApply(Math.min(pvZ, pvMax));
  });

  // Ảnh mặt bằng: bấm để mở cửa sổ xem (ủy quyền sự kiện vì có ảnh sinh ra sau).
  document.addEventListener('click', function (e) {
    var z = e.target.closest ? e.target.closest('[data-zoom]') : null;
    if (!z) return;
    openPlan(z.getAttribute('data-zoom'), z.getAttribute('data-w'), z.getAttribute('data-h'), z.getAttribute('data-caption') || '');
  });

  /* ---------- Dải ảnh tiện ích ---------- */
  $$('[data-gallery]').forEach(function (g) {
    var track = $('.gallery-track', g);
    var shots = $$('.shot', track);
    var pos = $('[data-gallery-pos]', g);
    var prev = $('[data-gallery-prev]', g);
    var next = $('[data-gallery-next]', g);
    function step() { return shots.length > 1 ? shots[1].offsetLeft - shots[0].offsetLeft : track.clientWidth; }
    function index() { return Math.max(0, Math.min(shots.length - 1, Math.round(track.scrollLeft / step()))); }
    function sync() {
      var atEnd = track.scrollLeft >= track.scrollWidth - track.clientWidth - 4;
      pos.textContent = atEnd ? shots.length : index() + 1;
      prev.disabled = track.scrollLeft < 4;
      next.disabled = atEnd;
    }
    var t = false;
    track.addEventListener('scroll', function () {
      if (!t) { t = true; requestAnimationFrame(function () { t = false; sync(); }); }
    }, { passive: true });
    prev.addEventListener('click', function () { track.scrollBy({ left: -step(), behavior: reduceMotion ? 'auto' : 'smooth' }); });
    next.addEventListener('click', function () { track.scrollBy({ left: step(), behavior: reduceMotion ? 'auto' : 'smooth' }); });
    track.addEventListener('keydown', function (e) {
      if (e.target !== track) return;
      if (e.key === 'ArrowRight') { e.preventDefault(); next.click(); }
      if (e.key === 'ArrowLeft') { e.preventDefault(); prev.click(); }
    });
    var items = shots.map(function (s) {
      return { src: s.getAttribute('data-full'), w: s.getAttribute('data-w'), h: s.getAttribute('data-h'), caption: $('.shot-cap', s).textContent };
    });
    shots.forEach(function (s, i) {
      s.addEventListener('click', function () { openLightbox(items, i); });
    });
    window.addEventListener('resize', sync);
    sync();
  });

  /* ---------- Phim ngắn: tự phát khi cuộn tới, dừng khi cuộn qua, có nút tạm dừng ---------- */
  var saveData = !!(navigator.connection && navigator.connection.saveData);
  $$('[data-film]').forEach(function (f) {
    var v = $('video', f);
    var btn = $('[data-film-toggle]', f);
    var label = $('span', btn);
    var use = $('use', btn);
    var userPaused = reduceMotion || saveData;
    var visible = false;
    function sync() {
      var playing = !v.paused;
      label.textContent = playing ? 'Tạm dừng' : 'Phát phim';
      use.setAttribute('href', playing ? '#i-pause' : '#i-play');
    }
    function apply() {
      if (visible && !userPaused) {
        var p = v.play();
        if (p && p.catch) p.catch(function () {});
      } else {
        v.pause();
      }
    }
    btn.hidden = false;
    v.addEventListener('play', sync);
    v.addEventListener('pause', sync);
    btn.addEventListener('click', function () { userPaused = !v.paused; apply(); });
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (en) { visible = en[0].isIntersecting; apply(); }, { threshold: 0.35 }).observe(f);
    }
    sync();
  });

  /* ---------- Video: phát ngay trong trang ---------- */
  $$('[data-player]').forEach(function (p) {
    var v = $('video', p);
    var b = $('.player-start', p);
    b.addEventListener('click', function () {
      b.hidden = true;
      v.controls = true;
      var r = v.play();
      if (r && r.catch) r.catch(function () {});
      v.focus({ preventScroll: true });
    });
  });
  $$('[data-embed]').forEach(function (p) {
    $('.player-start', p).addEventListener('click', function () {
      var f = document.createElement('iframe');
      f.title = p.getAttribute('data-title');
      f.allow = 'autoplay; fullscreen';
      f.referrerPolicy = 'no-referrer';
      f.src = p.getAttribute('data-embed');
      p.innerHTML = '';
      p.appendChild(f);
      f.focus();
    });
  });

  /* ---------- Danh sách căn mở bán ---------- */
  var D = window.VF_DATA;
  var FLOORS = ['1', '2', '3', '4', '5', '6', '6A', '8', '9', '10', '11', '12', '12A', '12B', '15', '16', '16A', '18', '19', '20', '21'];
  var IMG = 'assets/img/';
  var PLAN_IMG = {
    '83.9': { src: IMG + 'mat-bang-can-01.jpg', w: 1014, h: 573, ref: '01' },
    '69.04': { src: IMG + 'mat-bang-can-04.jpg', w: 1014, h: 753, ref: '04' },
    '63.86': { src: IMG + 'mat-bang-can-10.jpg', w: 1018, h: 769, ref: '10' }
  };
  // Mô tả từng mã căn theo trang gốc.
  var UT = {
    '01': { bed: 3, corner: true, d: 'Căn góc ở cánh Nam. Logia hướng Đông, nhìn ra công viên.' },
    '02': { bed: 3, corner: true, d: 'Căn góc ở cánh Nam. Logia hướng Tây, nhìn về thành phố.' },
    '03': { bed: 2, corner: false, d: 'Căn giữa cánh Tây Bắc. Logia hướng Tây Nam, nhìn về trường học và thành phố.' },
    '04': { bed: 2, corner: true, d: 'Căn góc đầu hồi cánh Tây Bắc. Logia hướng Tây Nam, nhìn về thành phố.' },
    '05': { bed: 2, corner: true, d: 'Căn góc đầu hồi cánh Tây Bắc. Logia hướng Đông Bắc, phía Bệnh viện Nội tiết và tòa CT15.' },
    '06': { bed: 2, corner: false, d: 'Căn giữa cánh Tây Bắc. Logia hướng Đông Bắc, nhìn về Bệnh viện Nội tiết và tòa CT15.' },
    '06A': { bed: 2, corner: false, d: 'Căn giữa cánh Đông Bắc. Logia hướng Tây Bắc, nhìn về Bệnh viện Nội tiết và tòa CT15.' },
    '08': { bed: 2, corner: true, d: 'Căn góc đầu hồi cánh Đông Bắc. Logia hướng Tây Bắc, nhìn một góc công viên.' },
    '09': { bed: 2, corner: true, d: 'Căn góc đầu hồi cánh Đông Bắc. Logia hướng Đông Nam, phía công viên.' },
    '10': { bed: 2, corner: false, d: 'Căn giữa cánh Đông Bắc. Logia hướng Đông Nam, nhìn toàn cảnh công viên 6 giác quan.' }
  };
  var DIRS = ['Bắc', 'Đông Bắc', 'Đông', 'Đông Nam', 'Nam', 'Tây Nam', 'Tây', 'Tây Bắc'];
  function dirName(deg) { return DIRS[Math.round((((deg % 360) + 360) % 360) / 45) % 8]; }

  var PLANS = [
    { name: 'Vay ngân hàng', sub: 'Lãi suất 0% trong 24 tháng', ck: 'Chiết khấu 5%', col: 3, loan: true },
    { name: 'Thanh toán thông thường', sub: 'Theo 7 đợt', ck: 'Chiết khấu 7%', col: 4, sched: 4 },
    { name: 'Thanh toán sớm', sub: '70% trong 30 ngày', ck: 'Chiết khấu 9%', col: 5, sched: 5 }
  ];
  var STAGE = {
    '1': ['Đợt 1', 'Ký hợp đồng mua bán'],
    '2': ['Đợt 2', 'Sau 30 ngày kể từ ngày ký hợp đồng'],
    '3': ['Đợt 3', 'Sau 60 ngày kể từ ngày ký hợp đồng'],
    '4': ['Đợt 4', 'Sau 120 ngày kể từ ngày ký hợp đồng'],
    '5': ['Đợt 5', 'Sau 180 ngày kể từ ngày ký hợp đồng'],
    'Bàn giao': ['Nhận nhà', 'Khi có thông báo nhận nhà, dự kiến tháng 7/2027'],
    'Nhận sổ': ['Nhận sổ', 'Khi căn hộ được cấp giấy chứng nhận']
  };

  var nf = function (n, min, max) { return n.toLocaleString('vi-VN', { minimumFractionDigits: min || 0, maximumFractionDigits: max == null ? (min || 0) : max }); };
  var ty = function (n) { return nf(n / 1e9, 2, 2) + ' tỷ'; };
  var trieuM2 = function (n) { return nf(n / 1e6, 1, 1) + ' triệu/m²'; };
  var vnd = function (n) { return nf(Math.round(n)) + ' đ'; };
  var m2 = function (n) { return nf(n, 0, 2) + ' m²'; };
  var pct = function (v) { return Math.round(v * 100) + '%'; };

  var units = [];
  if (D) {
    units = Object.keys(D.price).map(function (key) {
      var p = D.price[key];
      var parts = key.split('-');
      var t = UT[parts[1]];
      return {
        key: key, floor: parts[0], level: FLOORS.indexOf(parts[0]) + 1, unit: parts[1], code: parts[0] + parts[1],
        area: p[0], unitPrice: p[1], list: p[2], prices: p,
        bed: t.bed, corner: t.corner, desc: t.d, dir: dirName(D.geom.face[parts[1]])
      };
    });
  }

  var listEl = $('#units');
  var countEl = $('#finder-count');
  var emptyEl = $('#finder-empty');
  var filters = $('#filters');

  var moreWrap = $('#units-more-wrap');
  var moreBtn = $('#units-more');
  /* Điện thoại hiện năm căn đầu, màn hình rộng hiện mười căn */
  var LIMIT = window.matchMedia('(max-width: 759.98px)').matches ? 5 : 10;
  var showAll = false;
  function renderUnits() {
    if (!listEl) return;
    var type = filters.elements.type.value;
    var dir = filters.elements.dir.value;
    var sort = filters.elements.sort.value;
    var rows = units.filter(function (u) {
      return (!type || String(u.area) === type) && (!dir || u.dir === dir);
    });
    rows.sort(function (a, b) {
      if (sort === 'price-asc') return a.list - b.list;
      if (sort === 'price-desc') return b.list - a.list;
      if (sort === 'floor-asc') return a.level - b.level || a.list - b.list;
      return b.level - a.level || a.list - b.list;
    });
    var total = rows.length;
    var shown = showAll ? rows : rows.slice(0, LIMIT);
    listEl.innerHTML = shown.map(function (u) {
      var label = 'Căn ' + u.code + ', ' + u.bed + ' phòng ngủ, ' + m2(u.area) + ', tầng ' + u.floor + ', logia hướng ' + u.dir + ', giá niêm yết ' + ty(u.list) + '. Xem chi tiết';
      return '<li><button class="unit" type="button" data-key="' + u.key + '" aria-label="' + esc(label) + '">' +
        '<span class="u-code">Căn ' + u.code + '</span>' +
        '<span class="u-meta">' + u.bed + ' phòng ngủ, ' + m2(u.area) + '<br>Tầng ' + u.floor + ', logia hướng ' + u.dir + '</span>' +
        '<span class="u-price"><strong>' + ty(u.list) + '</strong><small>' + trieuM2(u.unitPrice) + '</small></span>' +
        '<span class="u-col">' + u.bed + ' phòng ngủ' + (u.corner ? ', căn góc' : '') + '</span>' +
        '<span class="u-col">' + m2(u.area) + '</span>' +
        '<span class="u-col">' + u.floor + '</span>' +
        '<span class="u-col">' + u.dir + '</span>' +
        '<span class="u-col num">' + trieuM2(u.unitPrice) + '</span>' +
        '<span class="u-col num"><strong>' + ty(u.list) + '</strong></span>' +
        '<span class="u-more"><span class="u-more-short">Xem chi tiết</span>' + ICON('i-chevron', 'ic-sm') + '</span>' +
        '</button></li>';
    }).join('');
    emptyEl.hidden = rows.length > 0;
    $('.units-head').style.visibility = rows.length ? '' : 'hidden';
    var head = total === units.length
      ? units.length + ' căn đang mở bán.'
      : 'Có ' + total + ' căn phù hợp.';
    countEl.textContent = shown.length < total ? head + ' Đang hiện ' + shown.length + ' căn đầu.' : head;
    moreWrap.hidden = shown.length >= total;
    moreBtn.textContent = 'Xem thêm ' + (total - shown.length) + ' căn';
    /* Sa bàn 3D tô đậm đúng những căn đang khớp bộ lọc */
    lastKeys = rows.map(function (u) { return u.key; });
    try { document.dispatchEvent(new CustomEvent('vf:units', { detail: { keys: lastKeys } })); } catch (err) {}
  }
  var lastKeys = null;
  if (filters && units.length) {
    filters.addEventListener('change', renderUnits);
    filters.addEventListener('submit', function (e) { e.preventDefault(); });
    $('#filters-reset').addEventListener('click', function () { filters.reset(); showAll = false; renderUnits(); });
    moreBtn.addEventListener('click', function () {
      showAll = true;
      renderUnits();
      var next = listEl.children[LIMIT];
      if (next) next.querySelector('.unit').focus({ preventScroll: true });
    });
    renderUnits();
    listEl.addEventListener('click', function (e) {
      var b = e.target.closest('.unit');
      if (b) openUnit(b.getAttribute('data-key'));
    });
  }
  $$('[data-filter-type]').forEach(function (b) {
    b.addEventListener('click', function () {
      filters.reset();
      filters.elements.type.value = b.getAttribute('data-filter-type');
      renderUnits();
      scrollToId('chon-can');
    });
  });
  /* Tới từ trang Căn hộ với loại căn đã chọn sẵn */
  var wanted = /[?&]loai=([0-9.]+)/.exec(location.search);
  if (wanted && filters && filters.elements.type) { filters.elements.type.value = wanted[1]; renderUnits(); }

  /* ---------- Chi tiết một căn ---------- */
  var unitDialog = $('#unit-dialog');
  var unitBody = $('#unit-body');
  var planIdx = 0;
  var currentUnit = null;

  function centroid(pts) {
    var a = 0, x = 0, y = 0;
    for (var i = 0; i < pts.length; i++) {
      var p = pts[i], q = pts[(i + 1) % pts.length], c = p[0] * q[1] - q[0] * p[1];
      a += c; x += (p[0] + q[0]) * c; y += (p[1] + q[1]) * c;
    }
    return [x / (3 * a), y / (3 * a)];
  }
  function plateSvg(sel) {
    var g = D.geom;
    var path = function (pts) { return pts.map(function (p) { return p[0] + ',' + (-p[1]); }).join(' '); };
    var s = '<svg viewBox="-31 -17 58 46" role="img" aria-label="Sơ đồ mặt bằng tầng, căn ' + sel + ' được tô màu">';
    s += '<polygon class="p-slab" points="' + path(g.slab) + '"/>';
    s += '<polygon class="p-core" points="' + path(g.core) + '"/>';
    Object.keys(g.units).forEach(function (u) {
      var on = u === sel, c = centroid(g.units[u]);
      s += '<polygon class="p-unit' + (on ? ' is-on' : '') + '" points="' + path(g.units[u]) + '"/>';
      s += '<text x="' + c[0].toFixed(2) + '" y="' + (-c[1]).toFixed(2) + '"' + (on ? ' class="is-on"' : '') + '>' + u + '</text>';
    });
    // Kim chỉ hướng Bắc
    s += '<g transform="translate(21 -9)"><path d="M0 4.6V-3.2M-1.9 -1 0 -3.6 1.9 -1" fill="none" stroke="#10291E" stroke-width=".45" stroke-linecap="round" stroke-linejoin="round"/><text class="p-north" x="0" y="-6">Bắc</text></g>';
    return s + '</svg>';
  }

  function scheduleHtml(u) {
    var plan = PLANS[planIdx];
    var price = u.prices[plan.col];
    var rows = '', head, foot;
    if (plan.loan) {
      var sa = 0, sb = 0;
      D.schedule.forEach(function (r) {
        var a = r[2], b = r[3];
        if (!a && !b) return;
        sa += a; sb += b;
        var st = STAGE[r[0]] || [r[0], r[1]];
        rows += '<tr><td><strong>' + st[0] + '</strong><span>' + st[1] + '</span></td>' +
          '<td>' + (a ? pct(a) + '<small>' + ty(a * price) + '</small>' : '<span class="sr-only">Không có</span>') + '</td>' +
          '<td>' + (b ? pct(b) + '<small>' + ty(b * price) + '</small>' : '<span class="sr-only">Không có</span>') + '</td></tr>';
      });
      head = '<th scope="col">Đợt</th><th scope="col">Vốn tự có</th><th scope="col">Ngân hàng giải ngân</th>';
      foot = '<td>Tổng</td><td>' + pct(sa) + '<small>' + ty(sa * price) + '</small></td><td>' + pct(sb) + '<small>' + ty(sb * price) + '</small></td>';
    } else {
      var total = 0;
      D.schedule.forEach(function (r) {
        var v = r[plan.sched];
        if (!v) return;
        total += v;
        var st = STAGE[r[0]] || [r[0], r[1]];
        rows += '<tr><td><strong>' + st[0] + '</strong><span>' + st[1] + '</span></td><td>' + pct(v) + '</td><td>' + vnd(v * price) + '</td></tr>';
      });
      head = '<th scope="col">Đợt</th><th scope="col">Tỷ lệ</th><th scope="col">Số tiền</th>';
      foot = '<td>Tổng</td><td>' + pct(total) + '</td><td>' + vnd(price) + '</td>';
    }
    return '<div class="price-box"><small>Giá sau chiết khấu, đã gồm VAT</small>' +
      '<p class="price-big">' + vnd(price) + '</p>' +
      '<p class="price-save">Thấp hơn giá niêm yết ' + vnd(u.list - price) + ', tương đương ' + trieuM2(price / u.area) + '</p></div>' +
      '<table class="sched' + (plan.loan ? ' is-loan' : '') + '"><caption>Tiến độ thanh toán</caption><thead><tr>' + head + '</tr></thead><tbody>' + rows + '</tbody><tfoot><tr>' + foot + '</tr></tfoot></table>' +
      '<p class="note">' + (plan.loan ? 'Vay được tối đa 65% giá trị căn hộ, lãi suất hỗ trợ 0% trong 24 tháng. ' : '') +
      'Tỷ lệ tính trên giá sau chiết khấu, đã gồm VAT, chưa gồm 2% kinh phí bảo trì nộp khi nhận nhà. Giá và chính sách cần được Phòng Kinh doanh xác nhận lại trước khi ký hợp đồng.</p>';
  }

  function openUnit(key) {
    var u = units.filter(function (x) { return x.key === key; })[0];
    if (!u) return;
    currentUnit = u;
    var img = PLAN_IMG[String(u.area)];
    var typeText = u.bed === 3 ? '3 phòng ngủ, 2 WC và 1 phòng đa năng' : '2 phòng ngủ, 2 WC';
    $('#unit-title').textContent = 'Căn ' + u.code;
    $('#unit-sub').textContent = u.bed + ' phòng ngủ, ' + m2(u.area) + ', tầng ' + u.floor + ', logia hướng ' + u.dir;
    unitBody.innerHTML =
      '<div class="ud">' +
        '<div class="ud-side">' +
          '<div class="plate">' + plateSvg(u.unit) + '</div>' +
          '<p class="plate-cap">Vị trí căn ' + u.unit + ' trên mặt bằng tầng ' + u.floor + '. Sơ đồ minh họa.</p>' +
          '<p class="ud-desc">' + u.desc + '</p>' +
          '<dl class="kv">' +
            '<div><dt>Loại căn</dt><dd>' + typeText + (u.corner ? ', căn góc' : '') + '</dd></div>' +
            '<div><dt>Diện tích thông thủy</dt><dd>' + m2(u.area) + '</dd></div>' +
            '<div><dt>Tầng</dt><dd>' + u.floor + '</dd></div>' +
            '<div><dt>Hướng logia</dt><dd>' + u.dir + '</dd></div>' +
            '<div><dt>Đơn giá niêm yết</dt><dd>' + vnd(u.unitPrice) + '/m²</dd></div>' +
            '<div><dt>Giá niêm yết, đã gồm VAT</dt><dd>' + vnd(u.list) + '</dd></div>' +
          '</dl>' +
          '<button class="media zoomable ud-plan" type="button" style="--ar:' + img.w + '/' + img.h + '" data-zoom="' + img.src + '" data-w="' + img.w + '" data-h="' + img.h + '" data-caption="Mặt bằng căn ' + m2(u.area) + '">' +
            picture(img.src, img.w, img.h, 'Mặt bằng căn ' + typeText + ', ' + m2(u.area), '(min-width: 860px) 360px, calc(100vw - 40px)', true) +
            '<span class="zoom-hint">' + ICON('i-zoom', 'ic-sm') + 'Phóng to</span></button>' +
          (img.ref !== u.unit ? '<p class="plate-cap">Ảnh minh họa theo mặt bằng căn ' + img.ref + ' cùng loại. Bố trí thực tế của căn ' + u.unit + ' có thể đối xứng hoặc xoay hướng.</p>' : '') +
        '</div>' +
        '<div class="ud-main">' +
          '<fieldset class="plans"><legend>Phương thức thanh toán</legend><div class="plan-opts">' +
            PLANS.map(function (p, i) {
              return '<label class="plan-opt"><input type="radio" name="plan" value="' + i + '"' + (i === planIdx ? ' checked' : '') + '><span><b>' + p.name + '</b><em>' + p.ck + '</em></span></label>';
            }).join('') +
          '</div></fieldset>' +
          '<div id="ud-sched" aria-live="polite">' + scheduleHtml(u) + '</div>' +
        '</div>' +
        '<div class="ud-actions">' +
          '<a class="btn btn-outline" href="tel:0923076789">' + ICON('i-phone') + 'Gọi điện</a>' +
          '<button class="btn btn-primary" type="button" id="ud-ask">Nhận tư vấn căn này</button>' +
        '</div>' +
      '</div>';
    openDialog(unitDialog);
    unitBody.scrollTop = 0;
  }
  window.VF_APP = { units: units, openUnit: openUnit, keys: function () { return lastKeys; } };
  if (unitBody) {
    unitBody.addEventListener('change', function (e) {
      if (e.target.name === 'plan') {
        planIdx = +e.target.value;
        $('#ud-sched').innerHTML = scheduleHtml(currentUnit);
      }
    });
    unitBody.addEventListener('click', function (e) {
      if (!e.target.closest('#ud-ask')) return;
      var u = currentUnit;
      var text = 'Căn ' + u.code + ', ' + u.bed + ' phòng ngủ, ' + m2(u.area);
      closeDialog(unitDialog, { hash: 'chon-can' });
      if (!openSignup('gia', text) && pageLead) { pageLead.setPurpose('gia'); pageLead.setInterest(text); scrollToId('bieu-mau'); }
    });
  }

  /* ---------- Biểu mẫu: trang không lưu thông tin, bước sau gửi qua Zalo hoặc điện thoại ---------- */
  function normPhone(v) { return v.replace(/[\s.\-()]/g, ''); }
  function lowerFirst(t) { return t.charAt(0).toLowerCase() + t.slice(1); }
  function copyText(text, ok) {
    function fallback() {
      var ta = document.createElement('textarea'), done = false;
      ta.value = text; ta.setAttribute('readonly', ''); ta.style.cssText = 'position:fixed;top:0;left:0;opacity:0';
      ($('dialog[open]') || document.body).appendChild(ta);
      ta.select();
      try { done = document.execCommand('copy'); } catch (e) {}
      ta.remove();
      if (done) ok();
    }
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(ok, fallback);
    else fallback();
  }
  /* Một biểu mẫu: dùng cho phần liên hệ cuối trang và cho cửa sổ đăng ký */
  function Lead(box) {
    var form = $('form', box), done = $('.form-done', box), submitBtn = $('[type="submit"]', form);
    var visitField = $('[data-visit]', box), interest = form.elements.interest, host = box.closest('dialog');
    var tried = false, message = '';
    function purpose() { return form.elements.purpose.value; }
    function showForm() {
      form.hidden = false; done.hidden = true;
      if (host) host.classList.remove('is-done');
    }
    function setPurpose(v) {
      form.elements.purpose.value = v;
      var visit = v === 'tham-quan';
      visitField.hidden = !visit;
      submitBtn.textContent = visit ? 'Đặt lịch tham quan' : 'Nhận bảng giá';
      if (host) $$('[data-for]', host).forEach(function (el) { el.hidden = el.getAttribute('data-for') !== v; });
      showForm();
    }
    function setInterest(text) {
      var old = $('option[data-dynamic]', interest);
      if (old) old.remove();
      var o = document.createElement('option');
      o.textContent = text; o.value = text; o.setAttribute('data-dynamic', '');
      interest.insertBefore(o, interest.options[1]);
      interest.value = text;
    }
    function check(n) {
      var v = form.elements[n].value;
      if (n === 'name') return v.trim().length >= 2 ? '' : 'Vui lòng nhập họ và tên.';
      v = normPhone(v);
      if (!v) return 'Vui lòng nhập số điện thoại.';
      // Di động 10 số (03, 05, 07, 08, 09) hoặc máy bàn 11 số (02), chấp nhận đầu +84.
      return /^(0|\+?84)(3|5|7|8|9)\d{8}$/.test(v) || /^(0|\+?84)2\d{9}$/.test(v) ? '' : 'Số điện thoại chưa đúng. Ví dụ: 0912 345 678.';
    }
    function showError(n) {
      var msg = check(n), input = form.elements[n], err = $('[data-err="' + n + '"]', form);
      err.textContent = msg;
      err.hidden = !msg;
      input.setAttribute('aria-invalid', msg ? 'true' : 'false');
      input.closest('.field').classList.toggle('has-error', !!msg);
      return !msg;
    }
    /* Nội dung tin nhắn gửi cho Phòng Kinh doanh, soạn từ những gì vừa điền */
    function compose() {
      var visit = purpose() === 'tham-quan', it = interest.value, t = form.elements.time.value;
      var text = 'Tôi là ' + form.elements.name.value.trim() + ', số điện thoại ' + form.elements.phone.value.trim() + '. ';
      text += visit ? 'Tôi muốn đặt lịch tham quan Viha Flora vào ' + (/^Ngày/.test(t) ? lowerFirst(t) : t) : 'Tôi muốn nhận bảng giá Viha Flora';
      if (it) text += ', quan tâm ' + (/^\d/.test(it) ? 'căn ' + it : lowerFirst(it));
      return text + '.';
    }
    function copied() { $('[data-done-copied]', done).hidden = false; }
    $$('input[type="radio"][name="purpose"]', form).forEach(function (r) {
      r.addEventListener('change', function () { setPurpose(r.value); });
    });
    ['name', 'phone'].forEach(function (n) {
      form.elements[n].addEventListener('blur', function () {
        if (tried || form.elements[n].value) showError(n);
      });
      form.elements[n].addEventListener('input', function () {
        if (form.elements[n].getAttribute('aria-invalid') === 'true') showError(n);
      });
    });
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      tried = true;
      var okName = showError('name'), okPhone = showError('phone');
      if (!okName) { form.elements.name.focus(); return; }
      if (!okPhone) { form.elements.phone.focus(); return; }
      /* Không gửi dữ liệu đi đâu. Khi có hệ thống quản lý khách hàng của chủ đầu tư, gửi tới đó tại đây. */
      var visit = purpose() === 'tham-quan';
      message = compose();
      $('[data-done-title]', done).textContent = visit ? 'Gửi lịch hẹn qua Zalo' : 'Gửi yêu cầu qua Zalo';
      $('[data-done-text]', done).textContent = 'Mở Zalo và gửi nội dung dưới đây cho Phòng Kinh doanh ' + (visit ? 'để hẹn lịch tham quan.' : 'để nhận bảng giá từng căn.');
      $('[data-done-msg]', done).textContent = message;
      $('[data-done-copied]', done).hidden = true;
      form.hidden = true;
      done.hidden = false;
      if (host) host.classList.add('is-done');
      done.focus({ preventScroll: true });
      copyText(message, copied);
      tried = false;
    });
    $('[data-copy]', done).addEventListener('click', function () { copyText(message, copied); });
    $('[data-zalo]', done).addEventListener('click', function () { copyText(message, copied); });
    $('[data-again]', done).addEventListener('click', function () { showForm(); form.elements.name.focus(); });
    return { box: box, form: form, setPurpose: setPurpose, setInterest: setInterest, showForm: showForm,
      focus: function () { form.elements.name.focus({ preventScroll: true }); } };
  }
  var stacked = window.matchMedia('(max-width: 959px)');
  var leads = $$('[data-lead]').map(Lead);
  var pageLead = leads.filter(function (l) { return !l.box.closest('dialog'); })[0] || null;
  var popLead = leads.filter(function (l) { return l.box.closest('#signup'); })[0] || null;

  /* ---------- Cửa sổ đăng ký nhận bảng giá ---------- */
  var signup = $('#signup');
  var SEEN = 'vf-signup';
  function seenSignup() { try { return sessionStorage.getItem(SEEN) === '1'; } catch (e) { return false; } }
  function openSignup(purposeValue, interestText, auto) {
    if (!signup || !popLead) return false;
    popLead.setPurpose(purposeValue || 'gia');
    if (interestText) popLead.setInterest(interestText);
    openDialog(signup);
    try { sessionStorage.setItem(SEEN, '1'); } catch (e) {}
    // Chỉ tự đặt con trỏ trên máy tính và khi người xem tự bấm mở: trên điện thoại việc này bật bàn phím che mất nội dung.
    if (finePointer && !auto) setTimeout(function () { popLead.focus(); }, 80);
    return true;
  }
  /* Các nút Nhận bảng giá, Đặt lịch tham quan mở cửa sổ đăng ký ngay tại chỗ */
  $$('a[data-intent]').forEach(function (a) {
    if (a.closest('#menu')) return;
    a.addEventListener('click', function (e) {
      if (openSignup(a.getAttribute('data-intent'))) e.preventDefault();
    });
  });
  /* Tự mở một lần trong mỗi lượt xem, sau 6 giây, khi người xem không bận việc khác trên trang */
  if (signup && !seenSignup() && !/[?&]nopop/.test(location.search)) {
    var signupTries = 0;
    var signupTimer = function () {
      if (seenSignup()) return;
      signupTries++;
      if (!$('dialog[open]') && !typing && !contactVisible && !document.hidden) { openSignup('gia', null, true); return; }
      if (signupTries < 4) setTimeout(signupTimer, 5000);
    };
    setTimeout(signupTimer, 6000);
  }

  /* Đường dẫn tới một mục của phần hạ tầng: chọn sẵn mục đó */
  $$('a[data-tab]').forEach(function (a) {
    a.addEventListener('click', function (e) {
      var tab = document.getElementById('tab-' + a.getAttribute('data-tab'));
      if (!tab) return;
      e.preventDefault();
      tab.click();
      tab.closest('[data-tabs]').scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'start' });
    });
  });

  /* ---------- Thanh liên hệ nhanh: chưa hiện ở màn hình đầu, ẩn khi đã ở phần liên hệ hoặc khi đang nhập ---------- */
  var actionBar = $('#action-bar');
  var contact = $('#lien-he');
  var contactVisible = false, typing = false;
  var zaloFloat = $('.zalo-float');
  function syncBar() {
    actionBar.classList.toggle('is-away', !pastFirstScreen || contactVisible || typing);
    if (zaloFloat) zaloFloat.classList.toggle('is-away', contactVisible);
  }
  if ('IntersectionObserver' in window && actionBar && contact) {
    new IntersectionObserver(function (en) {
      contactVisible = en[0].isIntersecting;
      syncBar();
    }, { rootMargin: '0px 0px -25% 0px' }).observe(contact);
  }
  document.addEventListener('focusin', function (e) {
    typing = !!(e.target.matches && e.target.matches('input[type="text"], input[type="tel"], select'));
    if (actionBar) syncBar();
  });
  document.addEventListener('focusout', function () { typing = false; if (actionBar) syncBar(); });
  if (actionBar) syncBar();

  /* ---------- Hiện dần khi cuộn tới ---------- */
  var revealSel = '.rv';
  if ('IntersectionObserver' in window && !reduceMotion && !/[?&]noreveal/.test(location.search)) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (en.isIntersecting) { en.target.classList.add('is-in'); io.unobserve(en.target); }
      });
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.05 });
    $$(revealSel).forEach(function (el) {
      el.setAttribute('data-reveal', '');
      io.observe(el);
    });
  }
})();
