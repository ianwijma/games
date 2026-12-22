// biome-ignore-all format: dense drawing code
// biome-ignore-all lint: mockup drawing code, not game code
/* Crime or Die, round 3: a town of big city blocks. Needs co.js. Styles r1, r2, r3 (grittier pixel, built on c1, c2, c3).
   World units: a car is 26 x 48. Main street runs east-west through y = 0, cross streets every 620 units. */
(function () {
  const C = window.CO, { rect, circ, ell, line, poly, mix, BX, CY, RR, person, pixText, CAMS } = C;
  const f = (n) => Math.round(n * 100) / 100;
  const PT = (a) => a.map((p) => f(p[0]) + ',' + f(p[1])).join(' ');
  const PER = 620, HF = 96, CRX = 52, PAV = 28;
  const INK = '#07050a';
  let sd = 5;
  const rn = () => { sd = (sd * 16807) % 2147483647; return (sd - 1) / 2147483646; };
  const R = (a, b) => a + rn() * (b - a), pick = (a) => a[Math.floor(rn() * a.length)];

  function reg(key, name, from, tw) {
    const b = C.STY[from], s = Object.assign({}, b, { key, name });
    s.tw = tw; s.gr = Object.assign({}, b.gr); s.grit = s.gr; C.STY[key] = s;
  }
  reg('r1', 'Brick and soot', 'c1', { bld: ['#7a3a2a', '#5e2e28', '#6e4a30', '#4a5240', '#6a3a40', '#76502c'], door: '#d8a028', awn: ['#a83322', '#d0c8a8'], fascia: '#17141a', fasciaTx: '#e8dca0', glass: '#26323e', zr: [58, 92], roofSign: false, lit: 0.12 });
  reg('r2', 'Dusk shopfronts', 'c2', { bld: ['#6a3040', '#40305a', '#5a4630', '#2e4258', '#6a4a38', '#4a2c50'], door: '#40e0ff', awn: ['#ff4aa0', '#2a1838'], fascia: '#1a0c24', fasciaTx: '#ffd060', glass: '#f0b448', zr: [62, 104], roofSign: false, lit: 0.45, neon: ['#ff4aa0', '#40e0ff', '#ffd060'] });
  reg('r3', 'Concrete slabs', 'c3', { bld: ['#9a948a', '#8a8e86', '#7a8088', '#a0988a', '#888078', '#8e8c80'], door: '#3a5a8a', awn: ['#5a5c62', '#8a8c92'], fascia: '#3a3c42', fasciaTx: '#f0e8c0', glass: '#26303e', zr: [74, 116], roofSign: true, lit: 0.1 });

  const NAMES = ['BANK', 'DINER', 'PAWN', 'BAR', 'HOTEL', 'GARAGE', 'MARKET', 'CLUB', 'LAUNDRY', 'CAFE', 'STORE', 'CINEMA', 'BUTCHER', 'PHARMACY'];
  const FIXED = { '0,0': [[170, 'BANK', 104], [150, 'DINER', 62], [140, 'MARKET', 84]], '-1,0': [[200, 'HOTEL', 112], [260, 'PAWN', 70]], '0,2': [[200, 'GARAGE', 66], [260, 'BAR', 88]], '-1,2': [[150, 'LAUNDRY', 74], [170, 'CAFE', 58], [140, 'CLUB', 96]] };
  const PATS = [[200, 260], [150, 170, 140], [300, 160], [250, 210], [120, 180, 160], [230, 230], [160, 140, 160]];

  function town(key, opt) {
    const S = C.STY[key], T = S.tw, zoom = opt.zoom || 1, vb = opt.vb;
    sd = opt.seed || 5;
    const BS = opt.bs || 1, D1 = Math.round(178 * BS), PER = Math.round(460 * BS) + 160, SEC = 204 + 2 * D1;
    C.setStyle(key);
    const cx = vb[0] + vb[2] / 2, cy = vb[1] + vb[3] / 2;
    const near = zoom === 1;
    const Ky = (near ? 0.0028 : 0.0022) / zoom;
    const cam = CAMS.top({ OX: near ? 172 : cx, OY: near ? 20 : cy, K: Ky / 2.1, Ky, zs: 0 });
    C.setCam(cam);
    const oldOl = S.ol; S.ol = 'stroke="' + INK + '" stroke-width="' + 2 * zoom + '" stroke-linejoin="round"';
    S.nz = 2 * zoom;
    const A = vb[0] - 80, B = vb[0] + vb[2] + 80, Cc = vb[1] - 80, D = vb[1] + vb[3] + 80, n = 2 * zoom;
    const ks = []; for (let k = Math.floor(A / PER) - 1; k <= Math.ceil(B / PER) + 1; k++) ks.push(k);
    const EW = [-2, -1, 0, 1, 2].map((m) => ({ y: m * SEC, hf: m === 0 ? HF : CRX }));
    const P = S.p, G = S.gr, inEW = (y) => EW.some((s) => Math.abs(y - s.y) < s.hf + 1);

    /* ---------- ground ---------- */
    let g = rect(A, Cc, B - A, D - Cc, 'fill="' + P.ground + '"');
    EW.forEach((s) => { g += rect(A, s.y - s.hf - PAV, B - A, 2 * (s.hf + PAV), 'fill="' + P.walk + '"'); });
    ks.forEach((k) => { g += rect(k * PER - CRX - PAV, Cc, 2 * (CRX + PAV), D - Cc, 'fill="' + P.walk + '"'); });
    EW.forEach((s) => { g += rect(A, s.y - s.hf, B - A, 2 * s.hf, 'fill="' + P.road + '"'); });
    ks.forEach((k) => { g += rect(k * PER - CRX, Cc, 2 * CRX, D - Cc, 'fill="' + P.road + '"'); });
    // pavement seams
    const seam = 'fill="' + INK + '" opacity=".28"';
    EW.forEach((s) => { for (let x = Math.floor(A / 28) * 28; x < B; x += 28) { g += rect(x, s.y - s.hf - PAV, n, PAV, seam) + rect(x + 14, s.y + s.hf, n, PAV, seam); } });
    // curbs, broken at the cross streets
    const curb = 'fill="' + P.curb + '"';
    EW.forEach((s) => { ks.forEach((k) => { const x0 = k * PER + CRX, x1 = (k + 1) * PER - CRX; [s.y - s.hf, s.y + s.hf - n].forEach((yy) => { g += rect(x0, yy, x1 - x0, n, curb); }); }); });
    ks.forEach((k) => { for (let i = 0; i < EW.length - 1; i++) { const y0 = EW[i].y + EW[i].hf, y1 = EW[i + 1].y - EW[i + 1].hf; [k * PER - CRX, k * PER + CRX - n].forEach((xx) => { g += rect(xx, y0, n, y1 - y0, curb); }); } });
    // markings
    ks.forEach((k) => { for (let y = Math.floor(Cc / 32) * 32; y < D; y += 32) if (!inEW(y) && !inEW(y + 18)) g += line(k * PER, y, k * PER, y + 18, 'stroke="' + P.line + '" stroke-width="' + 2 * zoom + '"'); });
    for (let x = Math.floor(A / 32) * 32; x < B; x += 32) { const xk = ((x % PER) + PER) % PER; if (xk > 60 && xk < PER - 60) g += line(x, -90, x + 16, -90, 'stroke="' + P.line + '" stroke-width="' + 2 * zoom + '" opacity=".7"') + line(x, 90, x + 16, 90, 'stroke="' + P.line + '" stroke-width="' + 2 * zoom + '" opacity=".7"'); }
    // tram tracks and sleepers
    if (!opt.notram) {
      for (let x = Math.floor(A / 14) * 14; x < B; x += 14) g += rect(x, -27, 4, 18, 'fill="' + P.sleeper + '"') + rect(x, 9, 4, 18, 'fill="' + P.sleeper + '"');
      [-24, -12, 12, 24].forEach((y) => { g += line(A, y, B, y, 'stroke="' + P.rail + '" stroke-width="' + 2 * zoom + '"'); });
      g += rect(A, -36, B - A, n, 'fill="' + P.line + '" opacity=".55"') + rect(A, 34, B - A, n, 'fill="' + P.line + '" opacity=".55"');
    }
    // crosswalks
    const zb = 'fill="' + P.cross + '" opacity=".92"';
    ks.forEach((k) => {
      for (let y = -90; y < 90; y += 12) g += rect(k * PER - 78, y, 20, 6, zb) + rect(k * PER + 58, y, 20, 6, zb);
      for (let x = -48; x < 48; x += 12) g += rect(k * PER + x, -120, 6, 20, zb) + rect(k * PER + x, 100, 6, 20, zb);
    });
    // grime
    const area = (B - A) * (D - Cc);
    const roadPt = () => { const r = rn(); if (r < 0.55) return [R(A, B), R(-HF, HF)]; if (r < 0.9) return [pick(ks) * PER + R(-CRX, CRX), R(Cc, D)]; return [R(A, B), pick([-SEC, SEC]) + R(-CRX, CRX)]; };
    const walkPt = () => { if (rn() < 0.6) return [R(A, B), (rn() < 0.5 ? -1 : 1) * R(HF, HF + PAV)]; const k = pick(ks); return [k * PER + (rn() < 0.5 ? -1 : 1) * R(CRX, CRX + PAV), R(Cc, D)]; };
    const nS = Math.min(1600, Math.round(area / (n * n) * 0.012));
    for (let i = 0; i < nS; i++) { const x = Math.floor(R(A, B) / n) * n, y = Math.floor(R(Cc, D) / n) * n, k = rn(); g += rect(x, y, n, n, 'fill="' + (k < 0.5 ? G.sp[0] : k < 0.85 ? G.sp[1] : G.sp[2]) + '" opacity=".6"'); }
    const nSt = Math.min(160, Math.round(area / 16000));
    for (let i = 0; i < nSt; i++) { const q = rn() < 0.7 ? roadPt() : walkPt(); g += ell(q[0], q[1], R(7, 26), R(4, 11), 'fill="' + (rn() < 0.7 ? '#050408' : G.stain) + '" opacity="' + R(0.28, 0.5).toFixed(2) + '"'); }
    for (let i = 0; i < Math.min(120, Math.round(area / 20000)); i++) {
      let q = roadPt(), pts = [q.slice()]; for (let k = 0; k < 6; k++) { q = [q[0] + R(-10, 10), q[1] + R(-5, 12) * (rn() < 0.5 ? 1 : -1)]; pts.push(q.slice()); }
      g += '<polyline points="' + PT(pts) + '" fill="none" stroke="#050408" stroke-width="' + 2 * zoom + '" opacity=".85"/>';
      const m = pts[3]; g += '<polyline points="' + PT([m, [m[0] + R(-10, 10), m[1] + R(6, 12)], [m[0] + R(-14, 14), m[1] + R(12, 22)]]) + '" fill="none" stroke="#050408" stroke-width="' + 2 * zoom + '" opacity=".7"/>';
    }
    for (let i = 0; i < Math.min(14, Math.round(area / 60000)); i++) { const q = roadPt(), w = 2 * Math.round(R(7, 14)), h2 = 2 * Math.round(R(4, 9)); g += rect(Math.round(q[0] / 2) * 2, Math.round(q[1] / 2) * 2, w, h2, 'fill="' + G.patch + '" stroke="' + INK + '" stroke-width="' + 2 * zoom + '" opacity=".9"'); }
    if (near) for (let i = 0; i < 110; i++) {
      const q = walkPt(), k = rn(), x = Math.round(q[0] / 2) * 2, y = Math.round(q[1] / 2) * 2;
      if (k < 0.3) g += rect(x, y, 6, 4, 'fill="#d8d0b0" stroke="' + INK + '" stroke-width="1"') + rect(x + 1, y + 1, 4, 1, 'fill="#5a5a60"');
      else if (k < 0.55) g += rect(x, y, 2, 4, 'fill="' + (rn() < 0.5 ? '#d8472f' : '#3e8ed0') + '"');
      else if (k < 0.8) g += rect(x, y, 4, 2, 'fill="' + pick(G.lit) + '"');
      else g += rect(x, y, 4, 4, 'fill="#7a5a30" stroke="' + INK + '" stroke-width="1"');
    }
    if (near) [[-30, 70], [210, -66], [330, 84], [90, -80], [440, -70]].forEach((q) => { g += rect(q[0], q[1], 8, 12, 'fill="' + INK + '" opacity=".9"') + [0, 3, 6].map((d) => rect(q[0] + 1 + d, q[1] + 1, 1, 10, 'fill="' + P.road + '"')).join(''); });
    if (near) [[60, -10], [380, 4], [150, 60]].forEach((q) => { g += circ(q[0], q[1], 8, 'fill="#14101a" stroke="' + INK + '" stroke-width="2"') + line(q[0] - 7, q[1], q[0] + 7, q[1], 'stroke="' + INK + '" stroke-width="2"'); });

    /* ---------- buildings ---------- */
    const bl = [];
    const bands = [[-(124 + D1), D1, 'S'], [-(124 + 2 * D1), D1, 'N'], [124, D1, 'N'], [124 + D1, D1, 'S']];
    const RK = ['plain', 'saw', 'gable', 'park', 'lot', 'heli', 'tanks', 'solar', 'saw', 'gable', 'lot'];
    const zs = (z) => Math.round(z * Math.pow(BS, 0.6));
    for (let i = Math.floor(A / PER) - 1; i <= Math.ceil(B / PER); i++) {
      bands.forEach((bd, bi) => {
        const key2 = i + ',' + bi; let lots = FIXED[key2];
        if (lots) lots = lots.map((l) => [Math.round(l[0] * BS), l[1], zs(l[2])]);
        else { const pat = PATS[Math.floor(rn() * PATS.length)]; lots = pat.map((w) => [Math.round(w * BS), pick(NAMES), zs(Math.round(R(T.zr[0], T.zr[1])))]); }
        let x = i * PER + 80;
        lots.forEach((l) => {
          const b = { x, y: bd[0], w: l[0], h: bd[1], z: l[2], name: l[1], face: bd[2], band: bi, ci: Math.floor(rn() * T.bld.length), rk: pick(RK), first: i === 0 && bi === 0 && x === 80 };
          b.lc = [b.x + b.w / 2, b.y + b.h / 2];
          if (b.x + b.w > A - 60 && b.x < B + 60 && b.y + b.h > Cc - 60 && b.y < D + 60) bl.push(b);
          x += l[0];
        });
      });
    }
    // shadows on the ground first, so they never lie on a neighbour
    let sh = '';
    bl.forEach((b) => { sh += C.shPoly(b.x, b.y, b.w, b.h, b.z); });
    // far buildings first
    bl.sort((a, b2) => Math.hypot(b2.lc[0] - cam.OX, b2.lc[1] - cam.OY) - Math.hypot(a.lc[0] - cam.OX, a.lc[1] - cam.OY));
    const lights = [];

    function entrance(b, side, t0, wd, ds) {
      const x = b.x, y = b.y, w = b.w, h = b.h, lc = b.lc;
      let a, e, nr, tg;
      if (side === 'S') { a = [x + t0, y + h]; nr = [0, 1]; tg = [1, 0]; } else if (side === 'N') { a = [x + t0, y]; nr = [0, -1]; tg = [1, 0]; } else if (side === 'E') { a = [x + w, y + t0]; nr = [1, 0]; tg = [0, 1]; } else { a = [x, y + t0]; nr = [-1, 0]; tg = [0, 1]; }
      const at = (t, o) => [a[0] + tg[0] * t + nr[0] * o, a[1] + tg[1] * t + nr[1] * o];
      const Pz = (p, z) => cam.P(p[0], p[1], z, lc);
      const Q = (t0_, t1_, o0, o1, z0, z1) => [Pz(at(t0_, o0), z0), Pz(at(t1_, o0), z0), Pz(at(t1_, o1), z1), Pz(at(t0_, o1), z1)];
      let s = '';
      const wallBase = S.col(T.bld[b.ci], tg[0] ? [0, 1] : [1, 0], 'wall');
      const len = side === 'S' || side === 'N' ? w : h;
      // plinth and shop windows
      s += poly(Q(0, len, 0, 0, 0, 30), 'fill="' + mix(wallBase, '#000000', 0.3) + '"');
      const gl = 'fill="' + T.glass + '"' + (T.lit > 0.3 ? '' : '');
      s += poly(Q(8, t0 - 6, 0, 0, 3, 24), gl + ' ' + S.ol) + poly(Q(t0 + wd + 6, len - 8, 0, 0, 3, 24), gl + ' ' + S.ol);
      if (T.lit > 0.3) { s += poly(Q(8, t0 - 6, 0, 0, 14, 24), 'fill="#ffe8a0" opacity=".55"') + poly(Q(t0 + wd + 6, len - 8, 0, 0, 14, 24), 'fill="#ffe8a0" opacity=".55"'); }
      // door, with glass and handle
      s += poly(Q(t0, t0 + wd, 0, 0, 0, 28), 'fill="' + T.door + '" ' + S.ol) + poly(Q(t0 + 3, t0 + wd - 3, 0, 0, 8, 25), 'fill="' + (T.lit > 0.3 ? '#fff2b0' : '#17202e') + '"') + poly(Q(t0 + wd - 4, t0 + wd - 2.5, 0, 0, 10, 14), 'fill="#fff2a0"');
      // fascia with the name
      const nm = b.name, px = 2, tw2 = nm.length * 4 * px;
      s += poly(Q(t0 + wd / 2 - tw2 / 2 - 6, t0 + wd / 2 + tw2 / 2 + 6, 0, 0, 40, 54), 'fill="' + T.fascia + '" ' + S.ol);
      const pc = Pz(at(t0 + wd / 2, 0), 47);
      if (side === 'S' || side === 'N') s += pixText(nm, pc[0], pc[1] + 5, 10, T.fasciaTx, { anchor: 'middle' });
      // awning from above, striped
      const t1 = t0 - 14, t2 = t0 + wd + 14, ns = 6;
      for (let i = 0; i < ns; i++) { const u0 = t1 + ((t2 - t1) * i) / ns, u1 = t1 + ((t2 - t1) * (i + 1)) / ns; s += poly([Pz(at(u0, 0), 34), Pz(at(u1, 0), 34), Pz(at(u1, 12), 26), Pz(at(u0, 12), 26)], 'fill="' + T.awn[i % 2] + '" ' + S.ol); }
      // mat and floor arrow on the pavement
      s += poly([Pz(at(t0 - 2, 14), 0), Pz(at(t0 + wd + 2, 14), 0), Pz(at(t0 + wd + 2, 22), 0), Pz(at(t0 - 2, 22), 0)], 'fill="#3a1f1a" stroke="' + INK + '" stroke-width="1"');
      const m = at(t0 + wd / 2, 17);
      s += poly([Pz([m[0] + nr[0] * 5, m[1] + nr[1] * 5], 0), Pz([m[0] - nr[0] * 4 + tg[0] * 6, m[1] - nr[1] * 4 + tg[1] * 6], 0), Pz([m[0] - nr[0] * 4 - tg[0] * 6, m[1] - nr[1] * 4 - tg[1] * 6], 0)], 'fill="#ffe070" opacity=".95"');
      if (ds && T.neon) { const cc = pick(T.neon); s += poly([Pz(at(t0 - 4, 16), 0), Pz(at(t0 + wd + 4, 16), 0), Pz(at(t0 + wd + 20, 52), 0), Pz(at(t0 - 20, 52), 0)], 'fill="' + cc + '" opacity=".16"'); lights.push(Pz(at(t0 + wd / 2, 12), 0)); }
      return s;
    }

    function building(b) {
      const { x, y, w, h, z, lc } = b, base = T.bld[b.ci];
      const rows = Math.max(2, Math.round(z / 17));
      const o = {
        roof: mix(base, '#8a8a90', 0.22), wall: base, lc, noShadow: true, r: 0,
        win: { cw: 17, rows, attr: null },
        deco(rp) {
          let s = '';
          const ins = 6;
          s += poly([rp(x + ins, y + ins), rp(x + w - ins, y + ins), rp(x + w - ins, y + h - ins), rp(x + ins, y + h - ins)], 'fill="#000" opacity=".2"');
          for (let i = 0; i < Math.round(w * h / 4200); i++) { const p = rp(x + 4 + rn() * (w - 12), y + 4 + rn() * (h - 12)), k = rn(); s += rect(Math.round(p[0] / n) * n, Math.round(p[1] / n) * n, n * (2 + Math.floor(rn() * 3)), n * (1 + Math.floor(rn() * 2)), 'fill="' + (k < 0.6 ? '#0a0810' : k < 0.85 ? '#5a3a20' : '#9a9a8a') + '" opacity="' + (k < 0.6 ? 0.3 : 0.4) + '"'); }
          const rk = b.rk, cxm = x + w / 2, cym = y + h / 2, big = w > 150 && h > 120;
          const flat = (a, bb, c2, d2, at) => RR(a, bb, c2 - a, d2 - bb, z, lc, at);
          if (rk === 'saw') for (let yy = y + 12; yy < y + h - 20; yy += 14) s += flat(x + 12, yy, x + w - 12, yy + 7, 'fill="#fff" opacity=".14"') + flat(x + 12, yy + 7, x + w - 12, yy + 12, 'fill="#000" opacity=".3"');
          else if (rk === 'gable') s += flat(x + 8, y + 8, x + w - 8, y + h / 2, 'fill="#fff" opacity=".12"') + flat(x + 8, y + h / 2, x + w - 8, y + h - 8, 'fill="#000" opacity=".28"') + flat(x + 8, y + h / 2 - 1, x + w - 8, y + h / 2 + 1, 'fill="#000" opacity=".6"');
          else if (rk === 'park' && big) { s += flat(x + 16, y + 16, x + w - 16, y + h - 16, 'fill="#2e5a30" ' + S.ol); for (let i = 0; i < Math.round(w * h / 3600); i++) { const p = rp(R(x + 26, x + w - 26), R(y + 26, y + h - 26)); s += circ(p[0], p[1], R(6, 10), 'fill="' + pick(['#1c4422', '#3a6a38', '#2a5a2e']) + '" ' + S.ol); } }
          else if (rk === 'lot' && big) { s += flat(x + 12, y + 12, x + w - 12, y + h - 12, 'fill="#26262c" ' + S.ol); for (let xx = x + 24; xx < x + w - 24; xx += 22) s += flat(xx, y + 18, xx + 2, y + h / 2 - 8, 'fill="#e8dca0" opacity=".7"') + flat(xx, y + h / 2 + 8, xx + 2, y + h - 18, 'fill="#e8dca0" opacity=".7"'); for (let i = 0; i < 5; i++) { const cx2 = x + 26 + Math.floor(R(0, (w - 60) / 22)) * 22, top = rn() < 0.5; s += BX(cx2, top ? y + 20 : y + h - 46, 14, 26, z, z + 5, { roof: pick(['#a83322', '#3a6a8a', '#c8a030', '#8a8a90']), lc, noShadow: true }); } }
          else if (rk === 'heli' && big) { const p = rp(cxm, cym); s += ell(p[0], p[1], 26, 26, 'fill="#1c1c22" stroke="#e8c83a" stroke-width="' + 2 * zoom + '"') + pixText('H', p[0], p[1] + 5, 10, '#e8c83a', { anchor: 'middle' }); }
          else if (rk === 'tanks') for (let i = 0; i < 3; i++) s += CY(x + 24 + i * 26, y + 24 + (i % 2) * 16, 10, z, z + 18, { roof: '#5a5660' });
          else if (rk === 'solar' && big) for (let xx = x + 16; xx < x + w - 36; xx += 24) for (let yy = y + 16; yy < y + h - 30; yy += 20) s += flat(xx, yy, xx + 20, yy + 14, 'fill="#26406a" stroke="#5a7aa0" stroke-width="1"');
          const nF = rk === 'plain' ? Math.max(2, Math.round(w * h / 9000)) : rk === 'park' || rk === 'lot' ? 0 : 1;
          for (let i = 0; i < nF; i++) {
            const fw = R(14, 30), fh = R(12, 22), fz = R(5, 12), px = R(x + 12, x + w - 12 - fw), py = R(y + 12, y + h - 12 - fh);
            if (Math.abs(px + fw / 2 - cxm) < w * 0.3 && Math.abs(py + fh / 2 - cym) < 16) continue;
            if (key === 'r2' && i % 2 === 0) s += CY(px + 9, py + 9, 9, z, z + 16, { roof: '#5a5660' });
            else if (key === 'r3' && i === 0) s += BX(px, py, 18, 18, z, z + 16, { roof: '#7a7a80', lc, noShadow: true }) + RR(px + 6, py + 6, 6, 8, z + 16, lc, 'fill="' + INK + '"');
            else s += BX(px, py, fw, fh, z, z + fz, { roof: i % 3 === 0 && key === 'r1' ? '#4a6a7a' : S.c.roofItem, lc, noShadow: true });
          }
          if (T.roofSign || b.z > 100) { const px2 = w >= 190 ? 4 : 2, tw3 = b.name.length * 4 * px2 - px2; if (tw3 < w - 24) { const p = rp(cxm, cym); s += pixText(b.name, p[0], p[1] + 2.5 * px2, px2 === 4 ? 24 : 12, key === 'r3' ? '#e8dca0' : '#d8c8a0', { anchor: 'middle', stroke: INK }); } }
          return s;
        },
      };
      let s = BX(x, y, w, h, 0, z, o);
      const vis = (nx, ny) => nx * (cam.OX - lc[0]) + ny * (cam.OY - lc[1]) > 0;
      if (b.band === 0 && near || (!near && (b.band === 0 || b.band === 2))) {
        const t0 = b.first ? 104 : Math.round(w * 0.42), side = b.band === 0 ? 'S' : 'N';
        if ((b.band === 0 && vis(0, 1)) || (b.band === 2 && vis(0, -1))) { s += entrance(b, side, t0, 22, near); if (w > 300) s += entrance(b, side, Math.round(w * 0.8), 22, near); }
      }
      return s;
    }

    /* ---------- low things ---------- */
    const items = [];
    const add = (d, s) => items.push([d, s]);
    const lampH = [];
    function lamp(x, y) { add(y, CY(x, y, 2.2, 0, 54, { roof: S.c.lamp }) + circ(...cam.P(x, y, 56), 5.5, 'fill="' + S.c.lampHead + '" ' + S.ol)); lampH.push(cam.P(x, y, 56)); }
    function hydrant(x, y) { add(y, CY(x, y, 5, 0, 11, { roof: S.c.hydrant }) + CY(x, y, 6, 8, 10, { roof: S.c.hydrant })); }
    function bin(x, y) { add(y, CY(x, y, 7, 0, 12, { roof: S.c.bin }) + CY(x, y, 7.6, 12, 14, { roof: mix(S.c.bin, '#000000', 0.2) })); }
    function barrel(x, y, c2) { add(y, CY(x, y, 6, 0, 14, { roof: c2 || '#7a3a20' }) + CY(x, y, 6.2, 14, 15, { roof: mix(c2 || '#7a3a20', '#000000', 0.3) })); }
    function npbox(x, y) { add(y + 6, BX(x, y, 9, 9, 0, 12, { roof: pick(['#3e8ed0', '#d8472f', '#e8c83a']) })); }
    function bench(x, y, hz) { add(y + 9, hz ? BX(x, y, 32, 9, 0, 7, { roof: S.c.bench }) + BX(x, y - 3, 32, 3, 7, 14, { roof: S.c.bench }) : BX(x, y, 9, 32, 0, 7, { roof: S.c.bench }) + BX(x - 3, y, 3, 32, 7, 14, { roof: S.c.bench })); }
    function tree(x, y) { add(y + 4, CY(x, y, 2.6, 0, 30, { roof: S.c.trunk }) + S.tree(x, y, 34)); }
    function bollard(x, y) { add(y, CY(x, y, 2.6, 0, 9, { roof: '#c8c0a0' })); }
    function carD(x, y, hz, col, fw) {
      const L = 48, Wd = 26, w = hz ? L : Wd, h = hz ? Wd : L, lc = [x + w / 2, y + h / 2], gl = S.c.glass; let s = '';
      (hz ? [[x + 6, y - 2], [x + L - 14, y - 2], [x + 6, y + Wd - 3], [x + L - 14, y + Wd - 3]] : [[x - 2, y + 6], [x + Wd - 3, y + 6], [x - 2, y + L - 14], [x + Wd - 3, y + L - 14]]).forEach((p) => { s += rect(p[0], p[1], hz ? 8 : 5, hz ? 5 : 8, 'fill="' + INK + '"'); });
      s += BX(x, y, w, h, 0, 10, { roof: col, wall: col, lc });
      const cb = hz ? [x + 12, y + 3, 24, 20] : [x + 3, y + 12, 20, 24];
      s += BX(cb[0], cb[1], cb[2], cb[3], 10, 19, { roof: col, wall: gl, lc, noShadow: true });
      if (hz) { s += RR(x + (fw > 0 ? 30 : 12), y + 4, 6, 18, 19, lc, 'fill="' + gl + '"') + RR(x + (fw > 0 ? 12 : 30), y + 4, 4, 18, 19, lc, 'fill="' + gl + '"') + RR(x + 2, y + 11, 44, 4, 10, lc, 'fill="' + S.c.carStripe + '" opacity=".85"') + RR(x + (fw > 0 ? L - 3 : 0), y + 2, 3, 5, 10, lc, 'fill="#fff6c0"') + RR(x + (fw > 0 ? L - 3 : 0), y + Wd - 7, 3, 5, 10, lc, 'fill="#fff6c0"') + RR(x + (fw > 0 ? 0 : L - 3), y + 2, 3, 5, 10, lc, 'fill="#ff3a3a"') + RR(x + (fw > 0 ? 0 : L - 3), y + Wd - 7, 3, 5, 10, lc, 'fill="#ff3a3a"'); }
      else { s += RR(x + 4, y + (fw > 0 ? 30 : 12), 18, 6, 19, lc, 'fill="' + gl + '"') + RR(x + 4, y + (fw > 0 ? 12 : 30), 18, 4, 19, lc, 'fill="' + gl + '"') + RR(x + 11, y + 2, 4, 44, 10, lc, 'fill="' + S.c.carStripe + '" opacity=".85"') + RR(x + 2, y + (fw > 0 ? L - 3 : 0), 5, 3, 10, lc, 'fill="#fff6c0"') + RR(x + 19, y + (fw > 0 ? L - 3 : 0), 5, 3, 10, lc, 'fill="#fff6c0"') + RR(x + 2, y + (fw > 0 ? 0 : L - 3), 5, 3, 10, lc, 'fill="#ff3a3a"') + RR(x + 19, y + (fw > 0 ? 0 : L - 3), 5, 3, 10, lc, 'fill="#ff3a3a"'); }
      add(y + h, s);
    }
    function tramD(x, y, len) {
      const lc = [x + len / 2, y + 12]; let s = BX(x, y, len, 24, 0, 28, { roof: S.c.tram, wall: S.c.tram, lc, win: { cw: 20, rows: 1, attr: 'fill="' + S.c.tramGlass + '"' } });
      s += RR(x, y + 9, len, 5, 28, lc, 'fill="' + S.c.tramStripe + '"') + RR(x, y, 12, 24, 28, lc, 'fill="' + S.c.tramGlass + '"') + RR(x + len - 12, y, 12, 24, 28, lc, 'fill="' + S.c.tramGlass + '"');
      for (let i = 0; i < 3; i++) s += BX(x + 30 + i * (len - 70) / 2, y + 6, 20, 12, 28, 33, { roof: S.c.roofItem, lc, noShadow: true });
      const pa = cam.P(x + len * 0.7, y + 12, 33, lc), pb = cam.P(x + len * 0.7, y + 12, 44, lc);
      s += poly([[pa[0] - 7, pa[1]], [pb[0], pb[1] - 4], [pa[0] + 7, pa[1]], [pb[0], pb[1] + 4]], 'fill="none" stroke="' + INK + '" stroke-width="2"');
      add(y + 24, s);
    }
    const NPC = [{ shirt: '#d87a8a', shirt2: '#e8dca0', cap: '#3b5b9a', pants: '#26375a' }, { shirt: '#3b6aa0', shirt2: '#e8dca0', cap: '#d8a028', pants: '#26375a' }, { shirt: '#c8a030', shirt2: '#e8dca0', cap: '#1f6a6a', pants: '#2a2a3a' }, { shirt: '#6a9a4a', shirt2: '#e8dca0', cap: '#8a3a3a', pants: '#2a2a3a' }];
    function walker(x, y, i, pose) { add(y + 8, person(x, y, { col: NPC[i % 4], sc: 1.3, pose: pose || 'stand', flip: i % 2 === 1 })); }

    if (near) {
      // tram stop: island, yellow edge, shelter, bench, sign
      if (!opt.notram) {
      const ix = 250, iw = 210, iy = -58;
      add(iy + 24, BX(ix, iy, iw, 24, 0, 4, { roof: '#8a8678', wall: '#5a564e' }) + RR(ix, iy + 21, iw, 3, 4, null, 'fill="#e8c83a"'));
      for (let px = ix + 40; px <= ix + 150; px += 55) add(iy + 8, CY(px, iy + 6, 2, 0, 24, { roof: '#2a2a34' }));
      add(iy + 9, BX(ix + 36, iy + 2, 120, 14, 24, 27, { roof: '#6aa0b0', wall: '#3a5a6a', noShadow: true }));
      bench(ix + 60, iy + 10, true); npbox(ix + 20, iy + 10);
      add(iy + 14, CY(ix + 186, iy + 12, 1.8, 0, 40, { roof: '#c8c0a0' }) + circ(...cam.P(ix + 186, iy + 12, 44), 7, 'fill="#e8c83a" ' + S.ol) + pixText('T', cam.P(ix + 186, iy + 12, 44)[0], cam.P(ix + 186, iy + 12, 44)[1] + 5, 10, INK, { anchor: 'middle' }));
      tramD(176, -30, 210);
      }
      lampH.length = 0;
      // traffic and parked cars
      carD(330, -90, true, '#3a6a8a', -1);
      carD(110, -90, true, '#c8a030', 1);
      carD(10, -250, false, S.c.car, 1);
      carD(-40, -160, false, '#5a8a5a', -1);
      // north pavement furniture and corner
      [-60, 200, 350, 500].forEach((x) => lamp(x, -102));
      [-30, 250, 420].forEach((x) => lamp(x, 118));
      hydrant(205, -101); hydrant(-66, 112); bin(60, -105); bin(236, -104); bin(408, 112);
      npbox(112, -116); npbox(432, -102); barrel(300, -110, '#7a3a20'); barrel(312, -112, '#3a5a7a'); bollard(260, -98); bollard(272, -98);
      tree(330, -106); tree(80, 112); tree(150, 114); tree(480, 112);
      bench(380, -118, true);
      // the fruit stand at the corner, smashed
      const sx = 94, sy = -122;
      let st = BX(sx, sy, 44, 22, 0, 12, { roof: S.c.awn[0], deco(rp) { let q = ''; for (let i = 0; i < 8; i++) q += RR(sx + i * 5.5, sy, 5.5, 22, 12, null, 'fill="' + S.c.awn[i % 2] + '" ' + S.ol); return q; } });
      add(sy + 22, st);
      // people
      walker(-30, -104, 1); walker(300, -104, 0, 'run'); walker(390, -112, 2); walker(480, -108, 3); walker(250, -100, 1);
      const PL = [204, -104];
      add(PL[1] + 10, person(PL[0], PL[1], { bat: true, sack: true, sc: 1.7, col: { shirt: '#f2f0e4', shirt2: '#d8472f', cap: '#d8472f', pants: '#3a2a20' } }) + '<path d="M' + f(PL[0] - 14) + ' ' + f(PL[1] - 34) + ' Q' + f(PL[0] - 56) + ' ' + f(PL[1] - 26) + ' ' + f(PL[0] - 52) + ' ' + f(PL[1] + 10) + '" fill="none" stroke="#fff2a0" stroke-width="3" stroke-linecap="round" stroke-dasharray="6 6" opacity=".85"/>');
      // smash fx at the stand
      const b0 = cam.P(sx + 22, sy + 12, 10); let fx = S.burst(b0[0], b0[1], 19);
      [[-18, -6, 0], [26, -10, 1], [-30, 12, 2], [8, -22, 2], [34, 8, 0]].forEach((q) => { const p = cam.P(sx + 22 + q[0], sy + 12 + q[1], 8); fx += circ(p[0], p[1], 4.4, 'fill="' + S.c.fruit[q[2]] + '" ' + S.ol); });
      [[-22, 10, 20], [28, 4, -30], [4, 18, 40], [-6, -14, 70]].forEach((q) => { const p = cam.P(sx + 22 + q[0], sy + 12 + q[1], 10); fx += '<g transform="translate(' + f(p[0]) + ' ' + f(p[1]) + ') rotate(' + q[2] + ')">' + rect(-8, -4.5, 16, 9, 'fill="' + S.c.bill + '" stroke="' + S.c.billS + '" stroke-width="1.3"') + circ(0, 0, 2.2, 'fill="' + S.c.billS + '" opacity=".6"') + '</g>'; });
      fx += S.pop('+$40', b0[0], b0[1] - 40, 24);
      add(9000, fx);
    } else {
      // zoomed out: a little traffic
      for (let i = 0; i < 26; i++) {
        const k = pick(ks), r = rn();
        if (r < 0.55) { const x = R(A, B), north = rn() < 0.5; carD(x, north ? -68 : 66, true, pick(['#a83322', '#3a6a8a', '#c8a030', '#5a8a5a', '#8a8a90']), north ? -1 : 1); }
        else { const y = R(Cc, D); if (!inEW(y) && !inEW(y + 48)) carD(k * PER + (rn() < 0.5 ? -36 : 8), y, false, pick(['#a83322', '#3a6a8a', '#c8a030', '#5a8a5a']), rn() < 0.5 ? 1 : -1); }
      }
      [0.2, 0.62].forEach((u) => tramD(A + (B - A) * u, rn() < 0.5 ? -18 : 6, 210));
      for (let x = Math.floor(A / 150) * 150; x < B; x += 150) { lamp(x + 20, -102); lamp(x + 70, 118); }
      for (let i = 0; i < 40; i++) { const q = walkPt(); walker(q[0], q[1], i); }
    }
    items.sort((a, b2) => a[0] - b2[0]);

    /* ---------- assemble ---------- */
    let out = g + sh;
    if (S.key === 'r2') { /* light cones go under the buildings */ }
    const bs = bl.map((b) => building(b)).join('');
    if (S.gr) S.gr.pool = near && T.lit > 0.3 ? lampH.length ? lampH.map((p) => [p[0], p[1], 70]) : [[150, -100, 80], [330, -100, 70], [250, 110, 70], [30, 108, 70]] : null;
    out += bs + items.map((i) => i[1]).join('');
    S.ol = oldOl;
    return out;
  }
  C.town = town;
})();
