// biome-ignore-all format: dense drawing code
// biome-ignore-all lint: mockup drawing code, not game code
/* Crime or Die: a whole-map overview in the R2 "Dusk shopfronts" look, buildings at 3x. Needs co.js and town.js (for the r2 style).
   Three islands (B west suburbs, A centre, C south-east industry), bridges, curved and diagonal roads, a tram line over the bridges, ramps. */
(function () {
  const C = window.CO, { rect, circ, ell, line, poly, mix, BX, CY, RR, pixText, CAMS } = C;
  const f = (n) => Math.round(n * 100) / 100;
  const PT = (a) => a.map((p) => f(p[0]) + ',' + f(p[1])).join(' ');
  const INK = '#07050a';
  let sd = 3;
  const rn = () => { sd = (sd * 16807) % 2147483647; return (sd - 1) / 2147483646; };
  const R = (a, b) => a + rn() * (b - a), pick = (a) => a[Math.floor(rn() * a.length)];
  const WW = 9000, WH = 7600;

  /* ---------- islands ---------- */
  const ISL = [
    { n: 'B', cx: 1800, cy: 2900, rx: 1900, ry: 2000, a: [0.07, 0.05, 0.06, 0.03] },
    { n: 'A', cx: 5680, cy: 2900, rx: 1800, ry: 2000, a: [0.06, -0.05, 0.05, 0.03] },
    { n: 'C', cx: 7200, cy: 6000, rx: 1700, ry: 1100, a: [0.08, 0.04, -0.06, 0.03] },
  ];
  const blob = (i, s, n) => { const o = ISL[i], p = []; n = n || 140; for (let k = 0; k < n; k++) { const t = (Math.PI * 2 * k) / n, tp = Math.min(1, Math.abs(Math.sin(t)) * 3), r = 1 + tp * (o.a[0] * Math.sin(3 * t) + o.a[1] * Math.sin(5 * t) + o.a[2] * Math.sin(2 * t) + o.a[3] * Math.sin(7 * t)); p.push([o.cx + o.rx * r * Math.cos(t) * s, o.cy + o.ry * r * Math.sin(t) * s]); } return p; };
  const pip = (x, y, p) => { let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) { if ((p[i][1] > y) !== (p[j][1] > y) && x < ((p[j][0] - p[i][0]) * (y - p[i][1])) / (p[j][1] - p[i][1]) + p[i][0]) c = !c; } return c; };
  const ISP = ISL.map((o, i) => blob(i, 1)), ISI = ISL.map((o, i) => blob(i, 0.94));
  const land = (x, y, inner) => { const L = inner ? ISI : ISP; for (let i = 0; i < 3; i++) if (pip(x, y, L[i])) return i; return -1; };
  const inEll = (x, y, e) => ((x - e[0]) / e[2]) ** 2 + ((y - e[1]) / e[3]) ** 2 < 1;

  /* ---------- roads ---------- */
  const cr = (pts, seg) => { const o = [], P = (i) => pts[Math.max(0, Math.min(pts.length - 1, i))]; for (let i = 0; i < pts.length - 1; i++) { const p0 = P(i - 1), p1 = P(i), p2 = P(i + 1), p3 = P(i + 2); for (let s = 0; s < seg; s++) { const t = s / seg, t2 = t * t, t3 = t2 * t; o.push([0, 1].map((k) => 0.5 * (2 * p1[k] + (-p0[k] + p2[k]) * t + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * t2 + (-p0[k] + 3 * p1[k] - 3 * p2[k] + p3[k]) * t3))); } } o.push(pts[pts.length - 1]); return o; };
  const resample = (pts, d) => { const o = [pts[0]]; let acc = 0; for (let i = 1; i < pts.length; i++) { let a = pts[i - 1], b = pts[i], L = Math.hypot(b[0] - a[0], b[1] - a[1]); while (acc + L >= d) { const t = (d - acc) / L; a = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]; o.push(a); L = Math.hypot(b[0] - a[0], b[1] - a[1]); acc = 0; } acc += L; } o.push(pts[pts.length - 1]); return o; };
  const ROADS = [];
  const mk = (pts, w, o) => { const p = resample(cr(pts, 14), 30); ROADS.push(Object.assign({ pts: p, w }, o)); return p; };
  const clip = (pts, ok) => { const out = []; let cur = []; pts.forEach((p) => { if (ok(p)) cur.push(p); else { if (cur.length > 1) out.push(cur); cur = []; } }); if (cur.length > 1) out.push(cur); return out; };
  const arc = (cx, cy, r, a0, a1) => { const o = []; for (let a = a0; a <= a1; a += 12) o.push([cx + r * Math.cos((a * Math.PI) / 180), cy + r * Math.sin((a * Math.PI) / 180)]); return o; };
  const AVE = [[300, 3050], [1200, 2960], [2200, 2890], [3000, 2905], [3700, 2900], [3900, 2900], [4400, 2900], [5100, 2900], [5800, 2900]];
  const D1 = [[3950, 1000], [4700, 1700], [5400, 2500], [5800, 2900], [6500, 3500], [7000, 4000]];
  const BR3 = [[7000, 4000], [7080, 4500], [7150, 4900], [7200, 5150]];
  const TRAM = cr([].concat(AVE, D1.slice(1), BR3.slice(1), [[7250, 5600], [7800, 5800]]), 14);
  const XS = [4000, 4720, 5440, 6160, 6880, 7600], YS = [740, 1460, 2180, 2900, 3620, 4340];
  const DOWN = [5400, 2900, 1500, 1650], INDA = [6850, 1900, 600, 450], PARKA = [3945, 2900, 55, 900], PARK2 = [6300, 4200, 450, 200], PARKB = [1800, 1900, 450, 300], INDC = [6500, 6050, 800, 650];
  const ZONES = [DOWN, INDA, PARKA, PARK2, PARKB, INDC];
  (function build() {
    sd = 11;
    mk(AVE, 130, { av: 1 });
    mk(D1, 130, { av: 1 });
    mk(BR3, 130, { av: 1 });
    mk([[7200, 5150], [7250, 5600], [7000, 6000], [6500, 6200]], 100, { st: 1 });
    mk([[7250, 5600], [7800, 5800], [8400, 6000]], 100, { st: 1, sub: 0 });
    mk([[3380, 3900], [3700, 3900], [3980, 3950], [4400, 4020]], 110, { st: 1 });
    mk([[5500, 1250], [6200, 1200], [6900, 1300], [7300, 1500]], 90, { st: 1 });
    mk([[3500, 2300], [3600, 2650], [3590, 2900], [3560, 3250], [3440, 3600]], 70, { sub: 1 });
    mk([[500, 1500], [1300, 2200], [2000, 3000], [2700, 3800], [3200, 4300]], 90, { sub: 1 });
    // ring roads
    [0, 1, 2].forEach((i) => { const b = blob(i, i === 2 ? 0.84 : 0.87, 64); b.push(b[0]); ROADS.push({ pts: resample(b, 30), w: 80, ring: 1 }); });
    // suburb streets on B: arcs and radials
    [[700, 8, 352], [1200, 22, 338], [1600, 38, 322]].forEach((a) => clip(arc(1700, 3250, a[0], a[1], a[2]), (p) => land(p[0], p[1], true) === 0).forEach((s) => mk(s, 64, { sub: 1 })));
    [70, 160, 250, 340].forEach((a) => { const r = (a * Math.PI) / 180; clip([[1700 + 700 * Math.cos(r), 3250 + 700 * Math.sin(r)], [1700 + 1150 * Math.cos(r + 0.1), 3250 + 1150 * Math.sin(r + 0.1)], [1700 + 1600 * Math.cos(r), 3250 + 1600 * Math.sin(r)]], (p) => land(p[0], p[1], true) === 0).forEach((s) => s.length > 1 && mk(s, 60, { sub: 1 })); });
    // suburb on C
    [[350, 10, 350], [700, 30, 330], [1000, 50, 310]].forEach((a) => clip(arc(8000, 6100, a[0], a[1], a[2]), (p) => land(p[0], p[1], true) === 2 && p[0] > 7500).forEach((s) => mk(s, 60, { sub: 1 })));
    // downtown grid, clipped to the downtown ellipse
    const dn = (p) => inEll(p[0], p[1], [DOWN[0], DOWN[1], DOWN[2] + 90, DOWN[3] + 90]) && land(p[0], p[1], true) === 1;
    XS.forEach((x) => clip(resample([[x, 600], [x, 5200]], 30), dn).forEach((s) => mk(s, 90, { st: 1 })));
    YS.forEach((y) => clip(resample([[3800, y], [7600, y]], 30), dn).forEach((s) => mk(s, 90, { st: 1 })));
  })();
  const BRIDGES = [];
  // road distance grid
  const RG = new Map(), cell = 200;
  ROADS.forEach((r) => r.pts.forEach((p) => { const k = Math.floor(p[0] / cell) + ',' + Math.floor(p[1] / cell); if (!RG.has(k)) RG.set(k, []); RG.get(k).push([p[0], p[1], r.w / 2 + 44]); }));
  const roadGap = (x, y) => { let best = 1e9; const cx = Math.floor(x / cell), cy = Math.floor(y / cell); for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const a = RG.get(cx + i + ',' + (cy + j)); if (a) for (const p of a) { const d = Math.hypot(p[0] - x, p[1] - y) - p[2]; if (d < best) best = d; } } return best; };
  // occupancy
  const OCC = [];
  const occ = (x, y, w, h) => OCC.some((o) => x < o[0] + o[2] && x + w > o[0] && y < o[1] + o[3] && y + h > o[1]);
  const clearRect = (x, y, w, h, m, outer) => { for (const p of [[0.5, 0.5], [0, 0], [1, 0], [0, 1], [1, 1], [0.5, 0], [0.5, 1], [0, 0.5], [1, 0.5]]) { const px = x + w * p[0], py = y + h * p[1]; if (roadGap(px, py) < (m || 6) || land(px, py, !outer) < 0) return false; } return true; };
  const inZone = (x, y, list) => list.some((e) => inEll(x, y, e));

  /* ---------- the world content, generated once ---------- */
  let WORLD = null;
  function world() {
    if (WORLD) return WORLD;
    sd = 21; OCC.length = 0;
    const B = [], T = [], PR = [], G = [], RAMPS = [];
    // a landmark tower on the park edge, so the close-up has the centre in it
    B.push({ x: 4124, y: 3030, w: 480, h: 430, z: 230, kind: 'tower', ci: 1, down: 1 }, { x: 4124, y: 2346, w: 480, h: 430, z: 250, kind: 'step', ci: 3, down: 1 }); OCC.push([4124, 3030, 480, 430], [4124, 2346, 480, 430]);
    // downtown lots
    for (let i = 0; i < XS.length - 1; i++) for (let j = 0; j < YS.length - 1; j++) {
      const x0 = XS[i] + 124, y0 = YS[j] + 124, w0 = XS[i + 1] - XS[i] - 248, h0 = YS[j + 1] - YS[j] - 248;
      if (!inEll(x0 + w0 / 2, y0 + h0 / 2, DOWN)) continue;
      const d = Math.hypot((x0 + w0 / 2 - DOWN[0]) / DOWN[2], (y0 + h0 / 2 - DOWN[1]) / DOWN[3]);
      const split = pick([1, 1, 2, 2, 3, 4]);
      const lots = split === 1 ? [[0, 0, 1, 1]] : split === 2 ? (rn() < 0.5 ? [[0, 0, 0.45, 1], [0.45, 0, 0.55, 1]] : [[0, 0, 1, 0.55], [0, 0.55, 1, 0.45]]) : split === 3 ? [[0, 0, 0.6, 1], [0.6, 0, 0.4, 0.5], [0.6, 0.5, 0.4, 0.5]] : [[0, 0, 0.5, 0.5], [0.5, 0, 0.5, 0.5], [0, 0.5, 0.5, 0.5], [0.5, 0.5, 0.5, 0.5]];
      const tryLot = (x, y, w, h, depth) => {
        if (inZone(x + w / 2, y + h / 2, [PARKA, PARK2, INDA]) || occ(x, y, w, h)) return;
        if (!clearRect(x, y, w, h, 8, true)) { if (depth < 2 && w > 140 && h > 140) { const w2 = w / 2, h2 = h / 2; [[0, 0], [w2, 0], [0, h2], [w2, h2]].forEach((o) => tryLot(x + o[0] + 3, y + o[1] + 3, w2 - 6, h2 - 6, depth + 1)); } return; }
        const z = Math.round(70 + (1 - d) * 200 * R(0.6, 1.1) + R(0, 40)), kind = w * h > 90000 ? pick(['tower', 'tower', 'box', 'L', 'step']) : pick(['box', 'box', 'tower', 'step']);
        B.push({ x, y, w, h, z, kind, ci: Math.floor(rn() * 6), down: 1 });
      };
      lots.forEach((l) => tryLot(x0 + l[0] * w0 + 5, y0 + l[1] * h0 + 5, l[2] * w0 - 10, l[3] * h0 - 10, 0));
    }
    // industrial lots (A and C)
    [[INDA, 6200, 1500, 7600, 2500], [INDC, 5800, 5400, 7400, 6700]].forEach((zn) => {
      for (let x = zn[1]; x < zn[3]; x += 330) for (let y = zn[2]; y < zn[4]; y += 230) {
        const w = R(240, 280), h = R(140, 170);
        if (!inEll(x + w / 2, y + h / 2, zn[0]) || !clearRect(x, y, w, h, 10, true)) continue;
        B.push({ x, y, w, h, z: Math.round(R(40, 80)), kind: 'ware', ci: 6, ind: 1 });
      }
    });
    [[7250, 1300], [7400, 1500], [6550, 1250], [6700, 1300], [6350, 5850], [6500, 5800], [6900, 6150]].forEach((s) => { if (land(s[0], s[1], true) >= 0 && roadGap(s[0], s[1]) > 40) B.push({ cyl: 1, cx: s[0], cy: s[1], r: R(40, 60), z: Math.round(R(110, 170)) }); });
    // docks: piers, containers, cranes, boats
    const piers = [];
    [[1, [4500, 4800, 5100, 5400, 5700, 6000], 3600, 5400, 1], [2, [6300, 6600, 6900, 7200, 7500, 7800], 5400, 7200, 1]].forEach((d) => d[1].forEach((x) => { let y = d[2]; while (y < d[3] && land(x, y, false) === d[0]) y += 5; piers.push({ x, y, isl: d[0] }); }));
    piers.forEach((p) => {
      PR.push({ pier: 1, x: p.x - 35, y: p.y - 70, w: 70, h: 360 });
      for (let k = 0; k < 2; k++) { const bx = p.x + (k ? 50 : -130), by = p.y - 380; for (let r = 0; r < 4; r++) for (let c = 0; c < 2; c++) { const x = bx + c * 40, y = by + r * 62, w = 36, h = 56; if (land(x, y, true) < 0 || land(x + w, y + h, true) < 0 || roadGap(x + w / 2, y + h / 2) < 8) continue; B.push({ x, y, w, h, z: pick([14, 14, 28, 42]), kind: 'cont', ci: Math.floor(rn() * 5) }); } }
      B.push({ x: p.x - 60, y: p.y + 30, w: 10, h: 10, z: 140, kind: 'post' }, { x: p.x + 50, y: p.y + 30, w: 10, h: 10, z: 140, kind: 'post' }, { x: p.x - 66, y: p.y + 30, w: 132, h: 8, z0: 140, z: 150, kind: 'beam' });
      if (rn() < 0.7) B.push({ x: p.x + 40, y: p.y + 120 + R(0, 60), w: 38, h: 110, z: 12, kind: 'boat', ci: 3 });
    });
    // parks, trees
    [PARKA, PARK2, PARKB].forEach((e, ei) => { const n = Math.round((e[2] * e[3]) / (ei === 0 ? 1500 : 7000)); for (let i = 0; i < n; i++) { const a = rn() * 6.283, r = Math.sqrt(rn()), x = e[0] + Math.cos(a) * r * e[2] * 0.95, y = e[1] + Math.sin(a) * r * e[3] * 0.95; if (land(x, y, true) < 0 || roadGap(x, y) < 18) continue; T.push({ x, y, r: R(16, 28) }); } });
    // houses along suburb streets
    ROADS.filter((r) => r.sub || (r.av && r.pts[0][0] < 1000)).forEach((r) => {
      const pts = resample(r.pts, 132);
      for (let i = 1; i < pts.length - 1; i++) for (const side of [-1, 1]) {
        if (r.av && pts[i][0] > 3450) continue;
        const a = pts[i - 1], b = pts[i + 1], tl = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = -(b[1] - a[1]) / tl * side, ny = (b[0] - a[0]) / tl * side;
        const hw = R(56, 84), hh = R(48, 68), off = r.w / 2 + 44 + Math.hypot(hw + 44, hh + 44) / 2 + 2, cx = pts[i][0] + nx * off, cy = pts[i][1] + ny * off;
        const x = cx - hw / 2, y = cy - hh / 2, px = cx - hw / 2 - 22, py = cy - hh / 2 - 22, pw = hw + 44, ph = hh + 44;
        if (land(cx, cy, true) < 0 || land(px, py, true) < 0 || land(px + pw, py + ph, true) < 0 || land(px, py + ph, true) < 0 || land(px + pw, py, true) < 0 || inZone(cx, cy, ZONES) || roadGap(cx, cy) < 24 || roadGap(px, py) < -6 || roadGap(px + pw, py + ph) < -6 || roadGap(px, py + ph) < -6 || roadGap(px + pw, py) < -6 || occ(px, py, pw, ph)) continue;
        OCC.push([px, py, pw, ph]);
        const pal = pick([['#c8a8a0', '#6a3a3a'], ['#a8b8c8', '#4a4a64'], ['#c8c0a0', '#5a4636'], ['#a8c0a8', '#3e4a46'], ['#d0b0b8', '#58404c'], ['#b8a8c8', '#443a5a']]);
        B.push({ x, y, w: hw, h: hh, z: Math.round(R(20, 34)), kind: 'house', wall: pal[0], roof: pal[1], plot: [px, py, pw, ph], pool: rn() < 0.14, car: rn() < 0.5, tree: rn() < 0.6, flip: rn() < 0.5 });
      }
    });
    // a few extra houses on the shore side of the west bridge, so the close-up shows a street of them
    for (const gx of [3290, 3400, 3510]) for (const gy of [2570, 2690, 3070, 3190, 3310, 3430]) {
      const hw = R(56, 84), hh = R(48, 68), cx = gx + R(-8, 8), cy = gy + R(-6, 6), x = cx - hw / 2, y = cy - hh / 2, px = x - 22, py = y - 22, pw = hw + 44, ph = hh + 44;
      if (land(cx, cy, false) !== 0 || roadGap(cx, cy) < 20 || roadGap(px, py) < -40 || roadGap(px + pw, py + ph) < -40 || roadGap(px, py + ph) < -40 || roadGap(px + pw, py) < -40 || occ(px, py, pw, ph)) continue;
      OCC.push([px, py, pw, ph]);
      const pal = pick([['#c8a8a0', '#6a3a3a'], ['#a8b8c8', '#4a4a64'], ['#c8c0a0', '#5a4636'], ['#a8c0a8', '#3e4a46'], ['#d0b0b8', '#58404c'], ['#b8a8c8', '#443a5a']]);
      B.push({ x, y, w: hw, h: hh, z: Math.round(R(20, 34)), kind: 'house', wall: pal[0], roof: pal[1], plot: [px, py, pw, ph], pool: rn() < 0.14, car: rn() < 0.5, tree: rn() < 0.6, flip: rn() < 0.5 });
    }
    // ramps and jumps: [x, y, heading]
    RAMPS.push([3660, 2940, 0], [3430, 3930, 0], [7105, 4380, 1], [5100, 4300, 1], [6700, 1560, 0], [7300, 5800, 0], [600, 3000, 0]);
    WORLD = { B, T, PR, piers, RAMPS };
    return WORLD;
  }

  /* ---------- rendering ---------- */
  function render(key, opt) {
    const S = C.STY[key], Tw = S.tw, vb = opt.vb, zoom = opt.zoom, far = zoom > 2.5;
    const Wd = world();
    C.setStyle(key);
    const cx = vb[0] + vb[2] / 2, cy = vb[1] + vb[3] / 2;
    const Ky = (far ? 0.0010 : 0.0026) / (far ? zoom : 1);
    const cam = CAMS.top({ OX: cx, OY: cy, K: Ky / 2.1, Ky, zs: 0 });
    C.setCam(cam);
    const oldOl = S.ol; S.ol = 'stroke="' + INK + '" stroke-width="' + Math.max(1, 2 * (far ? 4 : 1)) + '" stroke-linejoin="round"';
    S.nz = 2 * zoom;
    sd = 77;
    const zf = far ? 3.6 : 1, P = S.p, G = S.gr;
    const inVB = (x, y, m) => x > vb[0] - m && x < vb[0] + vb[2] + m && y > vb[1] - m && y < vb[1] + vb[3] + m;
    const polyP = (p) => '<polygon points="' + PT(p) + '" ';
    const path = (p, closed) => '<polyline points="' + PT(closed ? p.concat([p[0]]) : p) + '" ';
    const stroke = (p, w, col, extra) => path(p) + 'fill="none" stroke="' + col + '" stroke-width="' + w + '" ' + ((extra || '').indexOf('stroke-linecap') < 0 ? 'stroke-linecap="round" ' : '') + 'stroke-linejoin="round" ' + (extra || '') + '/>';
    let g = rect(vb[0] - 100, vb[1] - 100, vb[2] + 200, vb[3] + 200, 'fill="#1c2652"');
    // water texture
    const wn = far ? 900 : 90;
    for (let i = 0; i < wn; i++) { const x = R(vb[0], vb[0] + vb[2]), y = R(vb[1], vb[1] + vb[3]), l = R(30, 70) * zf; g += line(x, y, x + l, y, 'stroke="' + (rn() < 0.5 ? '#232b58' : '#1e2548') + '" stroke-width="' + 3 * zf + '"'); }
    // coast, beach, land
    ISP.forEach((p, i) => { g += polyP(p) + 'fill="none" stroke="#2a3366" stroke-width="' + 120 * (far ? 1 : 1) + '" stroke-opacity=".55" stroke-linejoin="round"/>'; });
    ISP.forEach((p, i) => { g += polyP(p) + 'fill="none" stroke="#6a5a52" stroke-width="64" stroke-linejoin="round"/>'; });
    ISP.forEach((p, i) => { g += polyP(p) + 'fill="' + (i === 1 ? '#4a4048' : i === 0 ? '#34443c' : '#42443c') + '"/>'; });
    // zones
    const ellP = (e, fill, clipI, extra) => { const pts = []; for (let k = 0; k < 48; k++) { const t = (k / 48) * 6.2832; pts.push([e[0] + Math.cos(t) * e[2], e[1] + Math.sin(t) * e[3]]); } return '<g clip-path="url(#cl' + clipI + ')">' + polyP(pts) + 'fill="' + fill + '" ' + (extra || '') + '/></g>'; };
    let clips = '<defs>' + ISP.map((p, i) => '<clipPath id="cl' + i + '">' + polyP(p) + '/></clipPath>').join('') + '</defs>';
    g += clips;
    g += ellP([DOWN[0], DOWN[1], DOWN[2] + 40, DOWN[3] + 40], '#4e4658', 1) + ellP(INDA, '#504c58', 1) + ellP(INDC, '#504c58', 2) + ellP(PARKA, '#2e5a3a', 1) + ellP(PARK2, '#2e5a3a', 1) + ellP(PARKB, '#2e5a3a', 0);
    g += ellP([PARKB[0] + 120, PARKB[1] + 40, 130, 70], '#27406a', 0) + ellP([PARK2[0] - 150, PARK2[1] + 20, 110, 50], '#27406a', 1);
    // docks quay and pier decks
    Wd.PR.forEach((p) => { if (p.pier && inVB(p.x, p.y, 400)) g += rect(p.x, p.y, p.w, p.h, 'fill="#6a4a30" stroke="' + INK + '" stroke-width="' + 2 * zf + '"') + [0, 1, 2, 3, 4, 5, 6, 7].map((k) => line(p.x, p.y + k * 45, p.x + p.w, p.y + k * 45, 'stroke="#4a3220" stroke-width="' + 2 * zf + '"')).join(''); });
    // roads: pavements, bridges, roads, markings
    const R_ = ROADS.filter((r) => r.pts.some((p) => inVB(p[0], p[1], 300)));
    R_.forEach((r) => { g += stroke(r.pts, r.w + 44, P.walk); });
    const decks = [];
    R_.forEach((r) => { let run = []; r.pts.forEach((p, i) => { if (land(p[0], p[1], false) < 0) run.push(i); else if (run.length) { decks.push([r, run[0], run[run.length - 1]]); run = []; } }); if (run.length) decks.push([r, run[0], run[run.length - 1]]); });
    decks.forEach((d) => { const s = r_slice(d[0].pts, d[1] - 4, d[2] + 4); g += stroke(s, d[0].w + 70, '#c8c0a0') + stroke(s, d[0].w + 58, '#5a5060') + stroke(s, d[0].w + 44, P.walk); });
    R_.forEach((r) => { g += stroke(r.pts, r.w, P.road); });
    R_.forEach((r) => { if (r.ring) return; g += stroke(r.pts, 3 * zf, P.line, 'stroke-dasharray="' + 18 * zf + ' ' + 24 * zf + '" stroke-linecap="butt" opacity=".75"'); });
    // tram line: sleepers, rails, bed
    g += stroke(TRAM, 36, P.sleeper, 'stroke-dasharray="4 12" stroke-linecap="butt"') + stroke(TRAM, 30, P.rail) + stroke(TRAM, 24 - (far ? 0 : 0), P.road);
    // lawn detail
    // park paths
    g += '<g clip-path="url(#cl1)">' + stroke(cr([[3960, 2150], [4010, 2500], [3930, 2900], [4010, 3300], [3960, 3650]], 10), 14 * zf * 0.5, '#8a7a60', 'opacity=".8"') + '</g>';
    g += stroke(cr([[PARKB[0] - 400, PARKB[1] + 100], [PARKB[0], PARKB[1] - 100], [PARKB[0] + 400, PARKB[1] + 80]], 10), 14, '#8a7a60', 'opacity=".8"');
    // suburb plots
    Wd.B.forEach((b) => { if (b.kind === 'house' && inVB(b.x, b.y, 200)) { const q = b.plot; g += rect(q[0], q[1], q[2], q[3], 'fill="#3e5a44" stroke="#2a3e30" stroke-width="' + 2 * zf + '"'); g += rect(b.flip ? q[0] + 2 : q[0] + q[2] - 30, q[1] + q[3] - 22, 28, 22, 'fill="#6a6470"'); if (b.pool) g += rect(q[0] + 8, q[1] + q[3] - 34, 26, 22, 'fill="#3a78b0" stroke="' + INK + '" stroke-width="' + 2 * zf + '"'); } });
    // ramps (ground part is drawn with the items)
    const items = [], add = (d, s) => items.push([d, s]);
    // shadows first
    let sh = '';
    const vis = Wd.B.filter((b) => (b.cyl ? inVB(b.cx, b.cy, 300) : inVB(b.x + b.w / 2, b.y + b.h / 2, Math.max(b.w, b.h) + (far ? 0 : 500))));
    vis.forEach((b) => { if (b.cyl) sh += C.shCyl(b.cx, b.cy, b.r, b.z); else if (b.kind !== 'boat') sh += C.shPoly(b.x, b.y, b.w, b.h, b.z); });
    vis.sort((a, b) => Math.hypot((b.cx || b.x + b.w / 2) - cam.OX, (b.cy || b.y + b.h / 2) - cam.OY) - Math.hypot((a.cx || a.x + a.w / 2) - cam.OX, (a.cy || a.y + a.h / 2) - cam.OY));
    let bs = '';
    vis.forEach((b) => {
      if (b.cyl) { bs += CY(b.cx, b.cy, b.r, 0, b.z, { roof: '#7a7480' }); return; }
      const lc = [b.x + b.w / 2, b.y + b.h / 2], base = b.kind === 'house' ? b.wall : b.kind === 'ware' ? pick(['#6a6470', '#5a6470', '#70645a']) : b.kind === 'cont' ? pick(['#c24424', '#3a6a8a', '#c09838', '#5a8a5a', '#7a4a7a']) : b.kind === 'boat' ? '#8a8a90' : b.kind === 'post' || b.kind === 'beam' ? '#c09838' : Tw.bld[b.ci % 6];
      const o = { roof: b.kind === 'house' ? b.roof : mix(base, '#8a8a90', 0.2), wall: base, lc, noShadow: true };
      if (!far && b.down) o.win = { cw: 17, rows: Math.max(3, Math.round(b.z / 17)) };
      if (b.kind === 'beam') { bs += BX(b.x, b.y, b.w, b.h, 140, 150, o); return; }
      if (b.kind === 'tower') { bs += BX(b.x, b.y, b.w, b.h, 0, Math.round(b.z * 0.4), o); const tw = b.w * 0.5, th = b.h * 0.5; bs += BX(b.x + (b.w - tw) / 2, b.y + (b.h - th) / 2, tw, th, Math.round(b.z * 0.4), b.z, Object.assign({}, o, { win: o.win && { cw: 17, rows: Math.round(b.z / 17) } })); }
      else if (b.kind === 'step') { bs += BX(b.x, b.y, b.w, b.h, 0, Math.round(b.z * 0.55), o) + BX(b.x + b.w * 0.1, b.y + b.h * 0.15, b.w * 0.6, b.h * 0.6, Math.round(b.z * 0.55), b.z, Object.assign({}, o, { win: o.win && { cw: 17, rows: Math.round(b.z / 22) } })); }
      else if (b.kind === 'L') { bs += BX(b.x, b.y, b.w, b.h * 0.45, 0, b.z, o) + BX(b.x, b.y + b.h * 0.45, b.w * 0.45, b.h * 0.55, 0, Math.round(b.z * 0.75), o); }
      else bs += BX(b.x, b.y, b.w, b.h, 0, b.z, o);
      if (b.kind === 'house') { const rh = b.w > b.h; bs += RR(b.x + 2, b.y + 2, rh ? b.w - 4 : (b.w - 4) / 2, rh ? (b.h - 4) / 2 : b.h - 4, b.z, lc, 'fill="#fff" opacity=".13"') + RR(rh ? b.x + 2 : b.x + b.w / 2, rh ? b.y + b.h / 2 : b.y + 2, rh ? b.w - 4 : (b.w - 4) / 2, rh ? (b.h - 4) / 2 : b.h - 4, b.z, lc, 'fill="#000" opacity=".25"') + BX(b.x + b.w * 0.7, b.y + 6, 8, 8, b.z, b.z + 9, { roof: '#6a4a40', lc, noShadow: true }); }
      if (!far && b.kind === 'ware') for (let k = 1; k < 5; k++) bs += RR(b.x + (b.w / 5) * k, b.y + 3, 3, b.h - 6, b.z, lc, 'fill="#000" opacity=".22"');
      if (b.down && b.w > 200) { for (let k = 0; k < Math.round(b.w * b.h / 24000); k++) bs += BX(b.x + R(10, b.w - 40), b.y + R(10, b.h - 30), R(16, 30), R(14, 22), b.z, b.z + 9, { roof: S.c.roofItem, lc, noShadow: true }); }
    });
    // trees
    Wd.T.forEach((t) => { if (!inVB(t.x, t.y, 80)) return; const p = cam.P(t.x, t.y, 34); add(t.y, far ? circ(p[0], p[1], t.r * 1.2, 'fill="#1c4a2a" stroke="' + INK + '" stroke-width="6"') + circ(p[0] - 6, p[1] - 6, t.r * 0.7, 'fill="#3a7a44"') : CY(t.x, t.y, 2.6, 0, 30, { roof: S.c.trunk }) + S.tree(t.x, t.y, 34)); });
    Wd.B.forEach((b) => { if (b.kind === 'house' && b.tree && inVB(b.x, b.y, 100)) { const tx = b.plot[0] + 12, ty = b.plot[1] + b.plot[3] - 16, p = cam.P(tx, ty, 24); add(ty, far ? circ(p[0], p[1], 20, 'fill="#2a5a34" stroke="' + INK + '" stroke-width="6"') : CY(tx, ty, 2.2, 0, 22, { roof: S.c.trunk }) + circ(p[0], p[1], 13, 'fill="#2e6a3a" ' + S.ol) + circ(p[0] - 3, p[1] - 3, 7, 'fill="#4a8a4a"')); } });
    // ramps
    const ramp = (x, y, h, big) => { const lc = [x + 40, y + 28], Pz = (a, b, z) => cam.P(a, b, z, lc), k = big ? 3.2 : 1; const x0 = x, x1 = x + 78 * k, y0 = y - 28 * k, y1 = y + 28 * k, ht = 22 * k; let s = '';
      s += poly([Pz(x0, y1, 0), Pz(x1, y1, ht), Pz(x1, y1, 0)], 'fill="#6a5a3a" ' + S.ol);
      s += poly([Pz(x0, y0, 0), Pz(x0, y1, 0), Pz(x1, y1, ht), Pz(x1, y0, ht)], 'fill="#b09040" ' + S.ol);
      for (let i = 1; i < 5; i++) { const xx = x0 + ((x1 - x0) * i) / 5, zz = (ht * i) / 5; s += line(...Pz(xx, y0, zz), ...Pz(xx, y1, zz), 'stroke="#2a2430" stroke-width="' + 3 * k + '"'); }
      s += poly([Pz(x1, y0, ht), Pz(x1, y1, ht), Pz(x1 + 10 * k, y1, ht - 6), Pz(x1 + 10 * k, y0, ht - 6)], 'fill="#e8c83a" ' + S.ol);
      s += poly([Pz(x1, y0, ht), Pz(x1, y1, ht), Pz(x1, y1, 0), Pz(x1, y0, 0)], 'fill="#e8c83a" stroke="' + INK + '" stroke-width="' + 2 * k + '" opacity=".95"');
      return s; };
    if (far) Wd.RAMPS.forEach((r) => { if (inVB(r[0], r[1], 200)) { add(r[1] + 100, ramp(r[0], r[1], 22, true) + circ(r[0] + 130, r[1], 150, 'fill="none" stroke="#ff7a30" stroke-width="14"')); } });
    // labels in the overview
    let lab = '';
    if (far) [['DOWNTOWN', 5500, 2150, 17], ['PARK', 1800, 1760, 12], ['DOCKS', 5300, 5150, 15], ['INDUSTRIAL', 6900, 1180, 12], ['INDUSTRIAL', 6500, 5380, 12], ['SUBURBS', 1700, 4750, 14], ['SUBURBS', 8000, 5560, 12], ['A', 0, 0, 0]].forEach((l) => { if (!l[3]) return; const px = l[3] * 2; lab += pixText(l[0], l[1], l[2], l[3] * 10, '#fff2a0', { anchor: 'middle', stroke: INK }); });
    // ---------- close-up extras ----------
    if (!far) g += near(S, cam, add);
    items.sort((a, b) => a[0] - b[0]);
    let out = g + sh + bs + items.map((i) => i[1]).join('') + lab;
    S.ol = oldOl;
    return out;
  }
  function r_slice(a, i, j) { return a.slice(Math.max(0, i), Math.min(a.length, j + 1)); }

  /* ---------- the close-up scene: details placed by hand ---------- */
  let NEAR_G = '';
  function near(S, cam, add) {
    const Tw = S.tw, c = S.c, P = S.p;
    const lamp = (x, y) => { const p = cam.P(x, y, 56); add(y, CY(x, y, 2.2, 0, 54, { roof: c.lamp }) + circ(p[0], p[1], 5.5, 'fill="' + c.lampHead + '" ' + S.ol)); lampH.push(p); };
    const lampH = [];
    const carD = (x, y, hz, col, fw) => { const L = 48, Wd = 26, w = hz ? L : Wd, h = hz ? Wd : L, lc = [x + w / 2, y + h / 2], gl = c.glass; let s = ''; (hz ? [[x + 6, y - 2], [x + L - 14, y - 2], [x + 6, y + Wd - 3], [x + L - 14, y + Wd - 3]] : [[x - 2, y + 6], [x + Wd - 3, y + 6], [x - 2, y + L - 14], [x + Wd - 3, y + L - 14]]).forEach((p) => { s += rect(p[0], p[1], hz ? 8 : 5, hz ? 5 : 8, 'fill="' + INK + '"'); }); s += BX(x, y, w, h, 0, 10, { roof: col, wall: col, lc }); const cb = hz ? [x + 12, y + 3, 24, 20] : [x + 3, y + 12, 20, 24]; s += BX(cb[0], cb[1], cb[2], cb[3], 10, 19, { roof: col, wall: gl, lc, noShadow: true }); if (hz) s += RR(x + (fw > 0 ? 30 : 12), y + 4, 6, 18, 19, lc, 'fill="' + gl + '"') + RR(x + 2, y + 11, 44, 4, 10, lc, 'fill="' + c.carStripe + '" opacity=".85"') + RR(x + (fw > 0 ? L - 3 : 0), y + 2, 3, 5, 10, lc, 'fill="#fff6c0"') + RR(x + (fw > 0 ? L - 3 : 0), y + Wd - 7, 3, 5, 10, lc, 'fill="#fff6c0"'); return s; };
    // ramp and the car in the air, over the bridge
    const rampX = 3668, lane = 2940;
    const lcR = [rampX + 40, lane], PZ = (a, b, z) => cam.P(a, b, z, lcR), ht = 24, x0 = rampX, x1 = rampX + 74, y0 = lane - 28, y1 = lane + 28;
    let rs = poly([PZ(x0, y1, 0), PZ(x1, y1, ht), PZ(x1, y1, 0)], 'fill="#5a4a30" ' + S.ol) + poly([PZ(x0, y0, 0), PZ(x0, y1, 0), PZ(x1, y1, ht), PZ(x1, y0, ht)], 'fill="#b09040" ' + S.ol);
    for (let i = 1; i < 6; i++) { const xx = x0 + ((x1 - x0) * i) / 6; rs += line(...PZ(xx, y0, (ht * i) / 6), ...PZ(xx, y1, (ht * i) / 6), 'stroke="#2a2430" stroke-width="3"'); }
    rs += poly([PZ(x1, y0, ht), PZ(x1, y1, ht), PZ(x1, y1, 0), PZ(x1, y0, 0)], 'fill="#e8c83a" ' + S.ol);
    for (let i = 0; i < 4; i++) rs += poly([PZ(x1 - 2, y0 + 3 + i * 14, ht), PZ(x1 - 2, y0 + 10 + i * 14, ht), PZ(x1 - 2, y0 + 10 + i * 14, ht * 0.4), PZ(x1 - 2, y0 + 3 + i * 14, ht * 0.4)], 'fill="' + INK + '"');
    add(lane + 30, rs);
    // flying car: lifted, bigger, with a shadow left on the deck
    const fx = 3792, fy = lane - 13;
    const lift = 46, sc = 1.4;
    const shadow = '<g opacity=".65">' + ell(fx + 24 + 14, fy + 13 + 18, 24, 11, 'fill="#000"') + '</g>';
    add(lane + 5, shadow);
    add(9000, '<g transform="translate(' + f((fx + 24) * (1 - sc)) + ' ' + f((fy + 13) * (1 - sc) - lift) + ') scale(' + sc + ')">' + carD(fx, fy, true, c.car, 1) + '</g>' + '<path d="M' + (fx - 70) + ' ' + (fy + 8) + ' Q' + (fx - 20) + ' ' + (fy - 55) + ' ' + (fx + 130) + ' ' + (fy - 5) + '" fill="none" stroke="#fff2a0" stroke-width="3" stroke-dasharray="6 7" opacity=".9"/>' + [0, 1, 2].map((i) => line(fx - 38 - i * 12, fy - 14 + i * 10, fx - 14 - i * 12, fy - 14 + i * 10, 'stroke="#fff2a0" stroke-width="2.4" opacity=".6"')).join(''));
    // tram on the bridge, a car behind, bridge lamps
    let tr = BX(3880, 2888, 210, 24, 0, 28, { roof: c.tram, wall: c.tram, lc: [3985, 2900], win: { cw: 20, rows: 1, attr: 'fill="' + c.tramGlass + '"' } });
    tr += RR(3880, 2897, 210, 5, 28, [3985, 2900], 'fill="' + c.tramStripe + '"') + BX(3920, 2894, 20, 12, 28, 33, { roof: c.roofItem, lc: [3985, 2900], noShadow: true }) + BX(4000, 2894, 20, 12, 28, 33, { roof: c.roofItem, lc: [3985, 2900], noShadow: true });
    add(2915, tr);
    add(2880, carD(3730, 2845, true, '#3a6a8a', -1));
    add(2990, carD(3560, 2935, true, '#c8a030', 1));
    [[3740, 2820], [3860, 2820], [3740, 2985], [3860, 2985]].forEach((p) => lamp(p[0], p[1]));
    lamp(4040, 3020); lamp(4040, 3200); lamp(3600, 2985);
    // pier and boat on the water
    add(3140, BX(3700, 3110, 14, 90, 0, 3, { roof: '#6a4a30', wall: '#4a3220' }) + BX(3722, 3140, 36, 18, 0, 10, { roof: '#8a8a90', wall: '#6a6a72' }) + BX(3730, 3144, 18, 10, 10, 16, { roof: '#c8c0a0', noShadow: true }));
    // suburb details: street trees, hedges, people, a hydrant, fence
    for (let y = 3050; y < 3050; y += 130) { const p = cam.P(3560, y, 26); add(y, CY(3560, y, 2.4, 0, 24, { roof: c.trunk }) + circ(p[0], p[1], 12, 'fill="#2e6a3a" ' + S.ol)); }
    add(2870, CY(3645, 2870, 5, 0, 11, { roof: c.hydrant }));
    // park: pond, benches, a few trees already placed, walkers
    [[3903, 2690], [3903, 2560], [3903, 3090]].forEach((p) => add(p[1] + 8, BX(p[0], p[1], 9, 30, 0, 7, { roof: c.bench }) + BX(p[0] - 3, p[1], 3, 30, 7, 14, { roof: c.bench })));
    add(2700, ell(3948, 2700, 26, 18, 'fill="#27406a" stroke="' + INK + '" stroke-width="2"'));
    // street furniture next to the centre
    add(3060, BX(4046, 3070, 9, 9, 0, 12, { roof: '#d8472f' }));
    // two hand-placed suburb plots on the shore side of the bridge: lawn, fence, driveway, house, tree, car
    let ground = '';
    [[3336, 2630, 104, 140, 3356, 2668, 64, 52, '#c8a8a0', '#6a3a3a', 1], [3446, 2630, 64, 140, 3454, 2668, 48, 44, '#a8b8c8', '#4a4a64', 0]].forEach((h) => {
      ground += rect(h[0], h[1], h[2], h[3], 'fill="#3e5a44" stroke="#2a3e30" stroke-width="3"') + rect(h[0] + h[2] - 30, h[1] + h[3] - 62, 24, 62, 'fill="#6a6470"') + line(h[0], h[1] + h[3] - 2, h[0] + h[2], h[1] + h[3] - 2, 'stroke="#c8c0a0" stroke-width="3" stroke-dasharray="5 4"');
      const lc = [h[4] + h[6] / 2, h[5] + h[7] / 2], rh = h[6] > h[7];
      add(h[5] + h[7], BX(h[4], h[5], h[6], h[7], 0, 30, { roof: h[9], wall: h[8], lc }) + RR(h[4] + 2, h[5] + 2, h[6] - 4, (h[7] - 4) / 2, 30, lc, 'fill="#fff" opacity=".14"') + RR(h[4] + 2, h[5] + h[7] / 2, h[6] - 4, (h[7] - 4) / 2, 30, lc, 'fill="#000" opacity=".28"') + BX(h[4] + h[6] * 0.7, h[5] + 6, 8, 8, 30, 39, { roof: '#6a4a40', lc, noShadow: true }) + RR(h[4] + h[6] / 2 - 5, h[5] + h[7] - 1, 10, 3, 14, lc, 'fill="#e8c83a"'));
    });
    { const p = cam.P(3350, 2740, 24); add(2745, CY(3350, 2740, 2.2, 0, 22, { roof: c.trunk }) + circ(p[0], p[1], 13, 'fill="#2e6a3a" ' + S.ol) + circ(p[0] - 3, p[1] - 3, 7, 'fill="#4a8a4a"')); }
    add(2760, carD(3396, 2700, false, '#5a8a5a', 1));
    lampPool = lampH;
    return ground;
  }
  let lampPool = null;

  function map(key, opt) {
    const S = C.STY[key], far = opt.zoom > 2.5;
    if (!S._d0) S._d0 = S.defs;
    S.defs = far ? S._d0.replace('stop-opacity="0.7"', 'stop-opacity="0.25"') : S._d0;
    S.gr.tint = far ? ['#3a1050', 0.07] : ['#3a1050', 0.14];
    const out = render(key, opt);
    if (!far && lampPool) S.gr.pool = lampPool.map((p) => [p[0], p[1], 55]); else S.gr.pool = null;
    return out;
  }
  C.map = map; C.world = world;
})();
