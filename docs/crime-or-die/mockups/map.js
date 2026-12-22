// biome-ignore-all format: dense drawing code
// biome-ignore-all lint: mockup drawing code, not game code
/* Crime or Die: a whole-map example drawn from map.md (decisions 44, 86, 91, 111, 134 to 138).
   Three islands: the hub in the middle (loop and spokes, airport, 6.4 km), a west island (twin riverside roads, 4.4 km) and a south-east island
   (coastal trunk with spurs, 4.1 km). Every island has downtown, old waterfront, rich and poor ring, suburbs, park, port and industry, leisure coast.
   Water gaps 1.05 to 1.25 km, two crossings per hub link. Every district has its own street angle or curve, so there is no plain grid.
   World unit: 1 metre. Roads are drawn about 2x too wide so they stay visible: a pixel is 12 m.
   Plain JS, no dependencies. window.MAPGEN.draw(canvas, {labels}) paints the whole map. window.MAPGEN.size gives the pixel size. */
(function () {
  const TAU = Math.PI * 2, DEG = Math.PI / 180;
  const MPP = 12;                                   // metres per pixel on the base canvas
  const FONT = "'Trebuchet MS','DejaVu Sans',Verdana,sans-serif";
  const rng = (seed) => { let s = (seed * 9301 + 49297) % 2147483647 || 1; return () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; }; };
  const hash = (a, b, c) => { let h = (a * 73856093) ^ (b * 19349663) ^ (c * 83492791); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
  const angDiff = (a, b) => { let d = (a - b) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return d; };
  const hex = (h) => [parseInt(h.substr(1, 2), 16), parseInt(h.substr(3, 2), 16), parseInt(h.substr(5, 2), 16)];
  const mixc = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

  /* ---------- islands ---------- */
  // work = direction of the working coast, leis = leisure coast, bay = harbour bay, hill = hilly side (or null)
  const ISL = [
    { id: 'hub', name: 'Hub', sk: 'Loop and spokes', rx: 3250, ry: 2950, rot: 0.1, seed: 5, work: 38 * DEG, leis: 250 * DEG, bay: 62 * DEG, hill: 325 * DEG, dt: [700, 600], park: [-250, -1250, 820, 430], seeds: 1500 },
    { id: 'west', name: 'West island', sk: 'Twin riverside roads', rx: 2200, ry: 1750, rot: -0.3, seed: 17, work: 25 * DEG, leis: 205 * DEG, bay: 62 * DEG, hill: 282 * DEG, dt: [480, 420], park: [-700, 250, 520, 330], seeds: 1250 },
    { id: 'east', name: 'South-east island', sk: 'Coastal trunk with spurs', rx: 2050, ry: 1800, rot: 0.4, seed: 29, work: 218 * DEG, leis: 38 * DEG, bay: 248 * DEG, hill: null, dt: [450, 400], park: [-700, 520, 500, 320], seeds: 1250 },
  ];
  ISL.forEach((o) => {
    const r = rng(o.seed); o.ph = [r() * TAU, r() * TAU, r() * TAU, r() * TAU]; o.amp = [0.06, 0.05, 0.035, 0.025];
    o.R0 = (th) => { const c = Math.cos(th - o.rot), s = Math.sin(th - o.rot), e = (o.rx * o.ry) / Math.hypot(o.ry * c, o.rx * s); let v = 1; for (let k = 0; k < 4; k++) v += o.amp[k] * Math.sin((k + 2) * th + o.ph[k]); return e * v; };
    o.R = (th) => o.R0(th) * (1 - 0.30 * Math.exp(-((angDiff(th, o.bay) / 0.2) ** 2)));
    o.cx = 0; o.cy = 0;
  });
  // place the neighbours so the straits are 1.25 km (west) and 1.05 km (east)
  function place(o, hub, dirDeg, gap) {
    const dir = [Math.cos(dirDeg * DEG), Math.sin(dirDeg * DEG)];
    const hp = [], op = [];
    for (let i = 0; i < 540; i++) { const th = (i / 540) * TAU; hp.push([hub.cx + hub.R(th) * Math.cos(th), hub.cy + hub.R(th) * Math.sin(th)]); op.push([o.R(th) * Math.cos(th), o.R(th) * Math.sin(th)]); }
    const minD = (d) => { let m = 1e9; for (const a of hp) for (const b of op) { const dx = a[0] - (b[0] + hub.cx + dir[0] * d), dy = a[1] - (b[1] + hub.cy + dir[1] * d); const q = dx * dx + dy * dy; if (q < m) m = q; } return Math.sqrt(m); };
    let lo = 2500, hi = 14000; for (let k = 0; k < 28; k++) { const mid = (lo + hi) / 2; if (minD(mid) < gap) lo = mid; else hi = mid; }
    o.cx = hub.cx + dir[0] * hi; o.cy = hub.cy + dir[1] * hi; o.dir = dir;
  }
  place(ISL[1], ISL[0], 205, 1250);
  place(ISL[2], ISL[0], 38, 1050);
  const HUB = ISL[0], WEST = ISL[1], EAST = ISL[2];
  const dirv = (th) => [Math.cos(th), Math.sin(th)];
  const Cp = (o, th, f) => [o.cx + f * o.R0(th) * Math.cos(th), o.cy + f * o.R0(th) * Math.sin(th)];   // polar, ignoring the bay
  const Lp = (o, dx, dy) => [o.cx + dx, o.cy + dy];
  const bayHead = (o) => [o.cx + o.R(o.bay) * Math.cos(o.bay), o.cy + o.R(o.bay) * Math.sin(o.bay)];
  const coastPt = (o, th) => [o.cx + o.R(th) * Math.cos(th), o.cy + o.R(th) * Math.sin(th)];
  // 2 to 4 small islets, each one pocket
  const ISLETS = [[Cp(HUB, 262 * DEG, 1.0), 170], [Cp(WEST, 190 * DEG, 1.0), 150], [Cp(EAST, 12 * DEG, 1.0), 160]].map(([p, r], i) => { const d = dirv([262, 190, 12][i] * DEG); return { x: p[0] + d[0] * (r + 330), y: p[1] + d[1] * (r + 330), r }; });

  /* ---------- bounds and size ---------- */
  let minX = 1e9, minY = 1e9, maxX = -1e9, maxY = -1e9;
  ISL.forEach((o) => { for (let i = 0; i < 360; i++) { const p = coastPt(o, (i / 360) * TAU); minX = Math.min(minX, p[0]); maxX = Math.max(maxX, p[0]); minY = Math.min(minY, p[1]); maxY = Math.max(maxY, p[1]); } });
  minX -= 700; minY -= 700; maxX += 700; maxY += 700;
  const W = Math.ceil((maxX - minX) / MPP), H = Math.ceil((maxY - minY) / MPP);
  const cv = (p) => [(p[0] - minX) / MPP, (p[1] - minY) / MPP];

  /* ---------- zones ---------- */
  const Z = { water: 0, down: 1, old: 2, rich: 3, poor: 4, sub: 5, park: 6, ind: 7, leis: 8, hills: 9, air: 10 };
  // airport: hub only, a flat coastal corner in the south-west
  const AIR = { x: HUB.cx - 1500, y: HUB.cy + 1330, w: 1560, h: 880, a: 0.5 };
  const inRot = (x, y, e) => { const dx = x - e.x, dy = y - e.y, c = Math.cos(-e.a), s = Math.sin(-e.a); const u = dx * c - dy * s, v = dx * s + dy * c; return Math.abs(u) < e.w / 2 && Math.abs(v) < e.h / 2; };
  const hillAmp = (o, x, y) => { if (o.hill === null) return 0; const c = Cp(o, o.hill, 0.68), s = o.rx * 0.26, wx = x + 280 * Math.sin(y / 430 + 1), wy = y + 280 * Math.sin(x / 480); return Math.exp(-(((wx - c[0]) / s) ** 2 + ((wy - c[1]) / (s * 0.8)) ** 2)); };
  const CANAL = (() => { const th = HUB.leis + 0.3, p = [HUB.cx + HUB.R(th) * Math.cos(th), HUB.cy + HUB.R(th) * Math.sin(th)]; return { x: p[0] - Math.cos(th) * 430, y: p[1] - Math.sin(th) * 430 }; })();
  const inCanal = (o, x, y) => o === HUB && ((x - CANAL.x) / 1000) ** 2 + ((y - CANAL.y) / 360) ** 2 < 1;
  function zoneAt(o, x, y, d, th, coastD) {
    if (o === HUB && inRot(x, y, AIR)) return Z.air;
    const dx = x - o.cx, dy = y - o.cy;
    if ((dx / o.dt[0]) ** 2 + (dy / o.dt[1]) ** 2 < 1) return Z.down;
    if (((x - (o.cx + o.park[0])) / o.park[2]) ** 2 + ((y - (o.cy + o.park[1])) / o.park[3]) ** 2 < 1) return Z.park;
    const R0 = o.R0(th), big = o === HUB;
    if (hillAmp(o, x, y) > 0.36 && d > 0.42 * R0) return Z.hills;
    const bh = bayHead(o); if (Math.hypot(x - bh[0], y - bh[1]) < (big ? 1250 : 1000) && d > 0.45 * R0) return Z.old;
    const dw = Math.cos(th - o.work), dl = Math.cos(th - o.leis);
    if (dl > 0.55 && coastD < (big ? 900 : 760)) return Z.leis;
    if (dw > 0.2 && coastD < (big ? 1700 : 1350)) return Z.ind;
    if (d < 0.52 * R0) return dw < 0 ? Z.rich : Z.poor;
    return Z.sub;
  }

  /* ---------- districts: jittered seeds, each cell has its own street angle ---------- */
  ISL.forEach((o) => {
    const r = rng(o.seed + 100), S = o.seeds; o.sd = [];
    for (let gx = -4000; gx <= 4000; gx += S) for (let gy = -3600; gy <= 3600; gy += S) {
      const x = o.cx + gx + (r() - 0.5) * S * 0.75, y = o.cy + gy + (r() - 0.5) * S * 0.75, th = Math.atan2(y - o.cy, x - o.cx);
      if (Math.hypot(x - o.cx, y - o.cy) < 0.96 * o.R(th)) o.sd.push({ x, y, a: r() * Math.PI / 2, k: Math.floor(r() * 1000) });
    }
    // the downtown gets two seeds with one shared slant, so the diagonal boulevards sit on it
    o.sd.push({ x: o.cx - o.dt[0] * 0.3, y: o.cy, a: 0.35, k: 1 }, { x: o.cx + o.dt[0] * 0.3, y: o.cy, a: 0.35, k: 2 });
  });

  /* ---------- colours ---------- */
  const PAL = {
    water: hex('#14204a'), shallow: hex('#1f3566'), sand: hex('#b49c6a'), wet: hex('#8a7650'), ground: hex('#2a2234'),
    ave: hex('#5a4c70'), street: hex('#1c1626'), alley: hex('#70607a'), park: hex('#2f5a3a'), park2: hex('#3e7a4a'), pond: hex('#2f6ac0'),
    hill: hex('#4a5a3a'), hillHi: hex('#7a7a52'), contour: hex('#2e3a28'), air: hex('#2f2f3c'), apron: hex('#4a4a5a'), quay: hex('#8a8090'),
    roofs: {
      down: ['#9a4a64', '#5a4a9a', '#7a6a44', '#3e6a90', '#9a6a4a', '#7a3a80'].map(hex),
      old: ['#8a5a40', '#7a4a3a', '#9a7a4a', '#6a4a50'].map(hex),
      rich: ['#4a7a6a', '#5a8a7a', '#6a7a5a', '#4a6a8a'].map(hex),
      poor: ['#7a4a3a', '#6a4a4a', '#8a5a3a', '#5a4a5a'].map(hex),
      sub: ['#5a6a4a', '#66704f', '#506044', '#6a6a52'].map(hex),
      leis: ['#4a9a9a', '#9a5a8a', '#9a8a4a', '#5a7aa0'].map(hex),
      ind: ['#6a6a78', '#5a5a68', '#74707c', '#625e70'].map(hex),
    },
  };
  const ZKEY = { [Z.down]: 'down', [Z.old]: 'old', [Z.rich]: 'rich', [Z.poor]: 'poor', [Z.sub]: 'sub', [Z.leis]: 'leis', [Z.ind]: 'ind' };
  // building block pattern per zone: big block side, block depth, block length, street width, avenue width (all in metres, streets drawn wide)
  const PAT = {
    down: { Pb: 440, dep: 112, len: 156, st: 18, aw: 30, win: 0.07 }, old: { Pb: 380, dep: 108, len: 132, st: 16, aw: 28, win: 0.04 },
    rich: { Pb: 520, dep: 110, len: 190, st: 16, aw: 30, win: 0.02 }, poor: { Pb: 440, dep: 110, len: 150, st: 16, aw: 28, win: 0.04 },
    leis: { Pb: 480, dep: 110, len: 170, st: 16, aw: 28, win: 0.04 }, ind: { Pb: 700, dep: 240, len: 330, st: 26, aw: 32, win: 0 },
  };

  /* ---------- the pixel pass ---------- */
  function shade(o, x, y, zone, sd, cellKey, coastD, th) {
    if (zone === Z.air) return PAL.air;
    if (zone === Z.park) {
      const e = ((x - (o.cx + o.park[0])) / o.park[2]) ** 2 + ((y - (o.cy + o.park[1])) / o.park[3]) ** 2;
      if (e < 0.05) return PAL.pond;
      const hh = hash(Math.floor(x / 36), Math.floor(y / 36), 5);
      return hh < 0.22 ? PAL.park2 : PAL.park;
    }
    if (zone === Z.hills) {
      const a = hillAmp(o, x, y), band = Math.floor(a * 8), b2 = Math.floor(hillAmp(o, x + MPP, y + MPP) * 8);
      if (band !== b2) return PAL.contour;
      const hh = hash(Math.floor(x / 60), Math.floor(y / 60), 9);
      if (hh < 0.04) return hex('#a07a52');
      return mixc(PAL.hill, PAL.hillHi, Math.min(1, a * 0.9));
    }
    // beach on the leisure coast
    if (zone === Z.leis && coastD < 120) return PAL.sand;
    if (zone === Z.leis && coastD < 170) return PAL.wet;
    if (zone === Z.old && coastD < 90) return PAL.quay;
    const key = ZKEY[zone];
    if (zone === Z.sub) return shadeSuburb(o, x, y, sd, cellKey);
    const P = PAT[key], c = Math.cos(sd.a), s = Math.sin(sd.a), u = (x - sd.x) * c + (y - sd.y) * s, v = -(x - sd.x) * s + (y - sd.y) * c;
    const iu = Math.floor(u / P.Pb), iv = Math.floor(v / P.Pb), fu = u - iu * P.Pb, fv = v - iv * P.Pb;
    if (fu < P.aw || fv < P.aw) return PAL.ave;
    const lu = fu - P.aw, lv = fv - P.aw, pu = P.dep + P.st, pv = P.len + P.st, bu = Math.floor(lu / pu), bv = Math.floor(lv / pv), fbu = lu - bu * pu, fbv = lv - bv * pv;
    if (fbu > P.dep || fbv > P.len) return PAL.street;
    const hh = hash(iu * 31 + bu, iv * 17 + bv, cellKey);
    // diagonal boulevards cut through the downtown
    // a pocket park or court in a few blocks
    if (zone !== Z.down && zone !== Z.ind && hh < 0.06) return hh < 0.03 ? PAL.park : PAL.park2;
    // walking alley through some blocks (drawn wide: it is 3 m in the game)
    if (zone !== Z.ind && hash(iu * 7 + bu, iv * 5 + bv, 3) < 0.45 && Math.abs(fbv - P.len / 2) < 6) return PAL.alley;
    const roofs = PAL.roofs[key]; let col = roofs[Math.floor(hh * 9973) % roofs.length];
    if (zone === Z.ind) { // sheds inside the block, a lane between them
      if (Math.abs(fbu - P.dep / 2) < 6 || Math.abs(fbv - P.len / 2) < 6) return PAL.street;
      col = mixc(col, [255, 255, 255], 0.08 * (Math.floor(hh * 7) % 3));
    }
    // lot lines every ~50 m, a lit edge on the top left and a shadow on the bottom right
    const lotL = 50, lf = fbv % lotL;
    if (lf < 5 || (zone !== Z.ind && Math.abs(fbu - P.dep / 2) < 4)) col = mixc(col, [0, 0, 0], 0.3);
    if (fbu < 8 || fbv < 8) col = mixc(col, [255, 255, 255], 0.14);
    if (fbu > P.dep - 12 || fbv > P.len - 12) col = mixc(col, [0, 0, 0], 0.38);
    if (hash(Math.floor(x / MPP), Math.floor(y / MPP), 77) < P.win) col = hex('#f0b448');
    return col;
  }
  // suburbs: curved streets, rings and radials round the district centre
  function shadeSuburb(o, x, y, sd, cellKey) {
    const ccx = sd.x + Math.cos(sd.a * 4) * 1700, ccy = sd.y + Math.sin(sd.a * 4) * 1700, dx = x - ccx, dy = y - ccy, r = Math.hypot(dx, dy), ph = Math.atan2(dy, dx), dep = 112, st = 16, pr = dep + st, ir = Math.floor(r / pr), fr = r - ir * pr;
    const avenueRing = ir % 5 === 0;
    if (avenueRing && fr < 30) return PAL.ave;
    if (fr > dep) return PAL.street;
    const n = Math.max(7, Math.round((TAU * (ir * pr + 20)) / 175)), sec = ((ph + Math.PI) / TAU) * n, is = Math.floor(sec), fs = (sec - is) * (TAU * (ir * pr) / n);
    if (fs < st && hash(ir, is, cellKey) > 0.18) return PAL.street;
    const hh = hash(ir, is, cellKey + 3);
    if (hh < 0.05) return PAL.park2;
    let col = PAL.roofs.sub[Math.floor(hh * 9973) % 4];
    if (hash(Math.floor(x / MPP), Math.floor(y / MPP), 41) < 0.2) col = hex('#a86a48');   // a house roof in the lawn
    if (fr > dep - 12) col = mixc(col, [0, 0, 0], 0.3);
    return col;
  }

  function paint(ctx) {
    const img = ctx.createImageData(W, H), px = img.data, cell = new Int32Array(W * H).fill(-1), land = new Uint8Array(W * H);
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
      const x = minX + (i + 0.5) * MPP, y = minY + (j + 0.5) * MPP, idx = j * W + i;
      let o = null, th = 0, d = 0, coastD = 1e9, nearest = 1e9;
      for (let k = 0; k < 3; k++) { const q = ISL[k], dx = x - q.cx, dy = y - q.cy; d = Math.hypot(dx, dy); if (d > Math.max(q.rx, q.ry) * 1.4) continue; th = Math.atan2(dy, dx); const R = q.R(th); if (d < R) { o = q; coastD = R - d; break; } nearest = Math.min(nearest, d - R); }
      for (const m of ISLETS) { const dd = Math.hypot(x - m.x, y - m.y); if (dd < m.r) { o = { islet: 1 }; coastD = m.r - dd; } else nearest = Math.min(nearest, dd - m.r); }
      let col;
      if (!o) { const wv = hash(Math.floor(i / 3), Math.floor(j / 2), 1); col = nearest < 180 ? mixc(PAL.shallow, PAL.water, nearest / 180) : PAL.water; if (wv < 0.012) col = mixc(col, [255, 255, 255], 0.1); }
      else if (o.islet) { col = coastD < 40 ? PAL.sand : PAL.park; land[idx] = 1; }
      else {
        land[idx] = 1; th = Math.atan2(y - o.cy, x - o.cx); d = Math.hypot(x - o.cx, y - o.cy);
        if (inCanal(o, x, y) && coastD > 160) { // canal pocket: islets between narrow canals
          const cu = (x - o.cx) / 1, a = ((x * 0.8 + y * 0.6) % 300 + 300) % 300, b = ((-x * 0.6 + y * 0.8) % 300 + 300) % 300;
          if (a < 50 || b < 50) { px[idx * 4] = 31; px[idx * 4 + 1] = 53; px[idx * 4 + 2] = 102; px[idx * 4 + 3] = 255; land[idx] = 0; cell[idx] = -2; continue; }
          col = hash(Math.floor(a / 100), Math.floor(b / 100), Math.floor(x / 300 + y / 300)) < 0.5 ? PAL.roofs.leis[1] : PAL.roofs.leis[3];
          cell[idx] = 9999; px[idx * 4] = col[0]; px[idx * 4 + 1] = col[1]; px[idx * 4 + 2] = col[2]; px[idx * 4 + 3] = 255; continue;
        }
        const zone = zoneAt(o, x, y, d, th, coastD);
        // nearest district seed
        let best = 1e18, sd = null; for (const s of o.sd) { const q = (s.x - x) ** 2 + (s.y - y) ** 2; if (q < best) { best = q; sd = s; } }
        const key = ISL.indexOf(o) * 4000 + o.sd.indexOf(sd) * 16 + zone;
        cell[idx] = (zone === Z.park || zone === Z.hills || zone === Z.air) ? -3 - zone : key;
        col = shade(o, x, y, zone, sd, sd.k + 7, coastD, th);
        if (coastD < 28) col = mixc(col, [20, 14, 28], 0.55);            // coast line
      }
      px[idx * 4] = col[0]; px[idx * 4 + 1] = col[1]; px[idx * 4 + 2] = col[2]; px[idx * 4 + 3] = 255;
    }
    // district borders are avenues
    for (let j = 0; j < H - 1; j++) for (let i = 0; i < W - 1; i++) {
      const idx = j * W + i, a = cell[idx];
      if (a < 0 && a !== -2 && a > -3) continue;
      const r = cell[idx + 1], b = cell[idx + W];
      if ((r !== a && r >= 0 && a >= 0) || (b !== a && b >= 0 && a >= 0)) { px[idx * 4] = PAL.ave[0]; px[idx * 4 + 1] = PAL.ave[1]; px[idx * 4 + 2] = PAL.ave[2]; }
    }
    ctx.putImageData(img, 0, 0);
  }

  /* ---------- vectors: roads, water, bridges, port, airport ---------- */
  const smooth = (pts, n) => { const out = [], P = (i) => pts[Math.max(0, Math.min(pts.length - 1, i))]; for (let i = 0; i < pts.length - 1; i++) { const p0 = P(i - 1), p1 = P(i), p2 = P(i + 1), p3 = P(i + 2); for (let s = 0; s < (n || 10); s++) { const t = s / (n || 10), t2 = t * t, t3 = t2 * t; out.push([0, 1].map((k) => 0.5 * (2 * p1[k] + (-p0[k] + p2[k]) * t + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * t2 + (-p0[k] + 3 * p1[k] - 3 * p2[k] + p3[k]) * t3))); } } out.push(pts[pts.length - 1]); return out; };
  const offset = (pts, dist) => pts.map((p, i) => { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy) || 1; return [p[0] - (dy / L) * dist, p[1] + (dx / L) * dist]; });
  const path = (ctx, pts, closed) => { ctx.beginPath(); pts.forEach((p, i) => { const c = cv(p); i ? ctx.lineTo(c[0], c[1]) : ctx.moveTo(c[0], c[1]); }); if (closed) ctx.closePath(); };
  const stroke = (ctx, pts, w, col, closed, dash) => { path(ctx, pts, closed); ctx.lineWidth = w; ctx.strokeStyle = col; ctx.lineJoin = 'round'; ctx.lineCap = 'round'; ctx.setLineDash(dash || []); ctx.stroke(); ctx.setLineDash([]); };
  const road = (ctx, pts, kind, closed) => { const K = { hw: [5.4, 3.3, '#f0b848'], bl: [4.2, 2.3, '#f2e2b0'], link: [4.4, 2.6, '#e0a040'] }[kind]; stroke(ctx, pts, K[0], '#120c1a', closed); stroke(ctx, pts, K[1], K[2], closed); };
  const ellipse = (cx, cy, rx, ry, n) => { const o = []; for (let i = 0; i < (n || 72); i++) { const t = (i / (n || 72)) * TAU; o.push([cx + rx * Math.cos(t), cy + ry * Math.sin(t)]); } return o; };

  function vectors(ctx) {
    // rivers and storm channels first (roads cross them)
    const water = (pts, w, col) => { const s = smooth(pts, 10); stroke(ctx, s, w + 1.6, '#0c1430'); stroke(ctx, s, w, col); return s; };
    const RIVER = '#2f7ae0', CHAN = '#6a86a8';
    // hub: river from the hills past the east side of downtown to the bay head, channel from the west suburbs out at the port run
    const hubBay = bayHead(HUB);
    const riverHub = water([Cp(HUB, 325 * DEG, 0.78), Lp(HUB, 1500, -1350), Lp(HUB, 1150, -450), Lp(HUB, 1080, 350), Lp(HUB, 960, 1150), hubBay], 2.6, RIVER);
    water([Lp(HUB, -2300, 250), Lp(HUB, -1500, 850), Lp(HUB, -800, 1500), Lp(HUB, -450, 2350), coastPt(HUB, 96 * DEG)], 2.2, CHAN);
    // west island: river across the middle, twin roads on both banks
    const westBay = bayHead(WEST);
    const riverW = smooth([Cp(WEST, 282 * DEG, 0.78), Lp(WEST, 420, -1000), Lp(WEST, 800, -380), Lp(WEST, 850, 250), Lp(WEST, 1000, 800), westBay], 10);
    stroke(ctx, riverW, 4.4, '#0c1430'); stroke(ctx, riverW, 2.8, RIVER);
    water([Lp(WEST, -1500, 250), Lp(WEST, -800, 650), Lp(WEST, -300, 1050), coastPt(WEST, 100 * DEG)], 2.2, CHAN);
    // south-east island: river from the inland to the bay in the north, channel as a side run
    const eastBay = bayHead(EAST);
    water([Lp(EAST, -1300, 950), Lp(EAST, -900, 350), Lp(EAST, -500, -300), Lp(EAST, -330, -900), eastBay], 2.6, RIVER);
    water([Lp(EAST, 1500, -450), Lp(EAST, 900, 100), Lp(EAST, 450, 650), Lp(EAST, 100, 1300), coastPt(EAST, 98 * DEG)], 2.2, CHAN);

    // ---- hub: loop and spokes
    const loop = ellipse(HUB.cx, HUB.cy, 1100, 980, 72); road(ctx, loop, 'hw', true);
    [[205, 0.0], [250, 0.0], [325, 0.0], [38, 0.0], [135, 0.0]].forEach(([a, _], i) => {
      const th = a * DEG, tip = a === 135 ? [AIR.x, AIR.y] : coastPt(HUB, th), start = [HUB.cx + 1100 * Math.cos(th), HUB.cy + 980 * Math.sin(th)];
      const mid = [(start[0] + tip[0]) / 2 + Math.sin(th) * 160 * (i % 2 ? 1 : -1), (start[1] + tip[1]) / 2 - Math.cos(th) * 160 * (i % 2 ? 1 : -1)];
      road(ctx, smooth([start, mid, tip], 12), 'hw');
    });
    // two boulevards through downtown
    road(ctx, [Lp(HUB, -1500, -1100), Lp(HUB, 1500, 1100)], 'bl'); road(ctx, [Lp(HUB, -900, 1500), Lp(HUB, 1100, -1300)], 'bl');
    // ---- west island: twin riverside roads, 4 joining bridges, one link to the bridgehead
    const tw1 = offset(riverW, 150), tw2 = offset(riverW, -150);
    road(ctx, tw1, 'hw'); road(ctx, tw2, 'hw');
    [0.28, 0.46, 0.64, 0.82].forEach((t) => { const k = Math.floor(t * (riverW.length - 1)); road(ctx, [tw1[k], tw2[k]], 'link'); });
    road(ctx, smooth([tw2[Math.floor(riverW.length * 0.64)], Lp(WEST, 1300, 80), coastPt(WEST, 25 * DEG)], 10), 'link');
    road(ctx, [Lp(WEST, -1700, -500), Lp(WEST, 1500, 600)], 'bl');
    // ---- south-east island: coastal trunk with spurs
    const trunk = []; for (let a = -35; a <= 110; a += 7) trunk.push(Cp(EAST, (a) * DEG, 0.86)); road(ctx, smooth(trunk, 6), 'hw');
    [[-10, 0.0, [-300, -200]], [26, 0.0, [350, 150]], [64, 0.0, [0, 450]], [100, 0.0, [-500, 650]]].forEach(([a, _, tgt]) => { const s = Cp(EAST, a * DEG, 0.86); road(ctx, smooth([s, [(s[0] + EAST.cx + tgt[0]) / 2, (s[1] + EAST.cy + tgt[1]) / 2 + 80], Lp(EAST, tgt[0], tgt[1])], 8), 'hw'); });
    road(ctx, smooth([Lp(EAST, -300, -200), Lp(EAST, -900, -900), coastPt(EAST, 218 * DEG)], 10), 'link');
    road(ctx, [Lp(EAST, -1500, 700), Lp(EAST, 1400, -600)], 'bl');

    // ---- bridges: two per hub link, the first on the downtown axis
    const bridge = (A, B, off, kind) => {
      const dir = A === HUB ? B.dir : [-B.dir[0], -B.dir[1]], nrm = [-dir[1], dir[0]];
      const base = [HUB.cx + nrm[0] * off, HUB.cy + nrm[1] * off];
      // find where the line leaves the hub coast and meets the other coast
      let p0 = null, p1 = null;
      for (let t = 0; t < 14000; t += 15) { const x = base[0] + B.dir[0] * t, y = base[1] + B.dir[1] * t; const ina = Math.hypot(x - HUB.cx, y - HUB.cy) < HUB.R(Math.atan2(y - HUB.cy, x - HUB.cx)); const inb = Math.hypot(x - B.cx, y - B.cy) < B.R(Math.atan2(y - B.cy, x - B.cx)); if (ina) p0 = [x, y]; if (inb && !p1) p1 = [x, y]; }
      if (!p0 || !p1) return;
      const mid = [(p0[0] + p1[0]) / 2, (p0[1] + p1[1]) / 2];
      if (kind === 'tunnel') { stroke(ctx, [p0, p1], 3.4, '#0c1430'); stroke(ctx, [p0, p1], 1.6, '#c8d0e0', false, [3, 3]); return; }
      road(ctx, [p0, p1], kind === 'susp' ? 'hw' : 'link');
      const c0 = cv(p0), c1 = cv(p1);
      ctx.fillStyle = '#fff2a0'; for (let q = 0.18; q < 0.9; q += 0.32) { ctx.fillRect(c0[0] + (c1[0] - c0[0]) * q - 1, c0[1] + (c1[1] - c0[1]) * q - 1, 2, 2); }
    };
    bridge(HUB, WEST, 0, 'susp'); bridge(HUB, WEST, 520, 'lift');
    bridge(HUB, EAST, 0, 'susp'); bridge(HUB, EAST, -560, 'tunnel');

    // ---- ports: comb piers on each bay, containers beside them
    [HUB, WEST, EAST].forEach((o) => {
      const big = o === HUB, bl = bayHead(o);
      for (let k = -2; k <= 2; k++) {
        const th = o.bay + k * (big ? 0.075 : 0.095), c = coastPt(o, th), d = dirv(th), L = big ? 330 : 250;
        stroke(ctx, [[c[0] + d[0] * 40, c[1] + d[1] * 40], [c[0] + d[0] * (40 + L), c[1] + d[1] * (40 + L)]], 3.4, '#120c1a'); stroke(ctx, [[c[0] + d[0] * 40, c[1] + d[1] * 40], [c[0] + d[0] * (40 + L), c[1] + d[1] * (40 + L)]], 2, '#a07a52');
        const nx = -d[1], ny = d[0];
        for (let q = 0; q < 3; q++) { const cc = cv([c[0] - d[0] * (90 + q * 80) + nx * 70, c[1] - d[1] * (90 + q * 80) + ny * 70]); ctx.fillStyle = ['#d8472f', '#3e8ed0', '#e8c83a', '#6ab04a'][(k + q + 8) % 4]; ctx.fillRect(cc[0] - 1.5, cc[1] - 1, 3, 2); }
      }
    });

    // ---- airport (hub only): two runways in an L, terminal, fence
    const ac = cv([AIR.x, AIR.y]); ctx.save(); ctx.translate(ac[0], ac[1]); ctx.rotate(AIR.a);
    ctx.fillStyle = '#4a4a5a'; ctx.fillRect(-AIR.w / 2 / MPP + 6, -AIR.h / 2 / MPP + 6, AIR.w / MPP - 12, 16);
    ctx.fillStyle = '#15121c'; ctx.fillRect(-AIR.w / 2 / MPP + 8, -AIR.h / 2 / MPP + 12, AIR.w / MPP - 16, 6);   // runway 1
    ctx.fillRect(AIR.w / 2 / MPP - 22, -AIR.h / 2 / MPP + 12, 6, AIR.h / MPP - 24);                                 // runway 2 (the L)
    ctx.fillStyle = '#e8e0c8'; for (let q = -AIR.w / 2 / MPP + 12; q < AIR.w / 2 / MPP - 14; q += 6) ctx.fillRect(q, -AIR.h / 2 / MPP + 14.5, 3, 1);
    ctx.fillStyle = '#8a7aa0'; ctx.fillRect(-18, 2, 36, 7); ctx.fillStyle = '#c8b8e0'; ctx.fillRect(-16, 3, 32, 2);
    ctx.fillStyle = '#6a5a80'; for (let q = -14; q < 16; q += 9) ctx.fillRect(q, 11, 6, 3);
    ctx.setLineDash([2, 2]); ctx.strokeStyle = '#e8e0c8'; ctx.lineWidth = 1; ctx.strokeRect(-AIR.w / 2 / MPP, -AIR.h / 2 / MPP, AIR.w / MPP, AIR.h / MPP); ctx.setLineDash([]); ctx.restore();

    // ---- jumps and bridge heads: orange rings
    ctx.strokeStyle = '#ff9a30'; ctx.lineWidth = 1;
    [coastPt(HUB, 205 * DEG), coastPt(HUB, 38 * DEG), coastPt(WEST, 25 * DEG), coastPt(EAST, 218 * DEG)].forEach((p) => { const c = cv(p); ctx.beginPath(); ctx.arc(c[0], c[1], 5, 0, TAU); ctx.stroke(); });
    // islet pockets: a mansion, a lighthouse, a fort
    ISLETS.forEach((m, i) => { const c = cv([m.x, m.y]); ctx.fillStyle = ['#d8472f', '#f0e8c0', '#8a8a98'][i]; ctx.fillRect(c[0] - 1.5, c[1] - 1.5, 3, 3); });
  }

  /* ---------- labels, at the final size ---------- */
  function labels(ctx, k) {
    const T = (s, p, size, fill, rot) => { const c = cv(p); ctx.save(); ctx.translate(c[0] * k, c[1] * k); if (rot) ctx.rotate(rot); ctx.font = '800 ' + size + 'px ' + FONT; ctx.textAlign = 'center'; ctx.lineJoin = 'round'; ctx.lineWidth = size * 0.26; ctx.strokeStyle = '#07050a'; ctx.strokeText(s, 0, 0); ctx.fillStyle = fill || '#fff2a0'; ctx.fillText(s, 0, 0); ctx.restore(); };
    T('DOWNTOWN', [HUB.cx, HUB.cy], 36, '#fff2a0'); T('DOWNTOWN', [WEST.cx, WEST.cy + 40], 26); T('DOWNTOWN', [EAST.cx, EAST.cy + 40], 26);
    T('AIRPORT', [AIR.x - 150, AIR.y + 700], 28, '#d8d0f0');
    [[HUB, 30, 760], [WEST, 24, 640], [EAST, 24, 640]].forEach(([o, sz, dd]) => { const c = coastPt(o, o.bay), d = dirv(o.bay); T('PORT', [c[0] + d[0] * dd, c[1] + d[1] * dd + 90], sz, '#ffd070'); });
    T('PARK', [HUB.cx + HUB.park[0], HUB.cy + HUB.park[1] - 500], 26, '#8fe0a0'); T('HILLS', Cp(HUB, 325 * DEG, 0.74), 28, '#d8d0a0'); T('HILLS', Cp(WEST, 282 * DEG, 0.74), 24, '#d8d0a0');
    T('BEACH', coastPt(HUB, 250 * DEG).map((v, i) => v + (i ? 420 : 0)), 26, '#f0e0a0'); T('BEACH', coastPt(WEST, 205 * DEG).map((v, i) => v + (i ? 0 : 450)), 22, '#f0e0a0'); T('BEACH', coastPt(EAST, 38 * DEG).map((v, i) => v - (i ? 450 : 450)), 22, '#f0e0a0');
    T('CANAL POCKET', [CANAL.x, CANAL.y + 40], 18, '#b8d8ff'); T('SUBURBS', Cp(HUB, 175 * DEG, 0.78), 26, '#c8e0a8'); T('SUBURBS', Cp(WEST, 120 * DEG, 0.7), 22, '#c8e0a8'); T('SUBURBS', Cp(EAST, 350 * DEG, 0.72), 22, '#c8e0a8');
    T('INDUSTRY', Cp(HUB, 20 * DEG, 0.86), 24, '#c8c8d8'); T('INDUSTRY', Cp(WEST, 20 * DEG, 0.8), 20, '#c8c8d8'); T('INDUSTRY', Cp(EAST, 232 * DEG, 0.8), 20, '#c8c8d8');
    T('RIVER', Lp(HUB, 1480, -470), 20, '#9ac8ff', 1.2); T('STORM CHANNEL', Lp(HUB, -640, 1980), 17, '#b8c8dc', 1.25); { const bh = bayHead(HUB); T('OLD WATERFRONT', [bh[0] - 150, bh[1] - 950], 20, '#f0d0a0'); }
    // island names with their road skeleton
    ISL.forEach((o) => { const p = o.id === 'hub' ? [o.cx, o.cy - 3550] : o.id === 'west' ? [o.cx - 200, o.cy - 2240] : [o.cx + 520, o.cy - 2420]; T(o.name.toUpperCase(), p, 34, '#ffffff'); T('Road skeleton: ' + o.sk, [p[0], p[1] + 330], 24, '#ffd070'); });
    // scale bar, 1 km
    const sx = minX + 600, sy = maxY - 450, a = cv([sx, sy]), b = cv([sx + 1000, sy]); ctx.fillStyle = '#fff'; ctx.fillRect(a[0] * k, a[1] * k, (b[0] - a[0]) * k, 6); T('1 km', [sx + 500, sy - 140], 26, '#ffffff');
  }

  const base = document.createElement('canvas'); base.width = W; base.height = H;
  let built = false;
  function draw(target, opts) {
    opts = opts || {}; const k = opts.scale || 2;
    if (!built) { const bctx = base.getContext('2d'); paint(bctx); vectors(bctx); built = true; }
    target.width = W * k; target.height = H * k;
    const t = target.getContext('2d'); t.imageSmoothingEnabled = false; t.drawImage(base, 0, 0, W * k, H * k);
    if (opts.labels !== false) labels(t, k);
    return target;
  }
  window.MAPGEN = { draw, W, H, MPP, ISL, PAL, bounds: [minX, minY, maxX, maxY] };
})();
