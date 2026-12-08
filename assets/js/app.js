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
  $$('[data-open]').forEach(function (b) {
    var d = document.getElementById(b.getAttribute('data-open'));
    if (d) b.addEventListener('click', function () { openDialog(d); });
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
    if (past !== pastFirstScreen) { pastFirstScreen = past; syncBar(); }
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
      if (openSignup(a.getAttribute('data-intent'), a.getAttribute('data-interest'))) e.preventDefault();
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
  var contact = $('#lien-he');
  var contactVisible = false, typing = false;
  var zaloFloat = $('.zalo-float');
  function syncBar() {
    if (zaloFloat) zaloFloat.classList.toggle('is-away', contactVisible || typing);
  }
  if ('IntersectionObserver' in window && zaloFloat && contact) {
    new IntersectionObserver(function (en) {
      contactVisible = en[0].isIntersecting;
      syncBar();
    }, { rootMargin: '0px 0px -25% 0px' }).observe(contact);
  }
  document.addEventListener('focusin', function (e) {
    typing = !!(e.target.matches && e.target.matches('input[type="text"], input[type="tel"], select'));
    syncBar();
  });
  document.addEventListener('focusout', function () { typing = false; syncBar(); });
  /* Đóng một cửa sổ khi con trỏ còn trong ô nhập: trình duyệt không báo focusout, nên xét lại ở đây */
  document.addEventListener('close', function () {
    setTimeout(function () { var a = document.activeElement; typing = !!(a && a.matches && a.matches('input[type="text"], input[type="tel"], select')); syncBar(); }, 0);
  }, true);
  syncBar();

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
