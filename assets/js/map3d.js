/* Viha Flora: sa bàn 3D. WebGL viết tay, không dùng thư viện ngoài.
   Khu vực xung quanh dựng từ dữ liệu OpenStreetMap (assets/js/map3d-data.js).
   Tòa CT14 dựng từ đường bao căn hộ trong data.js; chiều cao tầng và vị trí đặt tòa là ước lượng. */
(function () {
  'use strict';
  var hosts = [].slice.call(document.querySelectorAll('[data-map3d]'));
  var M = window.VF_MAP, D = window.VF_DATA, APP = window.VF_APP || {};
  if (!hosts.length || !M || !D || !D.geom || !window.WebGLRenderingContext) return;

  var R = 900;                       // bán kính sa bàn, mét
  var TOWER = [6, 7];                // tâm lõi tòa CT14 so với tâm bản đồ (Đông, Bắc), mét
  var FLOOR_H = 3.3, PODIUM_H = 9;
  var FLOORS = ['3', '4', '5', '6', '6A', '8', '9', '10', '11', '12', '12A', '12B', '15', '16', '16A', '18', '19', '20', '21'];
  var TOP = PODIUM_H + FLOORS.length * FLOOR_H;
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function hex(h) { return [parseInt(h.substr(1, 2), 16) / 255, parseInt(h.substr(3, 2), 16) / 255, parseInt(h.substr(5, 2), 16) / 255]; }
  var C = {
    ground: hex('#DCD2BF'), campus: hex('#E7DDCA'), park: hex('#B5C49D'), water: hex('#A3BBBD'), isle: hex('#C4CFB0'),
    road0: hex('#F8F4EC'), road1: hex('#F4EFE5'), road2: hex('#EFE9DD'), path: hex('#E9E2D3'), rail: hex('#A49B8B'), site: hex('#E9E0CF'),
    bld: hex('#E9E1D2'), apt: hex('#E6DECF'), base: hex('#B9AE99'),
    tree1: hex('#8FA877'), tree2: hex('#7C976A'),
    unit: hex('#FDFBF7'), sale: hex('#B5562E'), saleDim: hex('#E8CFC0'), core: hex('#EFE9DD'), podium: hex('#D2C8B6')
  };

  /* ---------- Hình học ---------- */
  function pairs(flat, s) { var o = []; for (var i = 0; i < flat.length; i += 2) o.push([flat[i] * s, flat[i + 1] * s]); return o; }
  function signedArea(p) { var a = 0; for (var i = 0; i < p.length; i++) { var q = p[(i + 1) % p.length]; a += p[i][0] * q[1] - q[0] * p[i][1]; } return a / 2; }
  function ccw(p) { return signedArea(p) < 0 ? p.slice().reverse() : p; }
  function inTri(p, a, b, c) {
    var d1 = (p[0] - b[0]) * (a[1] - b[1]) - (a[0] - b[0]) * (p[1] - b[1]);
    var d2 = (p[0] - c[0]) * (b[1] - c[1]) - (b[0] - c[0]) * (p[1] - c[1]);
    var d3 = (p[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (p[1] - a[1]);
    return (d1 < 0 && d2 < 0 && d3 < 0) || (d1 > 0 && d2 > 0 && d3 > 0);
  }
  /* Cắt tai: chia một đa giác đơn (đã theo chiều ngược kim đồng hồ) thành tam giác. */
  function earcut(p) {
    var idx = [], out = [], i, n = p.length;
    for (i = 0; i < n; i++) idx.push(i);
    var guard = n * n + 20;
    while (idx.length > 3 && guard-- > 0) {
      var cut = false, m = idx.length;
      for (i = 0; i < m; i++) {
        var i0 = idx[(i + m - 1) % m], i1 = idx[i], i2 = idx[(i + 1) % m];
        var a = p[i0], b = p[i1], c = p[i2];
        if ((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]) <= 1e-7) continue;
        var ok = true;
        for (var j = 0; j < m; j++) {
          var k = idx[j];
          if (k !== i0 && k !== i1 && k !== i2 && inTri(p[k], a, b, c)) { ok = false; break; }
        }
        if (!ok) continue;
        out.push(i0, i1, i2); idx.splice(i, 1); cut = true; break;
      }
      if (!cut) { out.push(idx[0], idx[1], idx[2]); idx.splice(1, 1); }
    }
    if (idx.length === 3) out.push(idx[0], idx[1], idx[2]);
    return out;
  }
  function inPoly(x, y, p) {
    var inside = false;
    for (var i = 0, j = p.length - 1; i < p.length; j = i++) {
      if ((p[i][1] > y) !== (p[j][1] > y) && x < (p[j][0] - p[i][0]) * (y - p[i][1]) / (p[j][1] - p[i][1]) + p[i][0]) inside = !inside;
    }
    return inside;
  }

  /* Lưới phẳng: x, z, r, g, b */
  function flatPoly(out, p, col) {
    p = ccw(p);
    var t = earcut(p);
    for (var i = 0; i < t.length; i++) out.push(p[t[i]][0], -p[t[i]][1], col[0], col[1], col[2]);
  }
  function ribbon(out, p, w, col) {
    var n = p.length, L = [], Rt = [], i, h = w / 2;
    for (i = 0; i < n; i++) {
      var a = p[Math.max(0, i - 1)], b = p[i], c = p[Math.min(n - 1, i + 1)];
      var d1x = b[0] - a[0], d1y = b[1] - a[1], d2x = c[0] - b[0], d2y = c[1] - b[1];
      var l1 = Math.hypot(d1x, d1y) || 1, l2 = Math.hypot(d2x, d2y) || 1;
      if (i === 0) { d1x = d2x; d1y = d2y; l1 = l2; }
      if (i === n - 1) { d2x = d1x; d2y = d1y; l2 = l1; }
      var n1x = -d1y / l1, n1y = d1x / l1, n2x = -d2y / l2, n2y = d2x / l2;
      var mx = n1x + n2x, my = n1y + n2y, ml = Math.hypot(mx, my) || 1;
      mx /= ml; my /= ml;
      var k = h / Math.max(0.5, mx * n1x + my * n1y);
      L.push([b[0] + mx * k, b[1] + my * k]); Rt.push([b[0] - mx * k, b[1] - my * k]);
    }
    for (i = 0; i < n - 1; i++) {
      var q = [L[i], Rt[i], Rt[i + 1], L[i], Rt[i + 1], L[i + 1]];
      for (var j = 0; j < 6; j++) out.push(q[j][0], -q[j][1], col[0], col[1], col[2]);
    }
  }

  /* Lưới khối: x,y,z, nx,ny,nz, r,g,b, u, len, v, id */
  function vtx(out, x, y, z, nx, ny, nz, col, u, len, v, id) { out.push(x, y, z, nx, ny, nz, col[0], col[1], col[2], u, len, v, id); }
  function prism(out, p, y0, y1, col, o) {
    o = o || {};
    p = ccw(p);
    var n = p.length, i, id = o.id || 0, vTop = o.floors || 0, detail = o.detail ? 1 : 0;
    for (i = 0; i < n; i++) {
      var a = p[i], b = p[(i + 1) % n], dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy);
      if (len < 0.01) continue;
      var nx = dy / len, nz = dx / len, ln = detail ? len : 0;
      vtx(out, a[0], y0, -a[1], nx, 0, nz, col, 0, ln, 0, id); vtx(out, b[0], y0, -b[1], nx, 0, nz, col, len, ln, 0, id); vtx(out, b[0], y1, -b[1], nx, 0, nz, col, len, ln, vTop, id);
      vtx(out, a[0], y0, -a[1], nx, 0, nz, col, 0, ln, 0, id); vtx(out, b[0], y1, -b[1], nx, 0, nz, col, len, ln, vTop, id); vtx(out, a[0], y1, -a[1], nx, 0, nz, col, 0, ln, vTop, id);
    }
    if (o.top !== false) {
      var t = earcut(p), tc = o.topCol || col;
      for (i = 0; i < t.length; i++) vtx(out, p[t[i]][0], y1, -p[t[i]][1], 0, 1, 0, tc, 0, 0, 0, id);
    }
  }
  function tree(out, x, y, r, h, col) {
    var S = 6, i;
    for (i = 0; i < S; i++) {
      var a0 = i / S * 6.2832, a1 = (i + 1) / S * 6.2832, am = (a0 + a1) / 2;
      var nx = Math.cos(am) * 0.8, nz = Math.sin(am) * 0.8;
      vtx(out, x + Math.cos(a0) * r, 1, -y + Math.sin(a0) * r, nx, 0.6, nz, col, 0, 0, 0, 0);
      vtx(out, x + Math.cos(a1) * r, 1, -y + Math.sin(a1) * r, nx, 0.6, nz, col, 0, 0, 0, 0);
      vtx(out, x, h, -y, nx, 0.6, nz, col, 0, 0, 0, 0);
    }
  }
  function rng(seed) { return function () { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; }; }

  /* ---------- Căn hộ ---------- */
  var unitNames = Object.keys(D.geom.units);
  var saleKeys = Object.keys(D.price);
  var saleId = {}; saleKeys.forEach(function (k, i) { saleId[k] = i + 1; });
  function unitInfo(key) {
    var list = APP.units || [];
    for (var i = 0; i < list.length; i++) if (list[i].key === key) return list[i];
    return null;
  }
  var nf = function (n, a, b) { return n.toLocaleString('vi-VN', { minimumFractionDigits: a, maximumFractionDigits: b }); };

  function buildScene() {
    var flat = [], solid = [], i, j;
    /* Mặt đất và các lớp phẳng, vẽ theo thứ tự từ dưới lên */
    var g = R + 60;
    [[-g, -g], [g, -g], [g, g], [-g, -g], [g, g], [-g, g]].forEach(function (q) { flat.push(q[0], q[1], C.ground[0], C.ground[1], C.ground[2]); });
    M.c.forEach(function (p) { flatPoly(flat, pairs(p, 0.1), C.campus); });
    flatPoly(flat, pairs(M.site, 0.1), C.site);
    M.g.forEach(function (p) { flatPoly(flat, pairs(p, 0.1), C.park); });
    var park = pairs(M.park, 0.1);
    flatPoly(flat, park, C.park);
    M.wl.forEach(function (l) { ribbon(flat, pairs(l[1], 0.1), l[0], C.water); });
    var waters = M.w.map(function (p) { return pairs(p, 0.1); });
    waters.forEach(function (p) { flatPoly(flat, p, C.water); });
    M.isl.forEach(function (p) { flatPoly(flat, pairs(p, 0.1), C.isle); });
    var roads = M.r.map(function (r) { return { w: r[0], k: r[1], p: pairs(r[2], 0.1) }; });
    [3, 2, 1, 0, 5, 4].forEach(function (k) {
      roads.forEach(function (r) {
        if (r.k !== k) return;
        ribbon(flat, r.p, k === 3 ? r.w + 0.6 : r.w, k === 0 ? C.road0 : k === 1 ? C.road1 : k === 2 ? C.road2 : k === 3 ? C.path : C.rail);
      });
    });

    /* Đế sa bàn */
    var baseStart = 0, S = 96;
    for (i = 0; i < S; i++) {
      var a0 = i / S * 6.2832, a1 = (i + 1) / S * 6.2832, am = (a0 + a1) / 2, nx = Math.cos(am), nz = Math.sin(am);
      var x0 = Math.cos(a0) * R, z0 = Math.sin(a0) * R, x1 = Math.cos(a1) * R, z1 = Math.sin(a1) * R, dp = -22;
      vtx(solid, x0, 0, z0, nx, 0, nz, C.base, 0, 0, 0, 0); vtx(solid, x1, 0, z1, nx, 0, nz, C.base, 0, 0, 0, 0); vtx(solid, x1, dp, z1, nx, 0, nz, C.base, 0, 0, 0, 0);
      vtx(solid, x0, 0, z0, nx, 0, nz, C.base, 0, 0, 0, 0); vtx(solid, x1, dp, z1, nx, 0, nz, C.base, 0, 0, 0, 0); vtx(solid, x0, dp, z0, nx, 0, nz, C.base, 0, 0, 0, 0);
    }
    var castFrom = solid.length / 13;

    /* Công trình xung quanh */
    M.b.forEach(function (b) {
      var p = pairs(b[2], 0.1), cx = 0, cy = 0;
      p.forEach(function (q) { cx += q[0]; cy += q[1]; });
      cx /= p.length; cy /= p.length;
      if (Math.hypot(cx, cy) > R - 30) return;
      prism(solid, p, 0, b[0], b[1] ? C.apt : C.bld, { floors: Math.max(1, Math.round(b[0] / (b[1] ? 3.3 : 3.6))) });
    });

    /* Cây trong công viên */
    var rnd = rng(14), segs = [];
    roads.forEach(function (r) { for (var s = 0; s < r.p.length - 1; s++) segs.push([r.p[s], r.p[s + 1], r.w / 2 + 2.6]); });
    function clear(x, y) {
      for (var s = 0; s < segs.length; s++) {
        var a = segs[s][0], b = segs[s][1], dx = b[0] - a[0], dy = b[1] - a[1];
        var t = ((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy || 1);
        t = t < 0 ? 0 : t > 1 ? 1 : t;
        if (Math.hypot(x - a[0] - dx * t, y - a[1] - dy * t) < segs[s][2]) return false;
      }
      for (var w = 0; w < waters.length; w++) if (inPoly(x, y, waters[w])) return false;
      return true;
    }
    function plant(poly, count, tries) {
      var minx = 1e9, maxx = -1e9, miny = 1e9, maxy = -1e9;
      poly.forEach(function (q) { minx = Math.min(minx, q[0]); maxx = Math.max(maxx, q[0]); miny = Math.min(miny, q[1]); maxy = Math.max(maxy, q[1]); });
      var done = 0;
      while (done < count && tries-- > 0) {
        var x = minx + rnd() * (maxx - minx), y = miny + rnd() * (maxy - miny);
        if (Math.hypot(x, y) > R - 20 || !inPoly(x, y, poly) || !clear(x, y)) continue;
        tree(solid, x, y, 2 + rnd() * 1.3, 5.5 + rnd() * 3.5, rnd() > 0.5 ? C.tree1 : C.tree2);
        done++;
      }
    }
    plant(park, 190, 4000);
    M.g.forEach(function (p) { var q = pairs(p, 0.1), ar = Math.abs(signedArea(q)); plant(q, Math.min(170, Math.round(ar / 900) + 6), 2500); });

    /* Tòa CT14: khối đế, lõi và từng căn hộ */
    var tower = [];
    var off = function (pts, s) { return pts.map(function (q) { return [q[0] * (s || 1) + TOWER[0], q[1] * (s || 1) + TOWER[1]]; }); };
    prism(tower, off(D.geom.slab, 1.04), 0, PODIUM_H, C.podium, { floors: 2 });
    prism(tower, off(D.geom.core), PODIUM_H, TOP + 4.2, C.core, { floors: 0 });
    var unitStart = tower.length / 13;
    FLOORS.forEach(function (f, fi) {
      var y0 = PODIUM_H + fi * FLOOR_H;
      unitNames.forEach(function (u) {
        var poly = D.geom.units[u], cx = 0, cy = 0;
        poly.forEach(function (q) { cx += q[0]; cy += q[1]; });
        cx /= poly.length; cy /= poly.length;
        var p = poly.map(function (q) { return [cx + (q[0] - cx) * 0.975 + TOWER[0], cy + (q[1] - cy) * 0.975 + TOWER[1]]; });
        var id = saleId[f + '-' + u] || 0;
        prism(tower, p, y0, y0 + FLOOR_H, id ? C.sale : C.unit, { floors: 1, detail: true, id: id, top: fi === FLOORS.length - 1, topCol: C.core });
      });
    });
    return { flat: new Float32Array(flat), solid: new Float32Array(solid), castFrom: castFrom, tower: new Float32Array(tower), unitStart: unitStart };
  }

  /* ---------- Ma trận ---------- */
  function persp(fov, asp, n, f) {
    var t = 1 / Math.tan(fov / 2);
    return [t / asp, 0, 0, 0, 0, t, 0, 0, 0, 0, (f + n) / (n - f), -1, 0, 0, 2 * f * n / (n - f), 0];
  }
  function lookAt(e, c) {
    var zx = e[0] - c[0], zy = e[1] - c[1], zz = e[2] - c[2], zl = Math.hypot(zx, zy, zz);
    zx /= zl; zy /= zl; zz /= zl;
    var xx = zz, xz = -zx, xl = Math.hypot(xx, xz); xx /= xl; xz /= xl;      // up = (0,1,0)
    var yx = zy * xz, yy = zz * xx - zx * xz, yz = -zy * xx;
    return [xx, yx, zx, 0, 0, yy, zy, 0, xz, yz, zz, 0, -(xx * e[0] + xz * e[2]), -(yx * e[0] + yy * e[1] + yz * e[2]), -(zx * e[0] + zy * e[1] + zz * e[2]), 1];
  }
  function mul(a, b) {
    var o = new Array(16);
    for (var c = 0; c < 4; c++) for (var r = 0; r < 4; r++) o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
    return o;
  }

  /* ---------- Chương trình vẽ ---------- */
  var PREC = '#ifdef GL_FRAGMENT_PRECISION_HIGH\nprecision highp float;\n#else\nprecision mediump float;\n#endif\n';
  var VS_FLAT = 'attribute vec2 a_p;attribute vec3 a_c;uniform mat4 u_m;varying vec2 v_p;varying vec3 v_c;void main(){v_p=a_p;v_c=a_c;gl_Position=u_m*vec4(a_p.x,0.,a_p.y,1.);}';
  var FS_FLAT = PREC + 'varying vec2 v_p;varying vec3 v_c;uniform float u_R;void main(){float d=length(v_p);if(d>u_R)discard;vec3 c=v_c*(1.-.1*smoothstep(u_R-9.,u_R-6.,d));gl_FragColor=vec4(c,1.);}';
  var VS = 'attribute vec3 a_p;attribute vec3 a_n;attribute vec3 a_c;attribute vec4 a_x;uniform mat4 u_m;uniform vec3 u_L;uniform float u_shadow;' +
    'varying vec3 v_p;varying vec3 v_n;varying vec3 v_c;varying vec4 v_x;' +
    'void main(){vec3 p=a_p;if(u_shadow>.5){p.xz-=u_L.xz*(p.y/u_L.y);p.y=0.;}v_p=p;v_n=a_n;v_c=a_c;v_x=a_x;gl_Position=u_m*vec4(p,1.);}';
  var FS = PREC + 'varying vec3 v_p;varying vec3 v_n;varying vec3 v_c;varying vec4 v_x;' +
    'uniform vec3 u_L;uniform float u_shadow;uniform float u_pick;uniform float u_R;uniform float u_hover;uniform float u_sel;uniform float u_detail;' +
    'void main(){' +
    'if(u_shadow>.5){if(dot(v_p.xz,v_p.xz)>u_R*u_R)discard;gl_FragColor=vec4(.16,.13,.09,.2);return;}' +
    'if(u_pick>.5){gl_FragColor=vec4(mod(v_x.w,256.)/255.,floor(v_x.w/256.)/255.,0.,1.);return;}' +
    'vec3 c=v_c;float up=step(.9,v_n.y);' +
    'float diff=max(dot(normalize(v_n),u_L),0.);' +
    'float light=mix(.74+.26*diff,1.,up);' +
    'if(v_p.y<0.)light*=.82+.18*smoothstep(-22.,0.,v_p.y);' +
    'if(v_x.z>0.&&up<.5&&u_detail>0.){' +
      'float f=fract(v_x.z);float d=min(f,1.-f);' +
      'float k=.15*(1.-smoothstep(.02,.07,d));' +
      'if(v_x.y>0.){' +
        'float gl=smoothstep(.2,.27,f)*(1.-smoothstep(.76,.83,f));' +
        'float m=fract(v_x.x/1.6);gl*=smoothstep(0.,.1,m)*(1.-smoothstep(.9,1.,m));' +
        'float e=min(v_x.x,v_x.y-v_x.x);' +
        'k=max(k,.2*(1.-smoothstep(.03,.16,e)));' +
        'k=max(k,.13*gl);' +
      '}' +
      'c*=1.-k*u_detail;' +
    '}' +
    'c*=light;' +
    'if(v_x.w>.5){if(abs(v_x.w-u_sel)<.5)c=vec3(.13,.36,.3)*(.78+.5*diff);else if(abs(v_x.w-u_hover)<.5)c=mix(c,vec3(1.,.9,.8),.42);}' +
    'gl_FragColor=vec4(c,1.);}';

  function Viewer(host) {
    var self = this;
    this.host = host;
    this.mode = host.getAttribute('data-map3d') === 'area' ? 'area' : 'tower';
    this.pickable = host.hasAttribute('data-m3-pick');
    this.build();
    var canvas = this.canvas;
    var gl = canvas.getContext('webgl', { antialias: true, stencil: true, alpha: true, premultipliedAlpha: true }) ||
             canvas.getContext('experimental-webgl', { antialias: true, stencil: true, alpha: true });
    if (!gl) { host.hidden = true; return; }
    this.gl = gl;
    host.hidden = false;
    this.scene = buildScene();
    this.initGL();
    this.cam = this.preset(this.mode);
    this.hover = 0; this.sel = 0; this.filter = null;
    this.bind();
    this.resize();
    if (window.ResizeObserver) new ResizeObserver(function () { self.resize(); }).observe(this.stage);
    else window.addEventListener('resize', function () { self.resize(); });
    canvas.addEventListener('webglcontextlost', function (e) { e.preventDefault(); });
    canvas.addEventListener('webglcontextrestored', function () { self.initGL(); self.fboSize = null; self.draw(); });
    if (!reduce && window.IntersectionObserver) {
      var io = new IntersectionObserver(function (en) {
        if (!en[0].isIntersecting) return;
        io.disconnect();
        var to = self.cam.az;
        self.cam.az = to - 0.7;
        self.fly({ az: to }, 2400);
      }, { threshold: 0.4 });
      io.observe(this.stage);
    }
    host.classList.add('is-ready');
  }

  Viewer.prototype.preset = function (mode) {
    return mode === 'area'
      ? { az: -0.42, el: 0.66, dist: 0, fit: [370, 520, 300], t: [0, 0, 50] }
      : { az: -0.42, el: 0.34, dist: 0, fit: [62, 46], t: [TOWER[0] - 2, 38, -TOWER[1] + 6] };
  };
  /* Khoảng cách máy quay để một vùng cao fit[0] mét và rộng fit[1] mét (tính từ tâm) lọt vào khung. */
  Viewer.prototype.fitDist = function (fit) {
    var asp = this.canvas.width / Math.max(1, this.canvas.height);
    return Math.max(fit[0], (asp < 1 && fit[2] ? fit[2] : fit[1]) / asp) / Math.tan(this.fov / 2);
  };
  Viewer.prototype.maxDist = function () { return this.fitDist([760, 1080]); };

  Viewer.prototype.build = function () {
    var h = this.host, self = this;
    var tower = this.mode === 'tower';
    h.innerHTML =
      '<div class="m3-body"><div class="m3-stage">' +
        '<canvas class="m3-canvas" tabindex="0" role="img" aria-label="' + (this.pickable
          ? 'Mô hình 3D tòa Viha Flora và khu vực xung quanh. Các căn đang mở bán được tô màu. Danh sách căn ở ngay bên dưới có cùng thông tin.'
          : 'Sa bàn 3D khu vực quanh Viha Flora: trường học, công viên, bệnh viện và các tuyến đường chính.') + '"></canvas>' +
        '<div class="m3-labels" aria-hidden="true"></div>' +
        '<div class="m3-views" role="group" aria-label="Góc nhìn">' +
          '<button type="button" data-view="tower" aria-pressed="' + tower + '">Tòa nhà</button>' +
          '<button type="button" data-view="area" aria-pressed="' + !tower + '">Khu vực</button>' +
        '</div>' +
        '<div class="m3-tools" role="group" aria-label="Điều khiển mô hình">' +
          '<button type="button" data-act="left" aria-label="Xoay sang trái"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 7 4.5 11.5 9 16M5 11.5h9a5.5 5.5 0 0 1 5.5 5.5v1"/></svg></button>' +
          '<button type="button" data-act="right" aria-label="Xoay sang phải"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 7l4.5 4.5L15 16M19 11.5h-9A5.5 5.5 0 0 0 4.5 17v1"/></svg></button>' +
          '<button type="button" data-act="in" aria-label="Phóng to"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg></button>' +
          '<button type="button" data-act="out" aria-label="Thu nhỏ"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14"/></svg></button>' +
        '</div>' +
        '<div class="m3-north" aria-hidden="true"><span><svg viewBox="0 0 24 24"><path d="M12 3.5 16.5 19 12 15.6 7.5 19Z"/></svg></span><b>Bắc</b></div>' +
        '<div class="m3-tip" hidden></div>' +
      '</div>' +
      (this.pickable ? '<div class="m3-card" aria-live="polite" hidden></div>' : '') +
      '</div>' +
      '<div class="m3-foot">' +
        (this.pickable ? '<ul class="m3-legend"><li><i class="is-sale"></i>Căn đang mở bán</li><li><i></i>Căn không thuộc đợt mở bán này</li></ul>'
          : '<a class="text-link m3-more" href="#chon-can">Xem giá từng căn trên mô hình</a>') +
        '<p class="m3-hint">Kéo để xoay mô hình. Phóng to, thu nhỏ bằng hai nút cộng, trừ.</p>' +
        '<p class="m3-credit">Mô hình minh họa, chiều cao công trình là ước lượng. Dữ liệu bản đồ © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap contributors<span class="sr-only"> (mở trang mới)</span></a>.</p>' +
      '</div>';
    this.stage = h.querySelector('.m3-stage');
    this.canvas = h.querySelector('canvas');
    this.labelBox = h.querySelector('.m3-labels');
    this.tip = h.querySelector('.m3-tip');
    this.card = h.querySelector('.m3-card');
    this.north = h.querySelector('.m3-north span');
    this.labels = M.p.map(function (p, i) {
      var el = document.createElement('span');
      el.className = 'm3-label' + (i === 0 ? ' is-main' : '');
      el.textContent = p[0];
      self.labelBox.appendChild(el);
      return { el: el, x: p[1], y: p[3], z: -p[2], pri: p[4], min: p[5], w: 0 };
    });
    this.fov = 30 * Math.PI / 180;
  };

  Viewer.prototype.initGL = function () {
    var gl = this.gl, sc = this.scene;
    function prog(vs, fs, attrs) {
      var p = gl.createProgram();
      [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]].forEach(function (s) {
        var sh = gl.createShader(s[0]); gl.shaderSource(sh, s[1]); gl.compileShader(sh);
        if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(sh));
        gl.attachShader(p, sh);
      });
      attrs.forEach(function (a, i) { gl.bindAttribLocation(p, i, a); });
      gl.linkProgram(p);
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
      var u = {}, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
      for (var i = 0; i < n; i++) { var nm = gl.getActiveUniform(p, i).name; u[nm] = gl.getUniformLocation(p, nm); }
      return { p: p, u: u };
    }
    function buf(data) { var b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW); return b; }
    this.pFlat = prog(VS_FLAT, FS_FLAT, ['a_p', 'a_c']);
    this.pSolid = prog(VS, FS, ['a_p', 'a_n', 'a_c', 'a_x']);
    this.bFlat = buf(sc.flat); this.bSolid = buf(sc.solid); this.bTower = buf(sc.tower);
    this.fbo = null; this.fboSize = null;
    var l = [0.55, 0.74, 0.4], ll = Math.hypot(l[0], l[1], l[2]);
    this.L = [l[0] / ll, l[1] / ll, l[2] / ll];
  };

  Viewer.prototype.resize = function () {
    var r = this.stage.getBoundingClientRect();
    if (!r.width || !r.height) return;
    var dpr = Math.min(2, window.devicePixelRatio || 1);
    var w = Math.round(r.width * dpr), h = Math.round(r.height * dpr);
    if (this.canvas.width !== w || this.canvas.height !== h) { this.canvas.width = w; this.canvas.height = h; }
    this.cw = r.width; this.ch = r.height;
    if (!this.cam.dist) this.cam.dist = this.fitDist(this.cam.fit);
    this.labels.forEach(function (l) { l.w = l.el.offsetWidth; l.h = l.el.offsetHeight; });
    this.keepOut();
    this.draw();
  };

  Viewer.prototype.matrix = function () {
    var c = this.cam, ce = Math.cos(c.el);
    var eye = [c.t[0] + Math.sin(c.az) * ce * c.dist, c.t[1] + Math.sin(c.el) * c.dist, c.t[2] + Math.cos(c.az) * ce * c.dist];
    return mul(persp(this.fov, this.canvas.width / this.canvas.height, Math.max(4, c.dist * 0.04), c.dist + 2600), lookAt(eye, c.t));
  };

  Viewer.prototype.bindSolid = function (b) {
    var gl = this.gl, S = 52;
    gl.bindBuffer(gl.ARRAY_BUFFER, b);
    for (var i = 0; i < 4; i++) gl.enableVertexAttribArray(i);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, S, 0);
    gl.vertexAttribPointer(1, 3, gl.FLOAT, false, S, 12);
    gl.vertexAttribPointer(2, 3, gl.FLOAT, false, S, 24);
    gl.vertexAttribPointer(3, 4, gl.FLOAT, false, S, 36);
  };

  Viewer.prototype.draw = function () {
    var self = this;
    if (this.raf) return;
    this.raf = requestAnimationFrame(function () { self.raf = 0; self.render(); });
  };

  Viewer.prototype.render = function () {
    var gl = this.gl, sc = this.scene, m = this.matrix(), c = this.cam;
    this.m = m;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    gl.clearColor(0, 0, 0, 0);
    gl.clearStencil(0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT | gl.STENCIL_BUFFER_BIT);
    gl.disable(gl.CULL_FACE);
    gl.disable(gl.DEPTH_TEST); gl.depthMask(false); gl.disable(gl.BLEND); gl.disable(gl.STENCIL_TEST);
    var u = this.pSolid.u;
    gl.useProgram(this.pSolid.p);
    gl.uniformMatrix4fv(u.u_m, false, m);
    gl.uniform3fv(u.u_L, this.L);
    gl.uniform1f(u.u_R, R);
    gl.uniform1f(u.u_pick, 0);
    gl.uniform1f(u.u_shadow, 0);
    gl.uniform1f(u.u_hover, this.hover);
    gl.uniform1f(u.u_sel, this.sel);
    gl.uniform1f(u.u_detail, Math.max(0, Math.min(1, (1500 - c.dist) / 900)));
    /* 0. Thành đế sa bàn, vẽ trước để mặt đất che phần thành phía xa */
    this.bindSolid(this.bSolid); gl.drawArrays(gl.TRIANGLES, 0, sc.castFrom);
    /* 1. Các lớp phẳng */
    gl.useProgram(this.pFlat.p);
    gl.uniformMatrix4fv(this.pFlat.u.u_m, false, m);
    gl.uniform1f(this.pFlat.u.u_R, R);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.bFlat);
    gl.enableVertexAttribArray(0); gl.enableVertexAttribArray(1);
    gl.disableVertexAttribArray(2); gl.disableVertexAttribArray(3);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 20, 0);
    gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 20, 8);
    gl.drawArrays(gl.TRIANGLES, 0, sc.flat.length / 5);
    /* 2. Bóng đổ phẳng, dùng stencil để các bóng chồng nhau không đậm thêm */
    gl.useProgram(this.pSolid.p);
    gl.uniform1f(u.u_shadow, 1);
    gl.enable(gl.BLEND); gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE);
    gl.enable(gl.STENCIL_TEST); gl.stencilFunc(gl.EQUAL, 0, 255); gl.stencilOp(gl.KEEP, gl.KEEP, gl.INCR);
    this.bindSolid(this.bSolid); gl.drawArrays(gl.TRIANGLES, sc.castFrom, sc.solid.length / 13 - sc.castFrom);
    this.bindSolid(this.bTower); gl.drawArrays(gl.TRIANGLES, 0, sc.tower.length / 13);
    gl.disable(gl.STENCIL_TEST); gl.disable(gl.BLEND);
    /* 3. Khối */
    gl.uniform1f(u.u_shadow, 0);
    gl.enable(gl.DEPTH_TEST); gl.depthMask(true);
    this.bindSolid(this.bSolid); gl.drawArrays(gl.TRIANGLES, sc.castFrom, sc.solid.length / 13 - sc.castFrom);
    this.bindSolid(this.bTower); gl.drawArrays(gl.TRIANGLES, 0, sc.tower.length / 13);
    this.pickDirty = true;
    this.place();
  };

  /* Nhãn: chiếu điểm neo lên màn hình, ẩn nhãn ưu tiên thấp khi chồng lên nhãn khác */
  Viewer.prototype.project = function (x, y, z) {
    var m = this.m, w = m[3] * x + m[7] * y + m[11] * z + m[15];
    if (w <= 0.01) return null;
    return [(m[0] * x + m[4] * y + m[8] * z + m[12]) / w * 0.5 * this.cw + this.cw / 2, (1 - ((m[1] * x + m[5] * y + m[9] * z + m[13]) / w * 0.5 + 0.5)) * this.ch];
  };
  /* Vùng các nút điều khiển chiếm chỗ: nhãn không được đè lên */
  Viewer.prototype.keepOut = function () {
    var s = this.stage.getBoundingClientRect();
    this.blocked = [].map.call(this.host.querySelectorAll('.m3-views, .m3-tools, .m3-north, .m3-card:not([hidden])'), function (el) {
      var r = el.getBoundingClientRect();
      return [r.left - s.left - 6, r.top - s.top - 6, r.right - s.left + 6, r.bottom - s.top + 6];
    }).filter(function (b) { return b[2] > b[0] + 12 && b[1] < s.height; });
  };
  Viewer.prototype.place = function () {
    var self = this, taken = (this.blocked || []).slice(), dist = this.cam.dist, maxPri = this.cw < 560 ? 2 : 9;
    this.labels.slice().sort(function (a, b) { return a.pri - b.pri; }).forEach(function (l) {
      var p = self.project(l.x, l.y, l.z), show = !!p && dist >= l.min && l.pri <= maxPri;
      if (show) {
        /* Thử lần lượt: nhãn nằm trên điểm neo với bốn độ dài dây, mỗi độ dài thử giữa, lệch trái, lệch phải;
           rồi nhãn nằm dưới chân công trình. Lấy vị trí đầu tiên không đè lên nhãn hay nút nào */
        var x = p[0], side = l.w / 2 - 14, shifts = l.pri && side > 8 ? [0, -side, side] : [0],
            g = l.pri ? self.project(l.x, 0, l.z) : null, tries = [], fit = null;
        (l.pri ? [14, 42, 70, 98] : [14]).forEach(function (d) { shifts.forEach(function (s) { tries.push([d, s, 0]); }); });
        if (g) [16, 44].forEach(function (d) { shifts.forEach(function (s) { tries.push([d, s, 1]); }); });
        for (var k = 0; k < tries.length && !fit; k++) {
          var d = tries[k][0], cx = x + tries[k][1], below = tries[k][2], box, line;
          if (below) { box = [cx - l.w / 2 - 4, g[1] + d - 2, cx + l.w / 2 + 4, g[1] + d + l.h + 4]; line = [x - 3, g[1], x + 3, g[1] + d]; }
          else { box = [cx - l.w / 2 - 4, p[1] - d - l.h - 4, cx + l.w / 2 + 4, p[1] - d + 2]; line = [x - 3, p[1] - d, x + 3, p[1]]; }
          if (box[0] < 6 || box[2] > self.cw - 6 || box[1] < 6 || box[3] > self.ch - 6 || p[1] > self.ch - 8) continue;
          fit = { d: d, sx: tries[k][1], below: below, box: box, line: line };
          for (var i = 0; i < taken.length; i++) {
            var t = taken[i];
            if ((box[0] < t[2] && box[2] > t[0] && box[1] < t[3] && box[3] > t[1]) || (line[0] < t[2] && line[2] > t[0] && line[1] < t[3] && line[3] > t[1])) { fit = null; break; }
          }
        }
        show = !!fit;
        if (show) {
          taken.push(fit.box); taken.push(fit.line);
          l.el.style.transform = 'translate(' + Math.round(x + fit.sx - l.w / 2) + 'px,' + Math.round(fit.below ? g[1] + fit.d : p[1] - fit.d - l.h) + 'px)';
          if (l.lead !== fit.d) { l.lead = fit.d; l.el.style.setProperty('--lead', fit.d + 'px'); }
          if (l.sx !== fit.sx) { l.sx = fit.sx; l.el.style.setProperty('--lx', Math.round(-fit.sx) + 'px'); }
          if (l.below !== fit.below) { l.below = fit.below; l.el.classList.toggle('is-below', !!fit.below); }
        }
      }
      l.el.classList.toggle('is-off', !show);
    });
    if (this.north) this.north.style.transform = 'rotate(' + (this.cam.az * 180 / Math.PI).toFixed(1) + 'deg)';
  };

  /* Chọn căn: vẽ lại các khối bằng màu mã số vào một bộ đệm ngoài màn hình, rồi đọc điểm ảnh dưới con trỏ */
  Viewer.prototype.pick = function (cx, cy) {
    var gl = this.gl, sc = this.scene, w = this.canvas.width >> 1, h = this.canvas.height >> 1;
    if (!this.fbo || this.fboSize !== w + 'x' + h) {
      if (this.fbo) { gl.deleteFramebuffer(this.fbo); gl.deleteTexture(this.fboTex); gl.deleteRenderbuffer(this.fboDepth); }
      this.fboTex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, this.fboTex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      this.fboDepth = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, this.fboDepth);
      gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, w, h);
      this.fbo = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.fboTex, 0);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, this.fboDepth);
      this.fboSize = w + 'x' + h; this.pickDirty = true;
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo);
    if (this.pickDirty) {
      gl.viewport(0, 0, w, h);
      gl.disable(gl.BLEND); gl.disable(gl.STENCIL_TEST); gl.enable(gl.DEPTH_TEST); gl.depthMask(true);
      gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      var u = this.pSolid.u;
      gl.useProgram(this.pSolid.p);
      gl.uniformMatrix4fv(u.u_m, false, this.m || this.matrix());
      gl.uniform1f(u.u_shadow, 0); gl.uniform1f(u.u_pick, 1);
      this.bindSolid(this.bSolid); gl.drawArrays(gl.TRIANGLES, sc.castFrom, sc.solid.length / 13 - sc.castFrom);
      this.bindSolid(this.bTower); gl.drawArrays(gl.TRIANGLES, 0, sc.tower.length / 13);
      gl.uniform1f(u.u_pick, 0);
      this.pickDirty = false;
    }
    var px = new Uint8Array(4);
    gl.readPixels(Math.floor(cx / this.cw * w), Math.floor((1 - cy / this.ch) * h), 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    return px[0] + px[1] * 256;
  };

  Viewer.prototype.fly = function (to, ms) {
    var self = this, c = this.cam, from = { az: c.az, el: c.el, dist: c.dist, t: c.t.slice() }, t0 = performance.now();
    if (reduce || !ms) {
      if (to.az != null) c.az = to.az; if (to.el != null) c.el = to.el; if (to.dist != null) c.dist = to.dist; if (to.t) c.t = to.t.slice();
      this.draw(); return;
    }
    this.flying = (this.flying || 0) + 1;
    var token = this.flying;
    (function step(now) {
      if (token !== self.flying) return;
      var k = Math.min(1, (now - t0) / ms), e = 1 - Math.pow(1 - k, 3);
      if (to.az != null) c.az = from.az + (to.az - from.az) * e;
      if (to.el != null) c.el = from.el + (to.el - from.el) * e;
      if (to.dist != null) c.dist = from.dist * Math.pow(to.dist / from.dist, e);
      if (to.t) c.t = [0, 1, 2].map(function (i) { return from.t[i] + (to.t[i] - from.t[i]) * e; });
      self.render();
      if (k < 1) requestAnimationFrame(step);
    })(t0);
  };
  Viewer.prototype.stop = function () { this.flying = (this.flying || 0) + 1; };
  Viewer.prototype.zoom = function (f, ms) {
    var d = Math.max(70, Math.min(this.maxDist(), this.cam.dist * f));
    this.fly({ dist: d }, ms == null ? 320 : ms);
  };
  Viewer.prototype.setView = function (mode) {
    var p = this.preset(mode);
    this.mode = mode;
    [].forEach.call(this.host.querySelectorAll('[data-view]'), function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-view') === mode)); });
    this.fly({ el: p.el, dist: this.fitDist(p.fit), t: p.t }, 900);
  };

  Viewer.prototype.showTip = function (id, x, y) {
    var tip = this.tip;
    if (!id) { tip.hidden = true; return; }
    var u = unitInfo(saleKeys[id - 1]);
    if (!u) { tip.hidden = true; return; }
    tip.innerHTML = '<b>Căn ' + u.code + '</b><span>' + u.bed + ' phòng ngủ, ' + nf(u.area, 0, 2) + ' m², ' + nf(u.list / 1e9, 2, 2) + ' tỷ</span>';
    tip.hidden = false;
    var w = tip.offsetWidth, h = tip.offsetHeight;
    tip.style.transform = 'translate(' + Math.round(Math.max(8, Math.min(this.cw - w - 8, x - w / 2))) + 'px,' + Math.round(y - h - 16 < 8 ? y + 20 : y - h - 16) + 'px)';
  };
  Viewer.prototype.select = function (id) {
    this.sel = id;
    var card = this.card;
    if (!card) return;
    var u = id ? unitInfo(saleKeys[id - 1]) : null;
    if (!u) { card.hidden = true; this.keepOut(); this.draw(); return; }
    card.innerHTML =
      '<button class="m3-card-x" type="button" aria-label="Bỏ chọn căn ' + u.code + '"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg></button>' +
      '<p class="m3-card-t">Căn ' + u.code + '</p>' +
      '<p class="m3-card-s">' + u.bed + ' phòng ngủ, ' + nf(u.area, 0, 2) + ' m²' + (u.corner ? ', căn góc' : '') + '<br>Tầng ' + u.floor + ', logia hướng ' + u.dir + '</p>' +
      '<p class="m3-card-p"><small>Giá niêm yết, đã gồm VAT</small><strong>' + nf(u.list / 1e9, 2, 2) + ' tỷ</strong></p>' +
      '<button class="btn btn-primary btn-sm m3-card-go" type="button" data-key="' + u.key + '">Xem giá sau chiết khấu</button>';
    card.hidden = false;
    this.keepOut();
    this.draw();
    /* Màn hình hẹp: thẻ nằm dưới mô hình, cuộn vừa đủ để thấy cả thẻ */
    if (getComputedStyle(card).position !== 'absolute') {
      var r = card.getBoundingClientRect(), bar = document.querySelector('.cta-bar, .action-bar, .dock'),
          lim = innerHeight - (bar && bar.offsetHeight ? Math.max(0, innerHeight - bar.getBoundingClientRect().top) : 0) - 16;
      if (r.bottom > lim) window.scrollBy({ top: Math.min(r.bottom - lim, Math.max(0, this.stage.getBoundingClientRect().top - 70) + r.height), behavior: reduce ? 'auto' : 'smooth' });
    }
  };

  /* Bộ lọc của danh sách căn: các căn không khớp được tô nhạt đi */
  Viewer.prototype.setFilter = function (keys) {
    var sc = this.scene, a = sc.tower, on = {}, i;
    keys.forEach(function (k) { on[saleId[k]] = 1; });
    this.filterCount = keys.length;
    for (i = sc.unitStart * 13; i < a.length; i += 13) {
      var id = a[i + 12];
      if (!id || a[i + 4] > 0.5) continue;
      var col = on[id] ? C.sale : C.saleDim;
      a[i + 6] = col[0]; a[i + 7] = col[1]; a[i + 8] = col[2];
    }
    var gl = this.gl;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.bTower);
    gl.bufferData(gl.ARRAY_BUFFER, a, gl.STATIC_DRAW);
    if (this.sel && !on[this.sel]) this.select(0);
    this.draw();
  };

  Viewer.prototype.bind = function () {
    var self = this, cv = this.canvas, c = this.cam, pts = {}, drag = null, pinch = null, moved = false;
    function pos(e) { var r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; }
    cv.addEventListener('pointerdown', function (e) {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      self.stop();
      pts[e.pointerId] = [e.clientX, e.clientY];
      try { cv.setPointerCapture(e.pointerId); } catch (err) {}
      var ids = Object.keys(pts);
      if (ids.length === 1) { drag = [e.clientX, e.clientY, c.az, c.el]; moved = false; }
      else if (ids.length === 2) { drag = null; moved = true; pinch = { d: Math.hypot(pts[ids[0]][0] - pts[ids[1]][0], pts[ids[0]][1] - pts[ids[1]][1]) || 1, dist: c.dist }; }
      self.showTip(0);
    });
    cv.addEventListener('pointermove', function (e) {
      if (pts[e.pointerId]) {
        pts[e.pointerId] = [e.clientX, e.clientY];
        var ids = Object.keys(pts);
        if (ids.length === 2 && pinch) {
          var d = Math.hypot(pts[ids[0]][0] - pts[ids[1]][0], pts[ids[0]][1] - pts[ids[1]][1]);
          c.dist = Math.max(70, Math.min(self.maxDist(), pinch.dist * pinch.d / Math.max(1, d)));
          self.draw();
        } else if (drag) {
          var dx = e.clientX - drag[0], dy = e.clientY - drag[1];
          if (!moved && Math.hypot(dx, dy) < 5) return;
          moved = true;
          cv.classList.add('is-drag');
          c.az = drag[2] - dx * 0.0062;
          c.el = Math.max(0.1, Math.min(1.3, drag[3] + dy * 0.0045));
          self.draw();
        }
        return;
      }
      if (!self.pickable || e.pointerType !== 'mouse') return;
      var p = pos(e), id = self.pick(p[0], p[1]);
      cv.classList.toggle('is-over', !!id);
      if (id !== self.hover) { self.hover = id; self.draw(); }
      self.showTip(id, p[0], p[1]);
    });
    function up(e) {
      var had = !!pts[e.pointerId];
      delete pts[e.pointerId];
      cv.classList.remove('is-drag');
      if (Object.keys(pts).length < 2) pinch = null;
      if (had && e.type === 'pointerup' && !moved && self.pickable) {
        var p = pos(e), id = self.pick(p[0], p[1]);
        self.select(id === self.sel ? 0 : id);
      }
      drag = null;
    }
    cv.addEventListener('pointerup', up);
    cv.addEventListener('pointercancel', up);
    cv.addEventListener('pointerleave', function () { if (self.hover) { self.hover = 0; self.draw(); } self.showTip(0); cv.classList.remove('is-over'); });
    cv.addEventListener('wheel', function (e) {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      self.stop();
      c.dist = Math.max(70, Math.min(self.maxDist(), c.dist * Math.exp(e.deltaY * 0.01)));
      self.draw();
    }, { passive: false });
    cv.addEventListener('keydown', function (e) {
      var k = e.key;
      if (k === 'ArrowLeft' || k === 'ArrowRight') { self.fly({ az: c.az + (k === 'ArrowLeft' ? 0.3 : -0.3) }, 260); e.preventDefault(); }
      else if (k === 'ArrowUp' || k === 'ArrowDown') { self.fly({ el: Math.max(0.1, Math.min(1.3, c.el + (k === 'ArrowUp' ? 0.12 : -0.12))) }, 260); e.preventDefault(); }
      else if (k === '+' || k === '=') self.zoom(0.78);
      else if (k === '-' || k === '_') self.zoom(1.28);
    });
    this.host.addEventListener('click', function (e) {
      var b = e.target.closest('button');
      if (!b) return;
      var act = b.getAttribute('data-act'), view = b.getAttribute('data-view');
      if (act === 'left') self.fly({ az: c.az + 0.5 }, 420);
      else if (act === 'right') self.fly({ az: c.az - 0.5 }, 420);
      else if (act === 'in') self.zoom(0.72);
      else if (act === 'out') self.zoom(1.38);
      else if (view) self.setView(view);
      else if (b.classList.contains('m3-card-x')) self.select(0);
      else if (b.classList.contains('m3-card-go') && APP.openUnit) APP.openUnit(b.getAttribute('data-key'));
    });
  };

  var started = [], lastKeys = APP.keys ? APP.keys() : null;
  function wrapOf(h) { return h.closest('[data-m3-wrap]') || h; }
  function start(h) {
    try {
      var v = new Viewer(h);
      if (!v.gl) { wrapOf(h).hidden = true; return; }
      started.push(v);
      if (lastKeys && v.pickable) v.setFilter(lastKeys);
    } catch (err) { wrapOf(h).hidden = true; if (window.console) console.warn('Sa bàn 3D không khởi động được:', err && err.message); }
  }
  document.addEventListener('vf:units', function (e) {
    lastKeys = e.detail.keys;
    started.forEach(function (v) { if (v.pickable) v.setFilter(lastKeys); });
  });
  hosts.forEach(function (h) {
    h.hidden = false; wrapOf(h).hidden = false;
    if (!window.IntersectionObserver) return start(h);
    var io = new IntersectionObserver(function (en) {
      if (en[0].isIntersecting) { io.disconnect(); start(h); }
    }, { rootMargin: '600px 0px' });
    io.observe(h);
  });
  window.VF_3D = started;
})();
