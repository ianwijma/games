// biome-ignore-all format: dense drawing code, like w4.js
// biome-ignore-all lint: mockup drawing code, not game code
/* G1: the step 1 art set (decision 109). Builds on the engine of w4.js.
   Directions: 0 = +x (down right), 1 = +y (down left), 2 = -x (up left), 3 = -y (up right).
   The same numbers are a building's `rot` and a player's `face`. */
(function () {
  const { Eng, lighten, darken, H, LC, OR, MONO, f1 } = W4.x;
  const DIR = [[1, 0], [0, 1], [-1, 0], [0, -1]], ARROW = ['↘', '↙', '↖', '↗'], AXIS = ['+x', '+y', '-x', '-y'];
  const PAL = [['orange', '#f28c28'], ['blue', '#4f9dff'], ['pink', '#ff7ab8'], ['violet', '#a78bfa'], ['cyan', '#4fd8e0'], ['cream', '#f2efe6'], ['lime', '#b6e04a'], ['magenta', '#d94fe0'], ['lemon', '#fff176'], ['salmon', '#ff8f7a']];
  const NAMES = ['You', 'Ana', 'Bo', 'Cy', 'Di', 'Eli', 'Fen', 'Gus', 'Hana', 'Ivo'];
  const ROCKC = { nw: '#8d8379', ne: '#7a7168', sw: '#5f5750', se: '#3f3934', fS: '#4a443e', fE: '#332f2b', strata: '#1e1b18', ash: '#c4bcae' };
  const LEAF = { hi: '#6aa36a', mid: '#3c6647', dk: '#254231', trunk: '#6a4a2e' };
  const MINE_OUT = [[2, 0], [1, 2], [-1, 1], [0, -1]]; // output tile per rot, relative to the mine's origin (spec 1B)
  let UID = 0;

  // ================= drawings, bound to one engine =================
  function G(E) {
    const P = E.P, pts = E.pts, pl = E.pl, g = {};
    const d = (a) => 'M' + a.map((p) => f1(p[0]) + ' ' + f1(p[1])).join('L');
    const ln = (a, c, w, cap) => `<path d="${d(a)}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="${cap || 'round'}" stroke-linejoin="round"/>`;
    const dot = (p, r, fill, extra) => `<circle cx="${f1(p[0])}" cy="${f1(p[1])}" r="${r}" fill="${fill}" ${extra || ''}/>`;
    const lerp = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
    // the two visible faces of a rect [x, y, w, d]: S is the left front, E the right front
    const fS = (r, u0, u1, z0, z1) => [P(r[0] + u0 * r[2], r[1] + r[3], z1), P(r[0] + u1 * r[2], r[1] + r[3], z1), P(r[0] + u1 * r[2], r[1] + r[3], z0), P(r[0] + u0 * r[2], r[1] + r[3], z0)];
    const fE = (r, u0, u1, z0, z1) => [P(r[0] + r[2], r[1] + u0 * r[3], z1), P(r[0] + r[2], r[1] + u1 * r[3], z1), P(r[0] + r[2], r[1] + u1 * r[3], z0), P(r[0] + r[2], r[1] + u0 * r[3], z0)];
    // turn a rect inside the 2 x 2 footprint a quarter k times: +x becomes +y
    const rotR = (r, k) => { let [x, y, w, dd] = r; for (let i = 0; i < k; i++) [x, y, w, dd] = [2 - y - dd, x, dd, w]; return [x, y, w, dd]; };

    // ---- mine, 2 x 2, parts drawn in the rot 0 frame (output towards +x) and turned
    g.mine = (m, col) => {
      const k = m.rot || 0, o = DIR[k], n = [-o[1], o[0]], c = '#7a736a', parts = [];
      const add = (r, z, h, cc, deco) => { const q = rotR(r, k); parts.push({ r: [m.x + q[0], m.y + q[1], q[2], q[3]], z, h, c: cc, deco }); };
      // chute foot: the part that hangs over the output tile
      add([1.9, .2, .22, .6], 0, 18, '#5a544d', (r) => (k === 0 ? pl(fE(r, .14, .86, 2, 13), '#0a0908') : k === 1 ? pl(fS(r, .14, .86, 2, 13), '#0a0908') : ''));
      add([.1, .1, 1.8, 1.8], 0, 18, c, (r) => {
        let s = ''; for (let i = 0; i < 8; i++) s += pl(fS(r, i / 8, (i + 1) / 8, 0, 4), i % 2 ? '#2a2a2a' : '#ffcf3a') + pl(fE(r, i / 8, (i + 1) / 8, 0, 4), i % 2 ? '#ffcf3a' : '#2a2a2a');
        for (const u of [.1, .3, .5, .7, .9]) s += dot(fS(r, u, u, 14, 14)[0], 1.3, lighten(c, .3)) + dot(fE(r, u, u, 14, 14)[0], 1.3, lighten(c, .1));
        return s;
      });
      // chute head: above the base, chevrons on top point at the output tile
      add([1.42, .2, .7, .6], 18, 9, '#4a4540', (r) => {
        let s = ''; const cx = r[0] + r[2] / 2, cy = r[1] + r[3] / 2;
        for (const t of [-.13, .13]) s += `<path d="${d([P(cx + o[0] * (t - .09) + n[0] * .18, cy + o[1] * (t - .09) + n[1] * .18, 27), P(cx + o[0] * (t + .09), cy + o[1] * (t + .09), 27), P(cx + o[0] * (t - .09) - n[0] * .18, cy + o[1] * (t - .09) - n[1] * .18, 27)])}" fill="none" stroke="#ffcf3a" stroke-width="2.4" stroke-linejoin="miter"/>`;
        if (k === 0) s += pl(fE(r, .1, .9, 18, 21), '#ffcf3a'); if (k === 1) s += pl(fS(r, .1, .9, 18, 21), '#ffcf3a');
        return s;
      });
      // motor on the side away from the chute
      add([.18, .48, .34, 1.04], 18, 11, '#4a4540', (r) => E.box(r[0], r[1], r[2], r[3], 3, '#d9772a', 29, col) + pl(fS(r, .2, .8, 21, 24), '#1a1816') + pl(fE(r, .15, .85, 21, 24), '#1a1816'));
      // body
      add([.58, .36, .8, 1.28], 18, 20, lighten(c, .12), (r) => {
        const gq = fE(r, .5, .5, 29, 29)[0];
        return pl(fS(r, .18, .82, 23, 33), '#0a0908') + pl(fS(r, .26, .74, 27, 29), '#3a3530') + dot(gq, 4.2, '#a4a098', 'stroke="#111" stroke-width="1.3"') + ln([gq, [gq[0] + 2.4, gq[1] - 2]], '#111', 1.3);
      });
      // lamp
      add([1.68, 1.3, .16, .16], 18, 7, '#3a3530', (r) => { const q = P(r[0] + .08, r[1] + .08, 28); return dot(q, 3, '#fff0a0', `stroke="${LC}" stroke-width="1.2"`) + dot(q, 9, '#ffd27a', 'opacity=".3"'); });
      const dep = (p) => p.r[0] + p.r[2] / 2 + p.r[1] + p.r[3] / 2;
      parts.sort((a, b) => (a.z > 0) - (b.z > 0) || dep(a) - dep(b));
      let s = ''; for (const p of parts) s += E.box(p.r[0], p.r[1], p.r[2], p.r[3], p.h, p.c, p.z, col) + (p.deco ? p.deco(p.r) : '');
      // derrick on the body
      const u = rotR([.58, .36, .8, 1.28], k), tp = P(m.x + u[0] + u[2] / 2, m.y + u[1] + u[3] / 2, 38), ap = [tp[0], tp[1] - 34];
      const dp = `M${f1(tp[0] - 14)} ${f1(tp[1] + 2)}L${f1(ap[0])} ${f1(ap[1])}L${f1(tp[0] + 14)} ${f1(tp[1] + 2)}M${f1(tp[0] - 8)} ${f1(tp[1] - 13)}H${f1(tp[0] + 8)}`;
      s += `<path d="${dp}" stroke="${LC}" stroke-width="6" fill="none" stroke-linejoin="round" stroke-linecap="round"/><path d="${dp}" stroke="#a4a098" stroke-width="2.6" fill="none" stroke-linejoin="round" stroke-linecap="round"/>` + dot(ap, 5, '#c8c4bc', `stroke="${LC}" stroke-width="2"`) + dot(ap, 1.8, LC);
      return s;
    };
    g.mineShadow = (m) => E.shadow(m.x + .1, m.y + .1, 1.8, 1.8, 30);

    // ---- belt, 1 x 1. b = { x, y, dir, from }. `from` is the travel direction of the belt that feeds it; set it for a turn.
    const beltGeo = (b) => {
      const dv = DIR[b.dir], c = [b.x + .5, b.y + .5]; let o = [], i = [], ch = [];
      if (b.from == null || b.from === b.dir) {
        const n = [-dv[1], dv[0]], at = (t, s) => [c[0] + dv[0] * t + n[0] * s, c[1] + dv[1] * t + n[1] * s];
        o = [at(-.5, .36), at(.5, .36)]; i = [at(-.5, -.36), at(.5, -.36)];
        for (const t of [-.33, 0, .33]) ch.push([at(t - .08, .2), at(t + .08, 0), at(t - .08, -.2)]);
      } else {
        const a = DIR[b.from], pv = [c[0] - a[0] / 2 + dv[0] / 2, c[1] - a[1] / 2 + dv[1] / 2];
        const at = (th, r) => [pv[0] + r * (-dv[0] * Math.cos(th) + a[0] * Math.sin(th)), pv[1] + r * (-dv[1] * Math.cos(th) + a[1] * Math.sin(th))];
        for (let j = 0; j <= 8; j++) { const th = j / 8 * Math.PI / 2; o.push(at(th, .86)); i.push(at(th, .14)); }
        for (const th of [.42, 1.15]) ch.push([at(th - .13, .7), at(th + .15, .5), at(th - .13, .3)]);
      }
      return { o, i, ch };
    };
    const proj = (a, z) => a.map((q) => P(q[0], q[1], z));
    g.beltBase = (b) => { const t = beltGeo(b); return `<polygon points="${pts(proj(t.o.concat(t.i.slice().reverse()), 0))}" fill="#1a1816" stroke="${LC}" stroke-width="2.4" stroke-linejoin="round"/>`; };
    g.beltTop = (b) => {
      const t = beltGeo(b); let s = `<polygon points="${pts(proj(t.o.concat(t.i.slice().reverse()), 5))}" fill="#4a4540" stroke="#4a4540" stroke-width=".8"/>`;
      for (const c of t.ch) s += `<path d="${d(proj(c, 5))}" fill="none" stroke="#e0802c" stroke-width="3" stroke-linejoin="miter" stroke-linecap="butt"/>`;
      for (const e of [t.o, t.i]) s += ln(proj(e, 5), LC, 5.4, 'butt') + ln(proj(e, 5), '#8a8278', 2.2, 'butt');
      return s;
    };
    g.belts = (list, op) => { const s = list.map(g.beltBase).join('') + list.map(g.beltTop).join(''); return op ? `<g opacity="${op}">${s}</g>` : s; };
    g.onBelt = (k, x, y) => { const q = P(x, y, 5); return E.item(k, q[0], q[1] + 2, .62); };

    // ---- player. o = { face 0..3, work, s, bare }
    g.fig = (x, y, col, o) => {
      o = o || {}; const face = o.face || 0, back = face >= 2, fl = face === 1 || face === 3 ? -1 : 1, sc = o.s || .86, dir = back ? -1 : 1;
      const b = col, dk = darken(b, .5), hat = lighten(b, .28), skin = '#d9b48a', ol = `stroke="${darken(b, .8)}" stroke-width="1.7" stroke-linejoin="round"`;
      const arm = (ax) => `<rect x="${ax}" y="-28" width="5.5" height="15" rx="2.7" fill="${b}" ${ol}/><circle cx="${ax + 2.75}" cy="-13" r="2.5" fill="${skin}" ${ol}/>`;
      const sx = dir * 9.8, up = `<g transform="rotate(${dir * 38} ${sx} -27)"><rect x="${sx - 2.75}" y="-43" width="5.5" height="17" rx="2.7" fill="${b}" ${ol}/><circle cx="${sx}" cy="-44" r="3.1" fill="${skin}" ${ol}/></g>`;
      let s = '';
      for (const lx of [-6.5, 1]) s += `<rect x="${lx}" y="-13" width="5.5" height="13" rx="1.6" fill="${dk}" ${ol}/><rect x="${lx + (dir > 0 ? 0 : -2.5)}" y="-3.4" width="8" height="3.4" rx="1.2" fill="#1a1816"/>`;
      if (o.work) s += arm(dir > 0 ? -13 : 7.5); else s += arm(-13) + arm(7.5);
      s += `<rect x="-8.5" y="-30" width="17" height="19" rx="4" fill="${b}" ${ol}/><rect x="-8.5" y="-17" width="17" height="3.2" fill="${dk}"/>`;
      if (back) s += `<rect x="-6.5" y="-28" width="11" height="10.5" rx="2.2" fill="${darken(b, .32)}" ${ol}/><path d="M-4 -24.5h6M-4 -21.5h6" stroke="${lighten(b, .1)}" stroke-width="1.1" opacity=".7"/>`;
      else s += `<rect x="-1.5" y="-27" width="8" height="7" rx="1.8" fill="${lighten(b, .25)}"/>`;
      if (o.work) s += up;
      const hx = dir * 1.5;
      if (back) s += `<circle cx="${hx}" cy="-38" r="8.6" fill="${darken(hat, .45)}" ${ol}/><circle cx="-9.8" cy="-36.4" r="2" fill="${skin}" ${ol}/>`;
      else s += `<circle cx="${hx}" cy="-38" r="8.6" fill="${skin}" ${ol}/><circle cx="2.4" cy="-37.6" r="1.5" fill="#1a1a1a"/><circle cx="7.2" cy="-37.6" r="1.5" fill="#1a1a1a"/>`;
      s += `<path d="M${hx - 10},-39 C${hx - 10},-53 ${hx + 10},-53 ${hx + 10},-39 Z" fill="${hat}" ${ol}/><rect x="${hx - 11 + (dir > 0 ? 0 : -3)}" y="-41" width="25" height="3.4" rx="1.5" fill="${hat}" ${ol}/>`;
      if (back) s += `<circle cx="${hx + 3}" cy="-47" r="2.6" fill="${darken(hat, .4)}"/>`;
      else s += `<circle cx="${hx + 4}" cy="-47" r="9" fill="#ffd27a" opacity=".12"/><circle cx="${hx + 4}" cy="-47" r="6" fill="#ffd27a" opacity=".2"/><circle cx="${hx + 4}" cy="-47" r="3.5" fill="#fff6c8" stroke="${darken(b, .8)}" stroke-width="1"/>`;
      if (o.work) { s += `<path d="M${dir * 19} -51q${dir * 8} 4 ${dir * 7} 14" stroke="#f2efe6" stroke-width="1.6" fill="none" stroke-linecap="round" opacity=".8"/>`; for (const [qx, qy] of [[21, -24], [27, -30], [17, -19]]) s += `<polygon points="${dir * qx - 2},${qy} ${dir * qx},${qy - 2.4} ${dir * qx + 2},${qy} ${dir * qx},${qy + 2.4}" fill="#ffd36a"/>`; }
      return `<g transform="translate(${f1(x)} ${f1(y)}) scale(${sc})">${o.bare ? '' : '<ellipse cx="6" cy="1" rx="13" ry="4.5" fill="#000" opacity=".6"/>'}<g transform="scale(${fl} 1)">${s}</g></g>`;
    };
    // the name over the head, on a dark pill
    g.tag = (x, y, name, col) => { const w = name.length * 7 + 12; return `<rect x="${f1(x - w / 2)}" y="${f1(y - 11)}" width="${w}" height="15" rx="7.5" fill="#0c0b0a" opacity=".88"/><text x="${f1(x)}" y="${f1(y)}" text-anchor="middle" font-size="11" font-weight="800" font-family="${MONO}" fill="${col}">${name}</text>`; };

    // ---- trees with leaves
    g.conifer = (x, y, s, v) => {
      const tiers = v ? [[15, 17, -7], [12, 16, -18], [8.5, 15, -29]] : [[13, 15, -6], [10, 14, -16], [7, 13, -25]];
      let t = `<ellipse cx="9" cy="0" rx="15" ry="5" fill="#000" opacity=".5"/><rect x="-2.6" y="-9" width="5.2" height="9.5" fill="${LEAF.trunk}" ${OR}/>`;
      for (const [w, h, y0] of tiers) { const all = `${-w},${y0} ${-w * .5},${y0 + 2.6} 0,${y0 + .6} ${w * .5},${y0 + 2.6} ${w},${y0} 0,${y0 - h}`; t += `<polygon points="${all}" fill="${LEAF.dk}"/><polygon points="${-w},${y0} ${-w * .5},${y0 + 2.6} 0,${y0 + .6} 0,${y0 - h}" fill="${LEAF.mid}"/><polygon points="${all}" fill="none" ${OR}/><path d="M${-w + 3} ${y0 - 1.6}L${-1.4} ${y0 - h + 4}" stroke="${LEAF.hi}" stroke-width="1.3" stroke-linecap="round" opacity=".85"/>`; }
      return `<g transform="translate(${f1(x)} ${f1(y)}) scale(${s})">${t}</g>`;
    };
    g.leafy = (x, y, s, seed) => {
      const blob = (cx, cy, r, fill, st, sd) => { let p = ''; for (let k = 0; k < 8; k++) { const a = (k + .5) / 8 * 6.2832, rr = r * (.88 + .22 * H(k, sd, 51)); p += f1(cx + Math.cos(a) * rr) + ',' + f1(cy + Math.sin(a) * rr * .9) + ' '; } return `<polygon points="${p}" fill="${fill}" ${st}/>`; };
      const tr = 'M0 0V-20M0 -12L-7 -20M0 -15L7 -23';
      let t = `<ellipse cx="9" cy="0" rx="15" ry="5" fill="#000" opacity=".5"/><path d="${tr}" stroke="${LC}" stroke-width="6.6" fill="none" stroke-linecap="round" stroke-linejoin="round"/><path d="${tr}" stroke="#8a6a48" stroke-width="3.4" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`;
      [[-7, -27, 10], [8, -29, 9.5], [0, -38, 11]].forEach(([cx, cy, r], i) => { const sd = (seed || 0) * 3 + i; t += blob(cx, cy, r, LEAF.dk, OR, sd) + blob(cx - 1.8, cy - 2, r * .66, LEAF.mid, '', sd) + blob(cx - 3.6, cy - 4.2, r * .26, LEAF.hi, '', sd); });
      return `<g transform="translate(${f1(x)} ${f1(y)}) scale(${s})">${t}</g>`;
    };
    g.tree = (x, y, s, h) => (h > .35 ? g.conifer(x, y, s, h > .7) : g.leafy(x, y, s, Math.round(h * 40)));

    // ---- mountain tile. l = level 1..3 (how deep inside the mountain), zf(x, y) = height of any tile
    g.rock = (x, y, l, zf) => {
      const z = zf(x, y), zs = zf(x, y + 1), ze = zf(x + 1, y), h = H(x, y, 3); let s = '';
      const face = (p, q, zn, fill) => { if (zn >= z) return ''; let r = `<polygon points="${pts([P(p[0], p[1], z), P(q[0], q[1], z), P(q[0], q[1], zn), P(p[0], p[1], zn)])}" fill="${darken(fill, h * .12)}" stroke="${LC}" stroke-width="1.5" stroke-linejoin="round"/>`; for (let k = 1; k * 13 < z - zn; k++) r += E.line(P(p[0], p[1], z - k * 13), P(q[0], q[1], z - k * 13), ROCKC.strata, 1.3, .7); return r; };
      s += face([x, y + 1], [x + 1, y + 1], zs, ROCKC.fS) + face([x + 1, y + 1], [x + 1, y], ze, ROCKC.fE);
      const cap = [0, 7, 13, 20][l] + H(x, y, 42) * [0, 7, 12, 16][l];
      const A = P(x, y, z), B = P(x + 1, y, z), C = P(x + 1, y + 1, z), D = P(x, y + 1, z), ap = P(x + .32 + H(x, y, 43) * .36, y + .32 + H(x, y, 44) * .36, z + cap);
      const tri = (a, b, fill) => `<polygon points="${pts([a, b, ap])}" fill="${darken(fill, h * .1)}" stroke="${LC}" stroke-width="1.5" stroke-linejoin="round"/>`;
      s += tri(A, B, ROCKC.ne) + tri(A, D, ROCKC.nw) + tri(B, C, ROCKC.se) + tri(D, C, ROCKC.sw);
      if (l === 3) s += `<polygon points="${pts([lerp(ap, A, .4), lerp(ap, B, .4), lerp(ap, C, .32), lerp(ap, D, .4)])}" fill="${ROCKC.ash}" stroke="${LC}" stroke-width="1.2" stroke-linejoin="round"/>` + ln([ap, lerp(ap, C, .32)], '#8d8379', 1) + ln([ap, lerp(ap, B, .4)], '#8d8379', 1) + ln([ap, lerp(ap, D, .4)], '#8d8379', 1);
      else s += ln([lerp(ap, A, .15), lerp(ap, A, .8)], lighten(ROCKC.nw, .25), 1.1);
      return s;
    };
    return g;
  }

  // ================= sheets =================
  const flat = () => ({ t: 'l', z: 0 });
  const slab = (E, x0, x1, y0, y1, ter) => { let o = ''; for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) o += E.tile(x, y, ter || flat); return o; };
  const noise = (x, y) => 1 + .2 * Math.sin(x * 1.9 + y * 1.3) + .14 * Math.cos(x * .9 - y * 2.3);
  const ell = (x, y, e) => { const dx = (x + .5 - e[0]) / e[2], dy = (y + .5 - e[1]) / e[3]; return Math.sqrt(dx * dx + dy * dy) / noise(x, y); };
  const PG = `<radialGradient id="pg"><stop offset="0" stop-color="#ff8a1f" stop-opacity=".5"/><stop offset="1" stop-color="#ff8a1f" stop-opacity="0"/></radialGradient>`;
  function Sheet(W, Hh, title, sub) {
    const S = { s: '', defs: PG };
    S.T = (x, y, t, sz, c, a) => `<text x="${x}" y="${y}" text-anchor="${a || 'middle'}" font-size="${sz}" font-weight="800" font-family="${MONO}" fill="${c || '#c8c4bc'}">${t}</text>`;
    S.plate = (x, y, w, h) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="8" fill="#23252b" stroke="#34373f" stroke-width="2"/>`;
    S.sec = (y, t, h) => { S.s += `<rect x="20" y="${y}" width="${W - 40}" height="${h}" rx="12" fill="#1f2126" stroke="#30333a" stroke-width="2"/>` + S.T(40, y + 30, t, 20, '#ffb347', 'start'); };
    S.half = (x, y, t, c) => { S.s += `<rect x="${x - 70}" y="${y - 19}" width="140" height="27" rx="13.5" fill="${c}"/>` + S.T(x, y, t, 15, '#0c0b0a'); };
    S.done = () => { document.documentElement.style.background = '#16171a'; document.body.style.cssText = `margin:0;width:${W}px;height:${Hh}px;overflow:hidden`; document.body.innerHTML = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${Hh}" width="${W}" height="${Hh}"><defs>${S.defs}</defs><rect width="${W}" height="${Hh}" fill="#16171a"/>${S.s}</svg>`; };
    S.s += S.T(W / 2, 40, title, 24, '#e8e0c8') + S.T(W / 2, 62, sub, 13, '#8a8a90');
    return S;
  }
  const zoom = (cx, cy, k, s) => `<g transform="translate(${cx} ${cy}) scale(${k}) translate(${-cx} ${-cy})">${s}</g>`;
  const diamond = (E, x, y, extra) => `<polygon points="${E.pts([E.P(x, y, 0), E.P(x + 1, y, 0), E.P(x + 1, y + 1, 0), E.P(x, y + 1, 0)])}" ${extra}/>`;

  // ---- sheet 1: buildings
  function buildings() {
    const S = Sheet(1560, 1470, 'MINE OR DIE  /  G1  /  BUILDINGS IN FOUR ROTATIONS', 'drawn larger than game size, so the details can be judged');
    S.sec(80, 'MINE (2 x 2, shown 1.7x): the chute sits on the output side, the lit tile is the output tile', 360);
    for (let k = 0; k < 4; k++) {
      const cx = 210 + k * 380, E = Eng(cx, 254), g = G(E), ot = MINE_OUT[k];
      S.s += zoom(cx, 280, 1.7, slab(E, -1, 2, -1, 2) + diamond(E, ot[0], ot[1], 'fill="#ffd36a" opacity=".3"') + g.belts([{ x: ot[0], y: ot[1], dir: k }]) + diamond(E, ot[0], ot[1], 'fill="none" stroke="#ffd36a" stroke-width="2" stroke-dasharray="6 4"') + g.mineShadow({ x: 0, y: 0 }) + (k > 1 ? g.onBelt('i', ot[0] + .5, ot[1] + .5) : '') + g.mine({ x: 0, y: 0, rot: k }) + (k > 1 ? '' : g.onBelt('i', ot[0] + .5, ot[1] + .5)));
      S.s += S.T(cx, 400, `ROT ${k}   OUT ${ARROW[k]} ${AXIS[k]}`, 15) + S.T(cx, 420, `output tile (${ot[0] < 0 ? 'x-1' : ot[0] ? 'x+' + ot[0] : 'x'}, ${ot[1] < 0 ? 'y-1' : ot[1] ? 'y+' + ot[1] : 'y'})`, 12, '#8a8a90');
    }
    S.sec(460, 'BELT (1 x 1, shown 1.7x): straight in four rotations, turn in eight (four rotations, left and right)', 630);
    for (let k = 0; k < 4; k++) {
      const cx = 210 + k * 380, E = Eng(cx, 552), g = G(E), o = DIR[k];
      S.s += zoom(cx, 565, 1.7, slab(E, -1, 1, -1, 1) + g.belts([{ x: -o[0], y: -o[1], dir: k }, { x: o[0], y: o[1], dir: k }], .5) + g.belts([{ x: 0, y: 0, dir: k }])) + S.T(cx, 660, `STRAIGHT ${ARROW[k]} ${AXIS[k]}   ROT ${k}`, 13);
    }
    let ti = 0;
    for (let a = 0; a < 4; a++) for (const b of [(a + 1) % 4, (a + 3) % 4]) {
      const cx = 210 + (ti % 4) * 380, cy = 770 + Math.floor(ti / 4) * 200, E = Eng(cx, cy - 13), g = G(E), av = DIR[a], bv = DIR[b];
      S.s += zoom(cx, cy, 1.7, slab(E, -1, 1, -1, 1) + g.belts([{ x: -av[0], y: -av[1], dir: a }, { x: bv[0], y: bv[1], dir: b }], .5) + g.belts([{ x: 0, y: 0, dir: b, from: a }])) + S.T(cx, cy + 92, `TURN ${ARROW[a]} THEN ${ARROW[b]}`, 13) + S.T(cx, cy + 110, `from ${AXIS[a]} to ${AXIS[b]}`, 11, '#8a8a90');
      ti++;
    }
    S.sec(1110, 'PIT (3 x 3, fixed) AND EVERYTHING TOGETHER (shown 1.3x)', 340);
    { const E = Eng(400, 1251), g = G(E), c = E.P(1.5, 1.5, 0), q = E.P(4.1, 2.3, 0);
      S.s += zoom(400, 1290, 1.3, slab(E, -1, 4, -1, 4) + `<circle cx="${c[0]}" cy="${c[1]}" r="130" fill="url(#pg)"/>` + E.shadow(0, 0, 3, 3, 8) + E.pit({ x: 0, y: 0, w: 3, d: 3 }) + g.fig(q[0], q[1], PAL[0][1], { face: 2 }) + g.tag(q[0], q[1] - 52, 'You', PAL[0][1])) + S.T(400, 1432, 'PIT', 14); }
    { const E = Eng(1010, 1225), g = G(E), bl = [{ x: 2, y: 0, dir: 0 }, { x: 3, y: 0, dir: 0 }, { x: 4, y: 0, dir: 0 }, { x: 5, y: 0, dir: 1, from: 0 }, { x: 5, y: 1, dir: 1 }, { x: 5, y: 2, dir: 1 }, { x: 5, y: 3, dir: 1 }];
      const ob = [];
      const put = (x, y, s) => ob.push({ k: x + y, s });
      const at = (x, y) => E.P(x, y, 0);
      put(1, 1, g.mine({ x: 0, y: 0, rot: 0 }));
      for (const [x, y, k] of [[3.5, .5, 'i'], [4.6, .5, 'i'], [5.5, 1.7, 'i'], [5.5, 3.1, 'i']]) put(x, y, g.onBelt(k, x, y));
      { const q = at(3.4, 2.4); put(3.4, 2.4, g.fig(q[0], q[1], PAL[1][1], { face: 0 }) + g.tag(q[0], q[1] - 52, 'Ana', PAL[1][1])); }
      { const q = at(1.2, 3.3); put(1.2, 3.3, g.fig(q[0], q[1], PAL[2][1], { face: 3, work: true }) + g.tag(q[0], q[1] - 52, 'Bo', PAL[2][1])); }
      { const q = at(7.4, 1.5); put(7.4, 1.5, g.conifer(q[0], q[1], 1.1, 1)); } { const q = at(7.5, 3.4); put(7.5, 3.4, g.leafy(q[0], q[1], 1.05, 2)); } { const q = at(6.6, -.4); put(6.6, -.4, g.conifer(q[0], q[1], .95, 0)); }
      { const q = at(-.4, 3.5); put(-.4, 3.5, E.stump(q[0], q[1], 1)); } { const q = at(.5, 2.6); put(.5, 2.6, E.sapling(q[0], q[1], 1.05)); }
      ob.sort((a, b) => a.k - b.k);
      S.s += zoom(1062, 1290, 1.3, slab(E, -1, 7, -1, 3) + g.belts(bl) + g.mineShadow({ x: 0, y: 0 }) + ob.map((v) => v.s).join('')) + S.T(1062, 1432, 'MINE, BELTS, PLAYERS AND TREES AT ONE SCALE', 14); }
    S.done();
  }

  // ---- sheet 2: terrain and nature
  function worldSheet() {
    const S = Sheet(1560, 1300, 'MINE OR DIE  /  G1  /  TERRAIN AND NATURE', 'tiles at game size; single sprites enlarged');
    S.sec(80, 'TERRAIN TILES', 250);
    const tiles = [['GROUND', () => ({ t: 'l', z: 0 })], ['WATER', () => ({ t: 'w', z: -8 })], ['SHORE', (x, y) => (x + y >= 3 ? { t: 'w', z: -8 } : { t: 'l', z: 0 })], ['IRON ORE', () => ({ t: 'i', z: 0 }), 'i'], ['COPPER ORE', () => ({ t: 'c', z: 0 }), 'c'], ['COAL', () => ({ t: 'k', z: 0 }), 'k'], ['STONE', () => ({ t: 's', z: 0 }), 's']];
    tiles.forEach(([lab, fn, ore], i) => {
      const cx = 130 + i * 216, E = Eng(cx, 180); let o = slab(E, 0, 2, 0, 2, fn);
      if (ore) for (let x = 0; x < 3; x++) for (let y = 0; y < 3; y++) if (H(x + i, y, 11) < .6) { const q = E.P(x + .5 + (H(x, y, 12) - .5) * .4, y + .5 + (H(x, y, 13) - .5) * .4, 0); o += E.ore(ore, q[0], q[1] + 4, 1.05); }
      S.s += `<g>${o}</g>` + S.T(cx, 300, lab, 13);
    });
    // mountains
    S.sec(350, 'MOUNTAIN: weak spot "reads as flat blocks"', 370);
    const mt = [4.5, 4.5, 3.3, 2.7];
    { const E = Eng(400, 470), ter = (x, y) => { const v = ell(x, y, mt); return v < .5 ? { t: 'r', z: 46 } : v < 1 ? { t: 'r', z: 22 } : { t: 'l', z: 0 }; };
      let fl = '', rk = []; for (let x = 0; x < 9; x++) for (let y = 0; y < 9; y++) { if (ter(x, y).z > 0) rk.push({ k: x + y, x, s: E.tile(x, y, ter) }); else fl += E.tile(x, y, ter); }
      rk.sort((a, b) => a.k - b.k || a.x - b.x); S.s += `<g>${fl}${rk.map((v) => v.s).join('')}</g>`; S.half(150, 410, 'BEFORE', '#8a8a90'); }
    { const E = Eng(1160, 470), g = G(E), lev = (x, y) => { const v = ell(x, y, mt); return v < .4 ? 3 : v < .72 ? 2 : v < 1 ? 1 : 0; }, zf = (x, y) => { const l = lev(x, y); return l ? [0, 16, 32, 48][l] + Math.floor(H(x, y, 41) * 8) : 0; };
      let fl = '', rk = []; for (let x = 0; x < 9; x++) for (let y = 0; y < 9; y++) { const l = lev(x, y); if (l) rk.push({ k: x + y, x, s: g.rock(x, y, l, zf) }); else fl += E.tile(x, y, flat); }
      rk.sort((a, b) => a.k - b.k || a.x - b.x); S.s += `<g>${fl}${rk.map((v) => v.s).join('')}</g>`; S.half(910, 410, 'AFTER', '#ffb347'); }
    // trees
    S.sec(740, 'TREES: weak spot "all trees are bare, forests look dead"', 300);
    const forest = (E, fn) => { const ob = []; for (let x = 0; x < 9; x++) for (let y = 0; y < 6; y++) { if (H(x, y, 5) > .72) continue; const jx = (H(x, y, 6) - .5) * .6, jy = (H(x, y, 7) - .5) * .6, q = E.P(x + .5 + jx, y + .5 + jy, 0), r = H(x, y, 8); ob.push({ k: x + y + jx + jy, s: r < .74 ? fn(q, x, y) : r < .87 ? E.stump(q[0], q[1], 1) : E.sapling(q[0], q[1], 1.05) }); } ob.sort((a, b) => a.k - b.k); return slab(E, 0, 8, 0, 5) + ob.map((v) => v.s).join(''); };
    { const E = Eng(360, 830); S.s += `<g>${forest(E, (q, x, y) => E.tree(q[0], q[1], .85 + H(x, y, 9) * .35, H(x, y, 10) > .5))}</g>`; S.half(150, 800, 'BEFORE', '#8a8a90'); }
    { const E = Eng(1120, 830), g = G(E); S.s += `<g>${forest(E, (q, x, y) => g.tree(q[0], q[1], .85 + H(x, y, 9) * .35, H(x, y, 10)))}</g>`; S.half(910, 800, 'AFTER', '#ffb347'); }
    // sprites
    S.sec(1060, 'NATURE SPRITES (2x)', 220);
    { const E = Eng(0, 0), g = G(E), it = [['PINE', (x, y) => g.conifer(x, y, 2, 1)], ['PINE (SMALL)', (x, y) => g.conifer(x, y, 2, 0)], ['LEAF TREE', (x, y) => g.leafy(x, y, 2, 1)], ['LEAF TREE (B)', (x, y) => g.leafy(x, y, 2, 5)], ['STUMP', (x, y) => E.stump(x, y, 2)], ['SAPLING', (x, y) => E.sapling(x, y, 2)]];
      it.forEach(([lab, fn], i) => { const cx = 150 + i * 250; S.s += S.plate(cx - 80, 1100, 160, 165) + fn(cx, 1225) + S.T(cx, 1252, lab, 12); }); }
    S.done();
  }

  // ---- sheet 3: players
  function players() {
    const S = Sheet(1560, 1400, 'MINE OR DIE  /  G1  /  PLAYERS', 'four facings, working pose, ten colours, hidden outline');
    const E0 = Eng(0, 0), g0 = G(E0);
    S.sec(80, 'FOUR FACINGS (2.2x): standing, and working with bare hands', 300);
    for (let w = 0; w < 2; w++) for (let k = 0; k < 4; k++) { const cx = 125 + (w * 4 + k) * 186 + w * 20; S.s += S.plate(cx - 78, 125, 156, 235) + g0.fig(cx, 305, PAL[w ? 1 : 0][1], { face: k, work: !!w, s: 2.2 }) + S.T(cx, 345, `FACE ${k} ${ARROW[k]} ${w ? 'WORK' : ''}`, 12); }
    S.sec(400, 'TEN PLAYER COLOURS (1.5x), name over the head', 260);
    PAL.forEach(([nm, c], i) => { const cx = 105 + i * 150; S.s += S.plate(cx - 66, 445, 132, 195) + g0.fig(cx, 590, c, { face: i % 2, s: 1.5 }) + g0.tag(cx, 590 - 88, NAMES[i], c) + S.T(cx, 615, nm.toUpperCase(), 12) + S.T(cx, 631, c, 10, '#8a8a90'); });
    S.sec(680, 'AT GAME SIZE', 290);
    { const E = Eng(640, 745), g = G(E), ob = [];
      PAL.forEach(([, c], i) => { const x = .8 + i * 1.22, y = i % 2 ? 3 : .7, q = E.P(x, y, 0); ob.push({ k: x + y, s: g.fig(q[0], q[1], c, { face: (i * 3 + 1) % 4, work: i === 3 || i === 6 }) + g.tag(q[0], q[1] - 52, NAMES[i], c) }); });
      ob.sort((a, b) => a.k - b.k); S.s += `<g>${slab(E, 0, 12, 0, 3)}${ob.map((v) => v.s).join('')}</g>`; }
    S.sec(990, 'HIDDEN BEHIND A MACHINE (shown 1.5x): weak spot "the outline is faint"', 390);
    [0, 1].forEach((after) => {
      const E = Eng(430 + after * 700, 1222), g = G(E), col = [], c = PAL[3][1], q = E.P(.25, -.55, 0), id = 'h' + (UID++);
      const body = E.smelter({ x: 0, y: 0 }, col), fig = g.fig(q[0], q[1], c, { face: 0, bare: true });
      S.defs += `<clipPath id="c${id}">${col.map((p) => `<polygon points="${E.pts(p)}"/>`).join('')}</clipPath>`;
      if (after) S.defs += `<filter id="${id}" x="-40%" y="-40%" width="180%" height="180%"><feMorphology in="SourceAlpha" operator="dilate" radius="2.4" result="d"/><feFlood flood-color="${lighten(c, .25)}" result="c"/><feComposite in="c" in2="d" operator="in" result="o"/><feComposite in="o" in2="SourceAlpha" operator="out" result="ring"/><feFlood flood-color="${c}" flood-opacity=".5" result="f"/><feComposite in="f" in2="SourceAlpha" operator="in" result="fill"/><feMerge><feMergeNode in="fill"/><feMergeNode in="ring"/></feMerge></filter>`;
      else S.defs += `<filter id="${id}" x="-40%" y="-40%" width="180%" height="180%"><feMorphology in="SourceAlpha" operator="dilate" radius="1.8" result="d"/><feFlood flood-color="#ffe9a8" result="c"/><feComposite in="c" in2="d" operator="in" result="o"/><feComposite in="o" in2="SourceAlpha" operator="out"/></filter>`;
      S.s += zoom(430 + after * 700, 1248, 1.5, slab(E, -2, 3, -2, 3) + E.shadow(0, 0, 2, 2, 58) + g.fig(q[0], q[1], c, { face: 0 }) + body + `<g clip-path="url(#c${id})">${after ? '' : `<g opacity=".42">${fig}</g>`}<g filter="url(#${id})">${fig}</g></g>` + g.tag(q[0], q[1] - 52, 'Cy', c));
      S.half(150 + after * 760, 1050, after ? 'AFTER' : 'BEFORE', after ? '#ffb347' : '#8a8a90');
    });
    S.done();
  }

  // ---- sheet 4: a phone scene with everything in it
  function scene() {
    const W = 390, Hh = 844, E = Eng(195, -98), g = G(E), P = E.P;
    const mv = (x, y) => { const u = (x - y) / 9.5, v = (x + y + 1 - 12) / 6.5; return Math.sqrt(u * u + v * v) / noise(x, y); };
    const lev = (x, y) => { const v = mv(x, y); return v < .45 ? 3 : v < .75 ? 2 : v < 1 ? 1 : 0; };
    const lakes = [[33, 28, 3.6, 2.7]], patches = [['i', 25.5, 27.5, 3.4, 3.2], ['c', 19, 13, 2.3, 2.1], ['k', 14.2, 19.8, 2.1, 2], ['s', 29.2, 22.8, 1.9, 1.8]], forests = [[11.5, 14.5, 3.4, 2.8], [30, 35, 3.6, 3], [25, 16.5, 2, 2.4]];
    const memo = new Map();
    const ter = (x, y) => { const key = x + ',' + y; if (memo.has(key)) return memo.get(key); let r = { t: 'l', z: 0 }; const l = lev(x, y);
      if (l) r = { t: 'r', z: [0, 16, 32, 48][l] + Math.floor(H(x, y, 41) * 8) }; else if (lakes.some((e) => ell(x, y, e) < 1)) r = { t: 'w', z: -8 }; else for (const p of patches) if (ell(x, y, [p[1], p[2], p[3], p[4]]) < 1) { r = { t: p[0], z: 0 }; break; }
      memo.set(key, r); return r; };
    const zf = (x, y) => ter(x, y).z;
    const pit = { x: 19, y: 19, w: 3, d: 3 }, mines = [{ x: 24, y: 27, rot: 3 }, { x: 26, y: 25, rot: 2 }, { x: 18, y: 12, rot: 1 }];
    const belts = [{ x: 25, y: 26, dir: 2 }];
    for (let y = 26; y >= 21; y--) belts.push({ x: 24, y, dir: 3 });
    belts.push({ x: 24, y: 20, dir: 2, from: 3 }, { x: 23, y: 20, dir: 2 }, { x: 22, y: 20, dir: 2 });
    for (let y = 14; y <= 18; y++) belts.push({ x: 19, y, dir: 1 });
    const items = [[24.5, 25.5, 'i'], [24.5, 23.6, 'i'], [24.5, 21.7, 'i'], [23.3, 20.5, 'i'], [19.5, 15.4, 'c'], [19.5, 17.5, 'c']];
    const pl = [{ x: 22.7, y: 23, n: 0, face: 0 }, { x: 12.7, y: 16.3, n: 1, face: 2, work: true }, { x: 15.4, y: 20.7, n: 2, face: 1, work: true }, { x: 27.3, y: 29.6, n: 3, face: 3 }];
    const occ = new Set(); const mark = (x, y) => occ.add(Math.floor(x) + ',' + Math.floor(y));
    for (let x = 18; x <= 22; x++) for (let y = 18; y <= 22; y++) mark(x, y);
    for (const m of mines) for (let x = 0; x < 2; x++) for (let y = 0; y < 2; y++) mark(m.x + x, m.y + y);
    for (const b of belts) mark(b.x, b.y); for (const p of pl) mark(p.x, p.y);
    let flatT = [], rocks = [], objs = [];
    for (let x = -6; x < 60; x++) for (let y = -6; y < 60; y++) { const p = P(x, y, 0); if (p[0] < -80 || p[0] > W + 80 || p[1] < -110 || p[1] > Hh + 110) continue; const t = ter(x, y); if (t.t === 'r') rocks.push({ k: x + y, x, s: g.rock(x, y, lev(x, y), zf) }); else flatT.push({ k: x + y, x, s: E.tile(x, y, ter) });
      if ('icks'.includes(t.t) && H(x, y, 11) < .5 && !occ.has(x + ',' + y)) { const jx = (H(x, y, 12) - .5) * .5, jy = (H(x, y, 13) - .5) * .5, q = P(x + .5 + jx, y + .5 + jy, 0); objs.push({ k: x + y + .5 + jx + jy, s: E.ore(t.t, q[0], q[1] + 4, 1.05) }); } }
    for (const f of forests) for (let x = Math.floor(f[0] - f[2]) - 1; x <= f[0] + f[2] + 1; x++) for (let y = Math.floor(f[1] - f[3]) - 1; y <= f[1] + f[3] + 1; y++) {
      if (ter(x, y).t !== 'l' || ell(x, y, f) >= 1 || occ.has(x + ',' + y) || H(x, y, 5) > .8) continue;
      const jx = (H(x, y, 6) - .5) * .6, jy = (H(x, y, 7) - .5) * .6, q = P(x + .5 + jx, y + .5 + jy, 0), k = x + y + 1 + jx + jy, r = H(x, y, 8);
      objs.push({ k, s: r < .74 ? g.tree(q[0], q[1], .85 + H(x, y, 9) * .35, H(x, y, 10)) : r < .87 ? E.stump(q[0], q[1], 1) : E.sapling(q[0], q[1], 1.05) });
    }
    const pc = P(pit.x + 1.5, pit.y + 1.5, 0);
    let ground = `<circle cx="${pc[0]}" cy="${pc[1]}" r="130" fill="url(#pg)"/>` + g.belts(belts) + E.shadow(pit.x, pit.y, 3, 3, 8) + mines.map(g.mineShadow).join('');
    objs.push({ k: pit.x + pit.y + 3, s: E.pit(pit) });
    for (const m of mines) objs.push({ k: m.x + m.y + 2, s: g.mine(m) });
    for (const it of items) objs.push({ k: it[0] + it[1] + .3, s: g.onBelt(it[2], it[0], it[1]) });
    let tags = '';
    for (const p of pl) { const q = P(p.x, p.y, 0), c = PAL[p.n][1]; objs.push({ k: p.x + p.y, s: g.fig(q[0], q[1], c, p) }); tags += g.tag(q[0], q[1] - 52, NAMES[p.n], c); }
    const byK = (a, b) => a.k - b.k || (a.x || 0) - (b.x || 0); flatT.sort(byK); rocks.sort(byK); objs.sort(byK);
    let body = flatT.map((v) => v.s).join('') + ground, ci = 0, oi = 0;
    while (ci < rocks.length || oi < objs.length) { if (oi >= objs.length || (ci < rocks.length && rocks[ci].k <= objs[oi].k)) body += rocks[ci++].s; else body += objs[oi++].s; }
    const defs = PG + `<radialGradient id="vg" cx="50%" cy="52%" r="72%"><stop offset=".45" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".55"/></radialGradient><filter id="gr" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency=".8" numOctaves="2" seed="3"/><feColorMatrix values="0 0 0 0 .6  0 0 0 0 .4  0 0 0 0 .3  0 0 0 .2 0"/></filter>`;
    document.documentElement.style.background = '#1b1a18'; document.body.style.cssText = `margin:0;width:${W}px;height:${Hh}px;overflow:hidden`;
    document.body.innerHTML = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${Hh}" width="${W}" height="${Hh}"><defs>${defs}</defs><rect width="${W}" height="${Hh}" fill="#2b2825"/>${body}${tags}<rect width="${W}" height="${Hh}" filter="url(#gr)"/><rect width="${W}" height="${Hh}" fill="url(#vg)"/></svg>`;
  }

  window.G1 = { buildings, world: worldSheet, players, scene };
})();
