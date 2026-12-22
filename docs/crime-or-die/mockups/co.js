// biome-ignore-all format: dense drawing code
// biome-ignore-all lint: mockup drawing code, not game code
/* Crime or Die: art-direction mockups. One scene, four looks (a, b, c, d), several cameras.
   Plain JS, builds an inline SVG string. No dependencies. */
(function () {
  const W = 390, H = 844;
  const f = (n) => Math.round(n * 100) / 100;
  const PT = (a) => a.map((p) => f(p[0]) + ',' + f(p[1])).join(' ');
  const poly = (a, at) => '<polygon points="' + PT(a) + '" ' + (at || '') + '/>';
  const rect = (x, y, w, h, at) => '<rect x="' + f(x) + '" y="' + f(y) + '" width="' + f(w) + '" height="' + f(h) + '" ' + (at || '') + '/>';
  const circ = (x, y, r, at) => '<circle cx="' + f(x) + '" cy="' + f(y) + '" r="' + f(r) + '" ' + (at || '') + '/>';
  const ell = (x, y, rx, ry, at) => '<ellipse cx="' + f(x) + '" cy="' + f(y) + '" rx="' + f(rx) + '" ry="' + f(ry) + '" ' + (at || '') + '/>';
  const line = (x1, y1, x2, y2, at) => '<line x1="' + f(x1) + '" y1="' + f(y1) + '" x2="' + f(x2) + '" y2="' + f(y2) + '" ' + (at || '') + '/>';
  const hexa = (c) => [1, 3, 5].map((i) => parseInt(c.substr(i, 2), 16));
  const mix = (a, b, t) => { const x = hexa(a), y = hexa(b); return '#' + x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, '0')).join(''); };
  let seed = 7;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
  const star = (cx, cy, r1, r2, n, rot) => { const a = []; for (let i = 0; i < n * 2; i++) { const r = i % 2 ? r2 : r1, t = (rot || 0) + (Math.PI * i) / n - Math.PI / 2; a.push([cx + r * Math.cos(t), cy + r * Math.sin(t)]); } return a; };
  const FONT = "'Trebuchet MS','DejaVu Sans',Verdana,sans-serif";

  /* ---------- cameras ---------- */
  // P(x,y,z,lc): world point at height z to screen. K = radial lean (walls lean away from the screen centre OX,OY).
  function cam(o) {
    const c = Object.assign({ a: 1, b: 0, c: 0, d: 1, ox: 0, oy: 0, K: 0.003, zs: 0.3, OX: 195, OY: 440, er: [1, 1], dk: (x, y) => y }, o);
    c.P = (x, y, z, lc) => { lc = lc || [x, y]; return [c.ox + c.a * x + c.b * y + (lc[0] - c.OX) * z * c.K, c.oy + c.c * x + c.d * y + (lc[1] - c.OY) * z * (c.Ky || c.K) - z * c.zs]; };
    c.m = 'matrix(' + c.a + ' ' + c.c + ' ' + c.b + ' ' + c.d + ' ' + c.ox + ' ' + c.oy + ')';
    return c;
  }
  const CAMS = {
    top: (o) => cam(o),
    tilt: (o) => cam(Object.assign({ d: 0.7, K: 0.0008, zs: 0.82, er: [1, 0.7] }, o)),
    iso: (o) => cam(Object.assign({ a: 0.78, b: -0.78, c: 0.39, d: 0.39, K: 0, zs: 0.82, er: [1.1, 0.55], dk: (x, y) => x + y }, o)),
  };
  let S, CAM, ITEMS, DEFS;

  /* ---------- pixel font (3x5) ---------- */
  const GL = { '0': '111101101101111', '1': '010110010010111', '2': '111001111100111', '3': '111001111001111', '4': '101101111001001', '5': '111100111001111', '6': '111100111101111', '7': '111001010010010', '8': '111101111101111', '9': '111101111001111', '$': '011110111011110', '+': '000010111010000', ':': '000010000010000', ',': '000000000010100', '!': '010010010000010', 'A': '010101111101101', 'B': '110101110101110', 'D': '110101101101110', 'K': '101101110101101', 'N': '101111111101101', 'P': '110101110100100', 'I': '111010010010111', 'Z': '111001010100111', 'Y': '101101010010010', 'E': '111100110100111', 'O': '111101101101111', 'T': '111010010010010', 'H': '101101111101101', 'L': '100100100100111', 'F': '111100110100100', 'U': '101101101101111', 'R': '110101110101101', 'S': '011100010001110', 'C': '011100100100011', 'W': '101101111111101', 'M': '101111111101101', 'G': '011100101101011', 'V': '101101101101010', 'X': '101101010101101', 'J': '001001001101010', 'Q': '010101101110011', '/': '001001010100100', '-': '000000111000000', '.': '000000000000010', '%': '101001010100101', '>': '100010001010100', '<': '001010100010001', '*': '101010111010101', '#': '101111101111101', '?': '111001010000010', ' ': '000000000000000' };
  function pixText(str, x, y, size, fill, o) {
    o = o || {};
    const px = Math.max(2, Math.floor(size / 5 / 2) * 2), cw = 4 * px, wd = str.length * cw - px;
    let x0 = x; if (o.anchor === 'middle') x0 = x - wd / 2; else if (o.anchor === 'end') x0 = x - wd;
    const top = y - 5 * px;
    const draw = (col, dx, dy) => { let s = '<g fill="' + col + '">'; for (let i = 0; i < str.length; i++) { const g = GL[str[i].toUpperCase()] || GL[' ']; for (let k = 0; k < 15; k++) if (g[k] === '1') s += rect(x0 + i * cw + (k % 3) * px + dx, top + Math.floor(k / 3) * px + dy, px, px); } return s + '</g>'; };
    let s = '';
    if (o.stroke) [[px, 0], [-px, 0], [0, px], [0, -px], [px, px], [-px, px], [px, -px], [-px, -px]].forEach((d) => { s += draw(o.stroke, d[0], d[1]); });
    return s + draw(fill, 0, 0);
  }
  function svgText(str, x, y, size, fill, o) {
    o = o || {};
    return '<text x="' + f(x) + '" y="' + f(y) + '" font-family="' + FONT + '" font-size="' + size + '" font-weight="' + (o.weight || 800) + '" fill="' + fill + '" text-anchor="' + (o.anchor || 'start') + '"' + (o.stroke ? ' stroke="' + o.stroke + '" stroke-width="' + (o.sw || 3) + '" paint-order="stroke" stroke-linejoin="round"' : '') + (o.extra ? ' ' + o.extra : '') + '>' + str + '</text>';
  }

  /* ---------- styles ---------- */
  const STY = {};
  // A: Sunny poster. Flat vector, hard shapes, long flat shadows, cream + teal + orange.
  STY.a = {
    key: 'a', name: 'Sunny poster', round: 0, edgeW: 0, font: svgText, bar: 6,
    p: { ground: '#f1e1b8', walk: '#e8d29a', road: '#34466b', line: '#f6ead0', cross: '#f6ead0', rail: '#c9d3e8', sleeper: '#26375a', curb: '#24365a' },
    c: {
      bld: ['#1f8a8a', '#f26b38', '#f2b632', '#ee8fa0', '#3b5b9a'], roofItem: '#f6ead0', car: '#f2b632', carStripe: '#26375a', glass: '#26375a', tram: '#f6ead0', tramStripe: '#1f8a8a', tramGlass: '#26375a',
      bin: '#5aa7a0', hydrant: '#e8433a', booth: '#ee8fa0', bench: '#a5622f', crate: '#d9a05b', lamp: '#26375a', lampHead: '#f2b632', awn: ['#e8433a', '#f6ead0'], tree: ['#2b8a5a', '#4fb77a'], trunk: '#7a4a2a',
      star: '#f2b632', starS: '#f6ead0', pop: '#f26b38', popS: '#f6ead0', bill: '#4fb77a', billS: '#2b8a5a', coin: '#f2b632', fruit: ['#e8433a', '#f26b38', '#7fc15a'], sack: '#a5622f',
      person: { skin: '#f5c9a0', shirt: '#f26b38', shirt2: '#f6ead0', pants: '#26375a', cap: '#1f8a8a', bat: '#a5622f' }, npc: ['#ee8fa0', '#3b5b9a', '#f2b632'],
      hudFill: '#f6ead0', hudLine: '#26375a', hudText: '#26375a', hudSub: '#1f8a8a', bar: '#26375a22', barF: '#f26b38', pool: null,
    },
    col(base, n, kind) { const t = n ? n[0] * 0.7 - n[1] * 0.3 : 0; return kind === 'roof' ? base : mix(base, '#14234a', 0.3 - t * 0.1); },
    win() { return 'fill="' + (rnd() < 0.2 ? '#ffd45e' : '#fbf3dc') + '"'; },
    shVec: (z) => [z * 0.9, z * 0.5], shG: 'opacity=".22"', shF: 'fill="#14234a"',
    defs: '', ground() { return ''; }, overlay() { return ''; },
    pill(x, y, w, h) { return rect(x, y, w, h, 'rx="12" fill="' + this.c.hudFill + '" stroke="' + this.c.hudLine + '" stroke-width="3"'); },
    coinI(cx, cy, r) { return circ(cx, cy, r, 'fill="' + this.c.coin + '" stroke="' + this.c.hudLine + '" stroke-width="2.5"') + svgText('$', cx, cy + r * 0.38, r * 1.2, this.c.hudLine, { anchor: 'middle' }); },
    barI(x, y, w, h, pct) { return rect(x, y, w, h, 'rx="' + h / 2 + '" fill="' + this.c.bar + '"') + rect(x, y, w * pct, h, 'rx="' + h / 2 + '" fill="' + this.c.barF + '"'); },
    pop(str, x, y, size) { return svgText(str, x, y, size, this.c.pop, { anchor: 'middle', stroke: this.c.popS, sw: 5 }); },
    burst(cx, cy, r) { return poly(star(cx, cy, r, r * 0.55, 9, 0.2), 'fill="' + this.c.star + '" stroke="' + this.c.starS + '" stroke-width="3" stroke-linejoin="round"'); },
    tree(cx, cy, z) { const c = this.c.tree, P = CAM.P(cx, cy, z); return circ(P[0] + 1, P[1] + 3, 14, 'fill="' + c[0] + '"') + circ(P[0], P[1], 13, 'fill="' + c[1] + '"') + circ(P[0] - 4, P[1] - 4, 5, 'fill="#8fd49c"'); },
  };
  // B: Neon night. Dark city, glowing edges, wet road, beams.
  STY.b = {
    key: 'b', name: 'Neon night', round: 0, edgeW: 1.6, glowEdge: true, font: svgText, bar: 6,
    p: { ground: '#0b0e25', walk: '#171b3a', road: '#10142c', line: '#ffb02e', cross: '#8b93c9', rail: '#28e0ff', sleeper: '#1d2447', curb: '#1d2447' },
    c: {
      bld: ['#2a1a55', '#123a63', '#3b1650', '#0f4a56', '#2d1f6e'], edge: ['#ff3d9a', '#28e0ff', '#b6ff3d', '#ffb02e', '#ff3d9a'], roofItem: '#3a3f7a', car: '#ff3d9a', carStripe: '#28e0ff', glass: '#0a0c20', tram: '#232b66', tramStripe: '#28e0ff', tramGlass: '#28e0ff',
      bin: '#1f6f6a', hydrant: '#ff3d5a', booth: '#7a2fd0', bench: '#6a4a8a', crate: '#8a5a2a', lamp: '#3a3f7a', lampHead: '#ffd45e', awn: ['#ff3d9a', '#3a1450'], tree: ['#0e4a4a', '#16807a'], trunk: '#3a2a4a',
      star: '#ff3d9a', starS: '#ffffff', pop: '#b6ff3d', popS: '#0b0e25', bill: '#b6ff3d', billS: '#0b0e25', coin: '#ffb02e', fruit: ['#ff3d5a', '#ffb02e', '#b6ff3d'], sack: '#7a4a8a',
      person: { skin: '#f0b890', shirt: '#b6ff3d', shirt2: '#0b0e25', pants: '#2a1a55', cap: '#0b0e25', bat: '#ffb02e' }, npc: ['#28e0ff', '#ff3d9a', '#ffb02e'],
      hudFill: '#0b0e25cc', hudLine: '#28e0ff', hudText: '#ffffff', hudSub: '#28e0ff', bar: '#ffffff22', barF: '#ff3d9a', pool: '#ffb02e',
    },
    col(base, n, kind) { const t = n ? n[0] * 0.7 - n[1] * 0.3 : 0; return kind === 'roof' ? mix(base, '#ffffff', 0.06) : mix(base, '#02030c', 0.4 - t * 0.12); },
    win() { const r = rnd(); return r < 0.3 ? 'fill="#ffb02e"' : r < 0.45 ? 'fill="#28e0ff"' : r < 0.55 ? 'fill="#ff3d9a"' : 'fill="#1a1f45"'; },
    shVec: (z) => [z * 0.5, z * 0.4], shG: 'opacity=".5"', shF: 'fill="#000"',
    defs: '<filter id="glow" x="-60%" y="-60%" width="220%" height="220%"><feGaussianBlur stdDeviation="3" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter><filter id="blur" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="5"/></filter><radialGradient id="pool"><stop offset="0" stop-color="#ffb02e" stop-opacity=".5"/><stop offset="1" stop-color="#ffb02e" stop-opacity="0"/></radialGradient><radialGradient id="vig" cx=".5" cy=".5" r=".75"><stop offset=".55" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".6"/></radialGradient><linearGradient id="beam" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#fff6c0" stop-opacity=".55"/><stop offset="1" stop-color="#fff6c0" stop-opacity="0"/></linearGradient>',
    ground() {
      let s = '<g filter="url(#blur)">'; [[160, 20, 8, 300, '#ff3d9a'], [230, 40, 6, 260, '#28e0ff'], [180, 520, 10, 300, '#ffb02e'], [225, 560, 6, 200, '#ff3d9a'], [20, 436, 200, 6, '#28e0ff'], [270, 452, 200, 5, '#ff3d9a']].forEach((a) => { s += rect(a[0], a[1], a[2], a[3], 'fill="' + a[4] + '" opacity=".28"'); }); s += '</g>';
      s += circ(262, 366, 70, 'fill="url(#pool)"') + circ(126, 366, 50, 'fill="url(#pool)" opacity=".6"') + circ(262, 500, 46, 'fill="url(#pool)" opacity=".6"');
      for (let i = 0; i < 90; i++) { const x = rnd() * 390, y = rnd() * 840; s += line(x, y, x - 3, y + 12, 'stroke="#9fb0ff" stroke-width=".8" opacity=".18"'); }
      return s;
    },
    overlay() { return rect(0, 0, W, H, 'fill="url(#vig)"'); },
    pill(x, y, w, h) { return rect(x, y, w, h, 'rx="10" fill="' + this.c.hudFill + '" stroke="' + this.c.hudLine + '" stroke-width="2" filter="url(#glow)"'); },
    coinI(cx, cy, r) { return circ(cx, cy, r, 'fill="none" stroke="' + this.c.coin + '" stroke-width="3" filter="url(#glow)"') + svgText('$', cx, cy + r * 0.38, r * 1.2, this.c.coin, { anchor: 'middle' }); },
    barI(x, y, w, h, pct) { return rect(x, y, w, h, 'rx="' + h / 2 + '" fill="' + this.c.bar + '"') + rect(x, y, w * pct, h, 'rx="' + h / 2 + '" fill="' + this.c.barF + '" filter="url(#glow)"'); },
    pop(str, x, y, size) { return svgText(str, x, y, size, this.c.pop, { anchor: 'middle', stroke: this.c.popS, sw: 4, extra: 'filter="url(#glow)"' }); },
    burst(cx, cy, r) { return poly(star(cx, cy, r, r * 0.55, 9, 0.2), 'fill="' + this.c.star + '" stroke="#fff" stroke-width="2" stroke-linejoin="round" filter="url(#glow)"'); },
    tree(cx, cy, z) { const c = this.c.tree, P = CAM.P(cx, cy, z); return circ(P[0], P[1], 14, 'fill="' + c[0] + '"') + circ(P[0] - 2, P[1] - 3, 10, 'fill="' + c[1] + '" opacity=".8"') + circ(P[0] + 5, P[1] + 4, 3, 'fill="#ff3d9a" filter="url(#glow)"') + circ(P[0] - 6, P[1] + 2, 3, 'fill="#28e0ff" filter="url(#glow)"'); },
  };
  // C: Pixel grit. Low resolution, dark outlines, dither shadows, grimy palette.
  STY.c = {
    key: 'c', name: 'Pixel grit', round: 0, edgeW: 0, ol: 'stroke="#1a1420" stroke-width="1" stroke-linejoin="round"', font: pixText, bar: 6, pixel: true,
    p: { ground: '#807d70', walk: '#9a9686', road: '#3b3e4a', line: '#d8c15a', cross: '#cfcab8', rail: '#a8acb8', sleeper: '#2a2c36', curb: '#1a1420' },
    c: {
      bld: ['#a8503c', '#7a3a30', '#5a6b3f', '#4a5d78', '#b88a3c'], roofItem: '#8a8e98', car: '#d8472f', carStripe: '#e8dca0', glass: '#2a2c3a', tram: '#c9b13d', tramStripe: '#3a5a8a', tramGlass: '#2a3a5a',
      bin: '#6a7a6a', hydrant: '#d8472f', booth: '#3a5a8a', bench: '#8a5a30', crate: '#b88a3c', lamp: '#3a3a48', lampHead: '#e8dca0', awn: ['#d8472f', '#e8dca0'], tree: ['#2f5a3a', '#4a8a4a'], trunk: '#5a3a28',
      star: '#e8c83a', starS: '#fff2a0', pop: '#fff2a0', popS: '#1a1420', bill: '#6ab04a', billS: '#1a1420', coin: '#e8c83a', fruit: ['#d8472f', '#e88a2a', '#6ab04a'], sack: '#8a5a30',
      person: { skin: '#e8c07a', shirt: '#3e8ed0', shirt2: '#e8e0c8', pants: '#2a2c3a', cap: '#d8472f', bat: '#8a5a30' }, npc: ['#6ab04a', '#e88a2a', '#9a5ac8'],
      hudFill: '#3b4052', hudLine: '#1a1420', hudText: '#fff2a0', hudSub: '#a8acb8', bar: '#1a1420', barF: '#6ab04a', pool: null,
    },
    col(base, n, kind) { const t = n ? n[0] * 0.7 - n[1] * 0.3 : 0; return kind === 'roof' ? base : mix(base, '#000000', t > 0.3 ? 0.18 : t < -0.3 ? 0.42 : 0.3); },
    win() { return 'fill="' + (rnd() < 0.25 ? '#e8d88a' : '#262838') + '"'; },
    shVec: (z) => [z * 0.5, z * 0.4], shG: '', shF: 'fill="url(#dith)" stroke="none"',
    defs: '<pattern id="dith" width="4" height="4" patternUnits="userSpaceOnUse"><rect width="2" height="2" fill="#14101c"/><rect x="2" y="2" width="2" height="2" fill="#14101c"/></pattern>',
    ground() {
      let s = ''; for (let i = 0; i < 260; i++) { const x = Math.floor(rnd() * 195) * 2, y = Math.floor(rnd() * 422) * 2, k = rnd(); s += rect(x, y, 2, 2, 'fill="' + (k < 0.5 ? '#4a4e5c' : k < 0.8 ? '#2e303a' : '#8a8e5c') + '" opacity=".55"'); }
      s += poly([[198, 380], [206, 386], [204, 394], [212, 400]], 'fill="none" stroke="#1a1420" stroke-width="2" opacity=".5"');
      s += poly([[40, 560], [48, 566], [46, 574]], 'fill="none" stroke="#1a1420" stroke-width="2" opacity=".5"');
      return s;
    },
    overlay() { return ''; },
    pill(x, y, w, h) { return rect(x, y, w, h, 'fill="#1a1420"') + rect(x + 2, y + 2, w - 4, h - 4, 'fill="#5a6078"') + rect(x + 4, y + 4, w - 8, h - 8, 'fill="' + this.c.hudFill + '"'); },
    coinI(cx, cy, r) { return circ(cx, cy, r, 'fill="#1a1420"') + circ(cx, cy, r - 2, 'fill="' + this.c.coin + '"') + rect(cx - 2, cy - 4, 4, 8, 'fill="#1a1420"'); },
    barI(x, y, w, h, pct) { return rect(x, y, w, h, 'fill="' + this.c.bar + '"') + rect(x + 2, y + 2, (w - 4) * pct, h - 4, 'fill="' + this.c.barF + '"'); },
    pop(str, x, y, size) { return pixText(str, x, y, size, this.c.pop, { anchor: 'middle', stroke: this.c.popS }); },
    burst(cx, cy, r) { return poly(star(cx, cy, r, r * 0.55, 8, 0.2), 'fill="' + this.c.star + '" stroke="#1a1420" stroke-width="2" stroke-linejoin="miter"'); },
    tree(cx, cy, z) { const c = this.c.tree, P = CAM.P(cx, cy, z), o = 'stroke="#1a1420" stroke-width="1"'; return circ(P[0], P[1], 13, 'fill="' + c[0] + '" ' + o) + circ(P[0] - 3, P[1] - 3, 9, 'fill="' + c[1] + '"') + rect(P[0] - 6, P[1] - 7, 4, 4, 'fill="#7ab05a"'); },
  };
  // D: Toy diorama. Pastel plastic bricks, studs, soft shadows, haze.
  STY.d = {
    key: 'd', name: 'Toy diorama', round: 6, edgeW: 0, font: svgText, bar: 8, studs: true,
    p: { ground: '#f7efe3', walk: '#efe2cc', road: '#9aa6c4', line: '#ffffff', cross: '#ffffff', rail: '#6f7ba0', sleeper: '#7e89ac', curb: '#8792b4' },
    c: {
      bld: ['#8fd6b8', '#ffb38a', '#b9a6f0', '#ffe08a', '#8cc8f2'], roofItem: '#ffffff', car: '#ff7a8a', carStripe: '#ffffff', glass: '#5a6a9a', tram: '#ffd966', tramStripe: '#ff7a8a', tramGlass: '#5a6a9a',
      bin: '#8fd6b8', hydrant: '#ff7a8a', booth: '#b9a6f0', bench: '#d9a06a', crate: '#f5c07a', lamp: '#8792b4', lampHead: '#fff2b0', awn: ['#ff7a8a', '#ffffff'], tree: ['#7ccf9a', '#a8e6b8'], trunk: '#c08a60',
      star: '#ffe066', starS: '#ffffff', pop: '#ff7a8a', popS: '#ffffff', bill: '#8fd6b8', billS: '#4aa882', coin: '#ffd23f', fruit: ['#ff7a8a', '#ffb38a', '#a8e66a'], sack: '#d9a06a',
      person: { skin: '#ffd9b8', shirt: '#6aa8ff', shirt2: '#ffffff', pants: '#5a6a9a', cap: '#ff7a8a', bat: '#d9a06a' }, npc: ['#ffb38a', '#b9a6f0', '#8fd6b8'],
      hudFill: '#ffffff', hudLine: '#d7cdb8', hudText: '#5a5a7a', hudSub: '#9a8fb0', bar: '#e6dccb', barF: '#ff7a8a', pool: null,
    },
    col(base, n, kind) { const t = n ? n[0] * 0.7 - n[1] * 0.3 : 0; return kind === 'roof' ? mix(base, '#ffffff', 0.14) : mix(base, '#5a4a7a', 0.2 - t * 0.07); },
    win() { return 'fill="#fffbe6" fill-opacity=".92"'; },
    shVec: (z) => [z * 0.35, z * 0.5], shG: 'opacity=".28" filter="url(#blur)"', shF: 'fill="#6a5a8a"',
    defs: '<filter id="blur" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="3.2"/></filter><linearGradient id="hz" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff6ea" stop-opacity=".95"/><stop offset="1" stop-color="#fff6ea" stop-opacity="0"/></linearGradient><linearGradient id="hz2" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#fff6ea" stop-opacity=".95"/><stop offset="1" stop-color="#fff6ea" stop-opacity="0"/></linearGradient>',
    ground() { return ''; },
    overlay() { return rect(0, 0, W, 130, 'fill="url(#hz)"') + rect(0, H - 150, W, 150, 'fill="url(#hz2)"'); },
    pill(x, y, w, h) { return rect(x, y + 4, w, h, 'rx="19" fill="#d7cdb8"') + rect(x, y, w, h, 'rx="19" fill="#ffffff"'); },
    coinI(cx, cy, r) { return circ(cx, cy + 1.5, r, 'fill="#e0a800"') + circ(cx, cy, r, 'fill="' + this.c.coin + '"') + circ(cx - r * 0.3, cy - r * 0.3, r * 0.28, 'fill="#fff6c0"') + svgText('$', cx, cy + r * 0.38, r * 1.1, '#b07a00', { anchor: 'middle' }); },
    barI(x, y, w, h, pct) { return rect(x, y, w, h, 'rx="' + h / 2 + '" fill="' + this.c.bar + '"') + rect(x, y, w * pct, h, 'rx="' + h / 2 + '" fill="' + this.c.barF + '"'); },
    pop(str, x, y, size) { return svgText(str, x, y, size, this.c.pop, { anchor: 'middle', stroke: this.c.popS, sw: 6 }); },
    burst(cx, cy, r) { return poly(star(cx, cy, r, r * 0.6, 9, 0.2), 'fill="' + this.c.star + '" stroke="#fff" stroke-width="4" stroke-linejoin="round"'); },
    tree(cx, cy, z) { const c = this.c.tree, P = CAM.P(cx, cy, z); return circ(P[0] + 1, P[1] + 4, 13, 'fill="#5ab882"') + circ(P[0], P[1], 13, 'fill="' + c[0] + '"') + circ(P[0] - 3, P[1] - 3, 7, 'fill="' + c[1] + '"'); },
  };

  /* ---------- grittier pixel variants (C1 to C3), built on C ---------- */
  function grit(key, name, o) {
    const b = STY.c, s = Object.assign({}, b, o, { key, name, grit: true });
    s.p = Object.assign({}, b.p, o.p); s.c = Object.assign({}, b.c, o.c);
    s.ol = 'stroke="#07050a" stroke-width="2" stroke-linejoin="round"';
    s.defs = b.defs + '<radialGradient id="gv" cx=".5" cy=".5" r=".72"><stop offset=".5" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity="' + (o.vig || 0.6) + '"/></radialGradient><radialGradient id="sod"><stop offset="0" stop-color="#ffb040" stop-opacity=".5"/><stop offset="1" stop-color="#ffb040" stop-opacity="0"/></radialGradient>';
    s.shF = 'fill="#07050a"';
    s.ground = function () {
      const G = this.gr, R = (a, b2) => a + rnd() * (b2 - a), P = this.p; let s2 = '';
      const road = () => (rnd() < 0.5 ? [R(139, 251), R(-100, 960)] : [R(-320, 720), R(376, 488)]);
      // pavement patches
      for (let i = 0; i < 9; i++) { const q = road(), w = 2 * Math.round(R(8, 14)), h = 2 * Math.round(R(5, 9)); s2 += rect(Math.round(q[0] / 2) * 2, Math.round(q[1] / 2) * 2, w, h, 'fill="' + G.patch + '" stroke="#07050a" stroke-width="2" opacity=".9"'); }
      // speckle
      for (let i = 0; i < 1500; i++) { const x = Math.floor(R(-320, 720) / 2) * 2, y = Math.floor(R(-100, 960) / 2) * 2, k = rnd(); s2 += rect(x, y, 2, 2, 'fill="' + (k < 0.5 ? G.sp[0] : k < 0.85 ? G.sp[1] : G.sp[2]) + '" opacity=".6"'); }
      // oil and stains on the road, dark and wide
      for (let i = 0; i < 26; i++) { const q = road(); s2 += ell(q[0], q[1], R(7, 26), R(4, 11), 'fill="' + (rnd() < 0.7 ? '#050408' : G.stain) + '" opacity="' + R(0.3, 0.5).toFixed(2) + '"'); }
      // stains on the pavement
      for (let i = 0; i < 26; i++) { const sw = rnd() < 0.5, q = sw ? [R(121, 135), R(-100, 960)] : [R(-320, 720), R(358, 372)]; s2 += ell(q[0], q[1], R(3, 9), R(2, 5), 'fill="' + (rnd() < 0.5 ? '#14101a' : G.stain) + '" opacity=".4"'); }
      // cracks with branches
      for (let i = 0; i < 24; i++) {
        let q = road(), pts = [q.slice()]; for (let k = 0; k < 6; k++) { q = [q[0] + R(-10, 10), q[1] + R(-4, 12) * (rnd() < 0.5 ? 1 : -1)]; pts.push(q.slice()); }
        s2 += '<polyline points="' + PT(pts) + '" fill="none" stroke="#050408" stroke-width="2" opacity=".85" stroke-linejoin="miter"/>';
        const m = pts[3]; s2 += '<polyline points="' + PT([m, [m[0] + R(-10, 10), m[1] + R(6, 12)], [m[0] + R(-14, 14), m[1] + R(12, 22)]]) + '" fill="none" stroke="#050408" stroke-width="2" opacity=".7"/>';
      }
      // drains and a manhole
      [[140, 394], [250, 468], [142, 560], [248, 300]].forEach((q) => { s2 += rect(q[0], q[1], 8, 12, 'fill="#07050a" opacity=".9"') + [0, 3, 6].map((d) => rect(q[0] + 1 + d, q[1] + 1, 1, 10, 'fill="' + P.road + '"')).join(''); });
      s2 += circ(196, 640, 9, 'fill="#14101a" stroke="#07050a" stroke-width="2"') + line(188, 640, 204, 640, 'stroke="#07050a" stroke-width="2"') + line(196, 632, 196, 648, 'stroke="#07050a" stroke-width="2"');
      // litter on the pavement and in the gutters
      for (let i = 0; i < 90; i++) {
        const q = rnd() < 0.5 ? [R(121, 135) + (rnd() < 0.5 ? 135 : 0), R(-100, 960)] : [R(-320, 720), R(358, 372) + (rnd() < 0.5 ? 120 : 0)], k = rnd(), x = Math.round(q[0] / 2) * 2, y = Math.round(q[1] / 2) * 2;
        if (k < 0.3) s2 += rect(x, y, 6, 4, 'fill="#d8d0b0" stroke="#07050a" stroke-width="1"') + rect(x + 1, y + 1, 4, 1, 'fill="#5a5a60"');
        else if (k < 0.55) s2 += rect(x, y, 2, 4, 'fill="' + (rnd() < 0.5 ? '#d8472f' : '#3e8ed0') + '"');
        else if (k < 0.8) s2 += rect(x, y, 4, 2, 'fill="' + G.lit[Math.floor(rnd() * G.lit.length)] + '"');
        else s2 += rect(x, y, 4, 4, 'fill="#7a5a30" stroke="#07050a" stroke-width="1"');
      }
      // a tyre, a tipped crate, a fallen bin lid
      s2 += circ(236, 340, 6, 'fill="#0c0a10" stroke="#3a3640" stroke-width="2"') + circ(236, 340, 2, 'fill="' + P.walk + '"') + rect(130, 508, 10, 8, 'fill="#7a5a30" stroke="#07050a" stroke-width="2"');
      // tags and bills on the pavement
      G.tags.forEach((t) => { s2 += '<polyline points="' + PT(t.p) + '" fill="none" stroke="' + t.c + '" stroke-width="3" stroke-linejoin="miter" opacity=".9"/>'; });
      return s2;
    };
    s.overlay = function (vb) {
      const G = this.gr; let s2 = '';
      if (G.tint) s2 += rect(vb[0], vb[1], vb[2], vb[3], 'fill="' + G.tint[0] + '" opacity="' + G.tint[1] + '"');
      if (G.pool) G.pool.forEach((q) => { s2 += circ(q[0], q[1], q[2], 'fill="url(#sod)"'); });
      const nz = this.nz || 2;
      for (let i = 0; i < 700; i++) { const x = Math.floor((vb[0] + rnd() * vb[2]) / nz) * nz, y = Math.floor((vb[1] + rnd() * vb[3]) / nz) * nz; s2 += rect(x, y, nz, nz, 'fill="' + (rnd() < 0.8 ? '#000' : '#fff') + '" opacity="' + (rnd() < 0.8 ? 0.2 : 0.07) + '"'); }
      return s2 + rect(vb[0], vb[1], vb[2], vb[3], 'fill="url(#gv)"');
    };
    STY[key] = s;
  }
  grit('c1', 'Soot and rust', {
    gr: { patch: '#2c2b33', sp: ['#34323a', '#0a0810', '#6a5a38'], stain: '#4a2a14', lit: ['#c8b878', '#8a8a80', '#6ab04a'], tags: [{ c: '#d8472f', p: [[150, 362], [158, 368], [166, 360], [176, 368]] }] },
    p: { ground: '#4e463c', walk: '#5f574a', road: '#202026', line: '#a89238', cross: '#9a9283', rail: '#8a8070', sleeper: '#16141a', curb: '#07050a' },
    c: { bld: ['#6e3326', '#3e2422', '#3f4628', '#2f3a4a', '#74572a'], roofItem: '#62626a', car: '#a83322', carStripe: '#c8b878', glass: '#17171f', tram: '#a08a30', tramStripe: '#2e4668', tramGlass: '#17202e', bin: '#4a5a4a', hydrant: '#b83222', booth: '#2e4668', bench: '#6a4426', crate: '#8a6a30', lamp: '#2a2a34', lampHead: '#d8c880', awn: ['#a83322', '#c8c0a0'], tree: ['#1c3222', '#2c4a2c'], trunk: '#3a2418', hudFill: '#2a2830', hudSub: '#9a9aa0', hudText: '#ffe890', barF: '#b83222' },
    col(base, n, kind) { const t = n ? n[0] * 0.7 - n[1] * 0.3 : 0; return kind === 'roof' ? mix(base, '#000000', 0.12) : mix(base, '#000000', t > 0.3 ? 0.3 : t < -0.3 ? 0.6 : 0.45); },
    win() { return 'fill="' + (rnd() < 0.18 ? '#d8b860' : '#14141c') + '"'; },
    shVec: (z) => [z * 0.8, z * 0.6], shG: 'opacity=".78"', vig: 0.55,
  });
  grit('c2', 'Sodium dusk', {
    gr: { patch: '#2c2634', sp: ['#3a3040', '#0a0810', '#8a5a30'], stain: '#3a1a34', lit: ['#e8b858', '#9a8a90', '#c85a40'], tint: ['#3a1050', 0.26], pool: [[262, 364, 80], [128, 360, 50], [236, 500, 56]], tags: [{ c: '#e8a030', p: [[270, 440], [278, 432], [284, 442], [294, 434]] }] },
    p: { ground: '#463c48', walk: '#584c58', road: '#241e2e', line: '#d8a040', cross: '#b0a496', rail: '#8a7e90', sleeper: '#16121e', curb: '#07050a' },
    c: { bld: ['#6a2f40', '#352848', '#4a3c30', '#2a3a52', '#7a4a2c'], roofItem: '#5c5668', car: '#c24424', carStripe: '#e8c878', glass: '#14101c', tram: '#c09838', tramStripe: '#3a3a78', tramGlass: '#1a1a38', bin: '#425248', hydrant: '#c03a28', booth: '#3a3a78', bench: '#684026', crate: '#8a6030', lamp: '#2a2434', lampHead: '#ffc860', awn: ['#c24424', '#d8c8a0'], tree: ['#1c2c2a', '#2c4638'], trunk: '#38221a', hudFill: '#2a2234', hudSub: '#b09ab8', hudText: '#ffd070', barF: '#e8902a' },
    col(base, n, kind) { const t = n ? n[0] * 0.7 - n[1] * 0.3 : 0; return kind === 'roof' ? mix(base, '#1a0830', 0.18) : mix(base, '#10041c', t > 0.3 ? 0.36 : t < -0.3 ? 0.66 : 0.52); },
    win() { return 'fill="' + (rnd() < 0.5 ? '#f0b448' : '#161220') + '"'; },
    shVec: (z) => [z * 1.15, z * 0.5], shG: 'opacity=".85"', vig: 0.7,
  });
  grit('c3', 'Concrete bleach', {
    gr: { patch: '#5a5c62', sp: ['#9a9688', '#3a3a3e', '#b0a888'], stain: '#6a5a40', lit: ['#e8e0c0', '#c8c0b0', '#d8472f'], tint: ['#d8d0a8', 0.1], tags: [{ c: '#3e8ed0', p: [[150, 362], [156, 370], [164, 360], [170, 370], [178, 362]] }, { c: '#d8472f', p: [[200, 362], [210, 366], [204, 372], [216, 370]] }, { c: '#6ab04a', p: [[268, 530], [276, 522], [280, 534], [290, 524]] }] },
    p: { ground: '#8a8678', walk: '#a39f8f', road: '#4a4c52', line: '#d8d0a0', cross: '#dcd8c8', rail: '#b8b6aa', sleeper: '#2a2a30', curb: '#07050a' },
    c: { bld: ['#8a6a5a', '#65705f', '#566678', '#9a8a62', '#7a5654'], roofItem: '#9a9a9a', car: '#cc4430', carStripe: '#e8e0c0', glass: '#1c2028', tram: '#d8c068', tramStripe: '#3a5a8a', tramGlass: '#26303e', bin: '#6a7a68', hydrant: '#cc4430', booth: '#3a5a8a', bench: '#8a5a30', crate: '#b08a48', lamp: '#3a3a42', lampHead: '#f0e8b0', awn: ['#cc4430', '#e8e0c8'], tree: ['#3a5a38', '#58804a'], trunk: '#4a3020', hudFill: '#3e3e46', hudSub: '#b4b4bc', hudText: '#fff0a0', barF: '#6ab04a' },
    col(base, n, kind) { const t = n ? n[0] * 0.7 - n[1] * 0.3 : 0; return kind === 'roof' ? mix(base, '#ffffff', 0.04) : mix(base, '#000000', t > 0.3 ? 0.22 : t < -0.3 ? 0.5 : 0.36); },
    win() { return 'fill="' + (rnd() < 0.15 ? '#e8e0a0' : '#20242c') + '"'; },
    shVec: (z) => [z * 0.5, z * 0.7], shG: 'opacity=".9"', vig: 0.45,
  });
  Object.keys(STY).forEach((k) => { if (STY[k].gr) STY[k].grit = STY[k].gr; });

  /* ---------- drawing primitives (use the global S and CAM) ---------- */
  const N4 = [[0, -1], [1, 0], [0, 1], [-1, 0]];
  function fa(c, r, edge) {
    let a = 'fill="' + c + '"';
    if (r > 0) a += ' stroke="' + c + '" stroke-width="' + 2 * r + '" stroke-linejoin="round"';
    else if (edge) a += ' stroke="' + edge + '" stroke-width="' + S.edgeW + '" stroke-linejoin="round"';
    else if (S.ol) a += ' ' + S.ol;
    return a;
  }
  function shPoly(x, y, w, h, z) {
    const v = S.shVec(z), c = [[x, y], [x + w, y], [x + w, y + h], [x, y + h]], A = c.map((p) => CAM.P(p[0], p[1], 0)), B = c.map((p) => CAM.P(p[0] + v[0], p[1] + v[1], 0));
    let s = '<g ' + S.shG + '>' + poly(A, S.shF) + poly(B, S.shF);
    for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; s += poly([A[i], A[j], B[j], B[i]], S.shF); }
    return s + '</g>';
  }
  function shCyl(cx, cy, r, z) {
    const v = S.shVec(z), A = CAM.P(cx, cy, 0), B = CAM.P(cx + v[0], cy + v[1], 0), rx = r * CAM.er[0], ry = r * CAM.er[1];
    const dx = B[0] - A[0], dy = B[1] - A[1], L = Math.hypot(dx, dy) || 1, px = (-dy / L) * ry, py = (dx / L) * ry;
    return '<g ' + S.shG + '>' + ell(A[0], A[1], rx, ry, S.shF) + ell(B[0], B[1], rx, ry, S.shF) + poly([[A[0] + px, A[1] + py], [A[0] - px, A[1] - py], [B[0] - px, B[1] - py], [B[0] + px, B[1] + py]], S.shF) + '</g>';
  }
  function wins(B0, B1, T0, T1, wn) {
    if (Math.hypot(T0[0] - B0[0], T0[1] - B0[1]) < 7) return '';
    const len = Math.hypot(B1[0] - B0[0], B1[1] - B0[1]), cols = Math.max(1, Math.floor(len / wn.cw)), rows = Math.max(1, wn.rows || 1);
    const pt = (u, v) => { const bx = B0[0] + (B1[0] - B0[0]) * u, by = B0[1] + (B1[1] - B0[1]) * u, tx = T0[0] + (T1[0] - T0[0]) * u, ty = T0[1] + (T1[1] - T0[1]) * u; return [bx + (tx - bx) * v, by + (ty - by) * v]; };
    let s = '';
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) { const u0 = (c + 0.2) / cols, u1 = (c + 0.8) / cols, v0 = (r + 0.22) / rows, v1 = (r + 0.78) / rows; s += poly([pt(u0, v0), pt(u1, v0), pt(u1, v1), pt(u0, v1)], wn.attr || S.win()); }
    return s;
  }
  // box: footprint x,y,w,h from height z0 to z1. o: roof, wall, win{cw,rows,attr}, edge, deco(rp), lc, r, noShadow
  function BX(x, y, w, h, z0, z1, o) {
    o = o || {};
    const lc = o.lc || [x + w / 2, y + h / 2], r = o.r !== undefined ? o.r : S.round;
    const X = x + r, Y = y + r, Wd = w - 2 * r, Hd = h - 2 * r, pc = [[X, Y], [X + Wd, Y], [X + Wd, Y + Hd], [X, Y + Hd]];
    const B = pc.map((p) => CAM.P(p[0], p[1], z0, lc)), T = pc.map((p) => CAM.P(p[0], p[1], z1, lc));
    let s = '';
    if (!z0 && !o.noShadow) s += shPoly(X, Y, Wd, Hd, z1);
    const roof = o.roof || '#888', wall = o.wall || roof;
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4, cr = (B[j][0] - B[i][0]) * (T[j][1] - B[j][1]) - (B[j][1] - B[i][1]) * (T[j][0] - B[j][0]);
      if (cr <= 0.5) continue;
      s += poly([B[i], B[j], T[j], T[i]], fa(S.col(wall, N4[i], 'wall', o), r));
      if (o.win) s += wins(B[i], B[j], T[i], T[j], o.win);
    }
    s += poly(T, fa(S.col(roof, null, 'roof', o), r, o.edge));
    if (o.edge && S.glowEdge) s += poly(T, 'fill="none" stroke="' + o.edge + '" stroke-width="4" opacity=".5" filter="url(#glow)"');
    const rp = (px, py) => CAM.P(px, py, z1, lc);
    if (o.deco) s += o.deco(rp);
    return s;
  }
  const RR = (x, y, w, h, z, lc, at) => poly([CAM.P(x, y, z, lc), CAM.P(x + w, y, z, lc), CAM.P(x + w, y + h, z, lc), CAM.P(x, y + h, z, lc)], at);
  function CY(cx, cy, r, z0, z1, o) {
    o = o || {};
    const a = CAM.P(cx, cy, z0), b = CAM.P(cx, cy, z1), rx = r * CAM.er[0], ry = r * CAM.er[1];
    const wc = fa(S.col(o.wall || o.roof, [0, 1], 'wall', o), 0), rc = fa(S.col(o.roof, null, 'roof', o), 0);
    let s = z0 ? '' : shCyl(cx, cy, r, z1);
    const dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy) || 1, px = (-dy / L) * rx, py = (dx / L) * rx;
    s += ell(a[0], a[1], rx, ry, wc) + poly([[a[0] + px, a[1] + py], [a[0] - px, a[1] - py], [b[0] - px, b[1] - py], [b[0] + px, b[1] + py]], wc) + ell(b[0], b[1], rx, ry, rc);
    return s;
  }
  const add = (k, s) => ITEMS.push([k, s]);
  const DK = (x, y) => CAM.dk(x, y);

  /* ---------- people ---------- */
  // person(cx,cy,o): cartoon figure. o.col overrides colours, o.bat, o.sack, o.pose 'stand'|'run'|'down'|'air', o.flip
  function person(cx, cy, o) {
    o = o || {};
    const c = Object.assign({}, S.c.person, o.col || {}), ol = S.ol ? ' ' + S.ol : '';
    const g = CAM.P(cx, cy, 0), t = CAM.P(cx, cy, 9), h = CAM.P(cx, cy, 19);
    const run = o.pose === 'run', air = o.pose === 'air', down = o.pose === 'down';
    let s = '';
    const lift = air ? 14 : 0;
    s += shCyl(cx, cy, 7, down ? 10 : 20);
    const gx = g[0], gy = g[1] - lift;
    let body = '';
    if (down) {
      // lying on the road, seen from above: long body, head at the left
      body += ell(gx + 7, gy - 2, 13, 6, 'fill="' + c.pants + '"' + ol) + ell(gx + 1, gy - 3, 9, 7, 'fill="' + c.shirt + '"' + ol);
      body += ell(gx - 5, gy + 6, 6, 2.6, 'fill="' + c.skin + '"' + ol) + ell(gx - 3, gy - 12, 6, 2.6, 'fill="' + c.skin + '"' + ol);
      body += circ(gx - 12, gy - 3, 6.4, 'fill="' + c.skin + '"' + ol) + circ(gx - 10.5, gy - 4.2, 5.6, 'fill="' + c.cap + '"' + ol);
    } else {
      body += ell(gx - 3.5, gy + (run ? 5 : 3), 2.8, 3.8, 'fill="' + c.pants + '"' + ol) + ell(gx + 3.5, gy + (run ? -1 : 3), 2.8, 3.8, 'fill="' + c.pants + '"' + ol);
      body += ell(t[0], t[1] - lift, 8.2, 6.4, 'fill="' + c.shirt + '"' + ol);
      if (c.shirt2 && !o.plain) [-3, 1.2].forEach((dy) => { const hw = 8 * Math.sqrt(1 - (dy / 6.4) * (dy / 6.4)) - 1; body += rect(t[0] - hw, t[1] - lift + dy - 0.6, hw * 2, 1.8, 'fill="' + c.shirt2 + '" opacity=".9"'); });
      if (o.sack) body = circ(t[0] + 8, t[1] - lift + 1, 5.6, 'fill="' + S.c.sack + '"' + ol) + svgText('$', t[0] + 8, t[1] - lift + 4, 8, '#f6ead0', { anchor: 'middle' }) .replace(/^/, '') + body;
      if (o.bat) {
        const hx = gx - 13, hy = t[1] - lift - 2;
        body += line(t[0] - 4, t[1] - lift - 2, hx, hy, 'stroke="' + c.skin + '" stroke-width="3.6" stroke-linecap="round"');
        if (S.ol) body += line(hx, hy, hx - 29, hy - 7, 'stroke="#1a1420" stroke-width="7" stroke-linecap="round"');
        body += line(hx, hy, hx - 29, hy - 7, 'stroke="' + c.bat + '" stroke-width="4.6" stroke-linecap="round"') + line(hx - 22, hy - 5.2, hx - 30, hy - 7.2, 'stroke="' + mix(c.bat, '#000000', 0.15) + '" stroke-width="7" stroke-linecap="round"');
      } else if (air) {
        body += line(t[0] - 6, t[1] - lift - 2, gx - 15, t[1] - lift - 12, 'stroke="' + c.skin + '" stroke-width="3.4" stroke-linecap="round"') + line(t[0] + 6, t[1] - lift - 2, gx + 15, t[1] - lift - 12, 'stroke="' + c.skin + '" stroke-width="3.4" stroke-linecap="round"');
      } else {
        body += line(t[0] - 5, t[1] - lift, gx - 8, t[1] - lift + (run ? 6 : 4), 'stroke="' + c.skin + '" stroke-width="3.2" stroke-linecap="round"') + line(t[0] + 5, t[1] - lift, gx + 8, t[1] - lift + (run ? -5 : 4), 'stroke="' + c.skin + '" stroke-width="3.2" stroke-linecap="round"');
      }
      body += circ(h[0], h[1] - lift, 6.6, 'fill="' + c.skin + '"' + ol) + circ(h[0] + 1.4, h[1] - lift - 0.4, 5.9, 'fill="' + c.cap + '"' + ol) + ell(h[0] - 6.4, h[1] - lift, 3.2, 4.2, 'fill="' + mix(c.cap, '#000000', 0.18) + '"' + ol);
    }
    if (o.flip) { body = '<g transform="translate(' + f(2 * g[0]) + ' 0) scale(-1 1)">' + body + '</g>'; }
    const k = o.sc || 1;
    s += k === 1 ? body : '<g transform="translate(' + f(g[0] * (1 - k)) + ' ' + f(g[1] * (1 - k)) + ') scale(' + k + ')">' + body + '</g>';
    return s;
  }
  const dizzy = (x, y, n, col, colS) => { let s = ''; for (let i = 0; i < n; i++) { const a = (Math.PI * 2 * i) / n; s += poly(star(x + Math.cos(a) * 12, y + Math.sin(a) * 4.5, 4.4, 1.9, 5, a), 'fill="' + col + '" stroke="' + colS + '" stroke-width="1" stroke-linejoin="round"'); } return s; };

  /* ---------- the scene ---------- */
  const BL = [
    // x, y, w, h, z, colour, items
    [14, 112, 94, 226, 44, 0, 'bank'], [282, 100, 94, 150, 30, 1, 'pizza'], [282, 262, 94, 76, 18, 2, 'awn'], [14, 566, 94, 134, 26, 3, 'ac'], [14, 712, 94, 112, 36, 4, 'ac2'], [282, 526, 94, 250, 34, 0, 'hotel'],
    [-150, 120, 94, 220, 36, 2, ''], [-150, 566, 94, 240, 30, 1, ''], [-270, 300, 94, 300, 40, 4, ''], [420, 80, 94, 260, 34, 3, ''], [420, 526, 94, 230, 38, 2, ''], [540, 300, 94, 300, 30, 0, ''],
  ];
  function building(b, idx) {
    const [x, y, w, h, z, ci, kind] = b, col = S.c.bld[ci], lc = [x + w / 2, y + h / 2];
    const sign = (rp, str, sz, col2, dy) => { const p = rp(x + w / 2, y + h / 2 + (dy || 0)); return S.font(str, p[0], p[1] + sz * 0.36, sz, col2, { anchor: 'middle', extra: S.glowEdge ? 'filter="url(#glow)"' : '' }); };
    const ri = (rx, ry, rw, rh, rz, c2) => BX(x + rx, y + ry, rw, rh, z, z + rz, { lc, roof: c2 || S.c.roofItem, noShadow: true });
    const o = {
      roof: col, edge: S.c.edge ? S.c.edge[ci] : null, win: { cw: 17, rows: Math.max(1, Math.round(z / 13)) }, lc,
      deco(rp) {
        let s = '';
        if (S.studs) { for (let px = x + 12; px < x + w - 6; px += 14) for (let py = y + 12; py < y + h - 6; py += 14) { const p = rp(px, py), rc = S.col(col, null, 'roof'); s += circ(p[0] + 0.8, p[1] + 1.4, 4.4, 'fill="' + mix(rc, '#5a4a7a', 0.2) + '"') + circ(p[0], p[1], 4.4, 'fill="' + mix(rc, '#ffffff', 0.28) + '"'); } }
        const sc = S.c.pop === undefined ? '#fff' : '#fff';
        if (S.grit) { for (let i = 0; i < 9; i++) { const p = rp(x + 4 + rnd() * (w - 12), y + 4 + rnd() * (h - 12)), k = rnd(); s += rect(Math.round(p[0] / 2) * 2, Math.round(p[1] / 2) * 2, 4 + Math.floor(rnd() * 3) * 2, 2 + Math.floor(rnd() * 2) * 2, 'fill="' + (k < 0.6 ? '#0a0810' : k < 0.85 ? '#5a3a20' : '#9a9a8a') + '" opacity="' + (k < 0.6 ? 0.3 : 0.4) + '"'); } }
        if (kind === 'bank') s += sign(rp, 'BANK', 26, S.c.edge ? S.c.edge[ci] : S.key === 'd' ? '#4a4a6a' : '#f6ead0', 0);
        if (kind === 'pizza') s += sign(rp, 'PIZZA', 24, S.c.edge ? S.c.edge[ci] : S.key === 'd' ? '#4a4a6a' : '#f6ead0', -20);
        if (kind === 'hotel') s += sign(rp, 'HOTEL', 24, S.c.edge ? S.c.edge[ci] : S.key === 'd' ? '#4a4a6a' : '#f6ead0', -60);
        if (kind === 'awn') { for (let i = 0; i < 8; i++) s += RR(x + i * (w / 8), y + h - 22, w / 8, 18, z, lc, 'fill="' + S.c.awn[i % 2] + '"' + (S.ol ? ' ' + S.ol : '')); }
        return s;
      },
    };
    let s = BX(x, y, w, h, 0, z, o);
    if (kind === 'bank') s += ri(12, 20, 22, 18, 7) + ri(50, 24, 26, 14, 6);
    if (kind === 'pizza') s += ri(10, 100, 24, 20, 7) + ri(58, 108, 20, 16, 5);
    if (kind === 'ac') s += ri(10, 12, 22, 18, 6) + ri(54, 80, 28, 22, 5, S.c.crate);
    if (kind === 'ac2') s += ri(60, 12, 20, 20, 8);
    if (kind === 'hotel') s += ri(10, 150, 74, 40, 3, '#6fc4d8').replace(/^/, '') + ri(14, 12, 24, 20, 6) + ri(56, 30, 20, 16, 7);
    return s;
  }

  function scene(key, opt) {
    opt = opt || {};
    S = STY[key]; seed = 7; ITEMS = [];
    CAM = opt.cam || CAMS.top();
    const want = (n) => !(opt.skip && opt.skip.indexOf(n) >= 0) && (!opt.only || opt.only.indexOf(n) >= 0);
    const P = S.p, C = S.c, V = 1500;
    // ground (inside the camera's ground transform)
    let g = rect(-V, -V, 2 * V + W, 2 * V + H, 'fill="' + P.ground + '"');
    g += rect(121, -V, 148, 2 * V + H, 'fill="' + P.walk + '"') + rect(-V, 358, 2 * V + W, 148, 'fill="' + P.walk + '"');
    g += rect(135, -V, 120, 2 * V + H, 'fill="' + P.road + '"') + rect(-V, 372, 2 * V + W, 120, 'fill="' + P.road + '"');
    if (S.pixel) g += rect(133, -V, 2, 2 * V + H, 'fill="' + P.curb + '"') + rect(255, -V, 2, 2 * V + H, 'fill="' + P.curb + '"') + rect(-V, 370, 2 * V + W, 2, 'fill="' + P.curb + '"') + rect(-V, 492, 2 * V + W, 2, 'fill="' + P.curb + '"');
    const dash = 'stroke="' + P.line + '" stroke-width="3"';
    for (let y = -600; y < 1500; y += 32) if (y + 18 < 372 || y > 492) g += line(195, y, 195, y + 18, dash);
    for (let x = -600; x < 1000; x += 32) { if (x + 18 < 135 || x > 255) { g += line(x, 380, x + 18, 380, 'stroke="' + P.line + '" stroke-width="2" opacity=".7"') + line(x, 484, x + 18, 484, 'stroke="' + P.line + '" stroke-width="2" opacity=".7"'); } }
    for (let x = -600; x < 1000; x += 12) g += rect(x, 418, 3.5, 28, 'fill="' + P.sleeper + '"');
    for (let x = 142; x < 250; x += 12) g += rect(x, 375, 6, 12, 'fill="' + P.cross + '" opacity=".92"') + rect(x, 477, 6, 12, 'fill="' + P.cross + '" opacity=".92"');
    for (let y = 394; y < 472; y += 12) g += rect(138, y, 12, 6, 'fill="' + P.cross + '" opacity=".92"') + rect(240, y, 12, 6, 'fill="' + P.cross + '" opacity=".92"');
    g += line(-V, 424, V, 424, 'stroke="' + P.rail + '" stroke-width="2.4"') + line(-V, 440, V, 440, 'stroke="' + P.rail + '" stroke-width="2.4"');
    g += circ(215, 560, 8, 'fill="none" stroke="' + P.curb + '" stroke-width="2" opacity=".6"');
    g += S.ground();
    // skid marks, light pool
    if (want('car')) g += '<path d="M158 648 Q160 700 150 770 M172 648 Q176 700 168 770" fill="none" stroke="' + (S.key === 'b' ? '#000' : S.key === 'd' ? '#7a86a8' : '#14182a') + '" stroke-width="3" stroke-linecap="round" opacity=".35"/>';
    let out = '<g transform="' + CAM.m + '">' + g + '</g>';

    // buildings
    if (want('buildings')) BL.forEach((b) => add(DK(b[0] + b[2], b[1] + b[3]), building(b)));
    // trees
    if (want('trees')) [[54, 354], [362, 354], [290, 510]].forEach((t) => add(DK(t[0], t[1] + 5) + 4, CY(t[0], t[1], 2.4, 0, 30, { roof: C.trunk }) + S.tree(t[0], t[1], 34)));
    // props
    if (want('props')) {
      add(DK(126, 368), CY(126, 361, 7, 0, 12, { roof: C.bin }) + CY(126, 361, 7.6, 12, 14, { roof: mix(C.bin, '#000000', 0.2) }));
      add(DK(262, 366), (S.key === 'b' ? circ(262, 366, 4, 'fill="#000"') : '') + CY(262, 364, 2.2, 0, 44, { roof: C.lamp }) + circ(CAM.P(262, 364, 46)[0], CAM.P(262, 364, 46)[1], 6.5, 'fill="' + C.lampHead + '"' + (S.key === 'b' ? ' filter="url(#glow)"' : S.ol ? ' ' + S.ol : '')));
      add(DK(262, 504), CY(262, 498, 5, 0, 11, { roof: C.hydrant }) + CY(262, 498, 6, 8, 10, { roof: C.hydrant }) + CY(262, 498, 3, 11, 14, { roof: mix(C.hydrant, '#fff', 0.2) }));
      add(DK(306, 360), BX(292, 346, 14, 14, 0, 30, { roof: C.booth, wall: C.booth, win: { cw: 6, rows: 2, attr: 'fill="' + (S.key === 'b' ? '#28e0ff' : '#dff3ff') + '" fill-opacity=".85"' }, edge: S.c.edge ? '#28e0ff' : null }));
      add(DK(362, 508), BX(330, 499, 32, 9, 0, 7, { roof: C.bench }) + BX(330, 496, 32, 3, 7, 14, { roof: C.bench }));
      add(DK(114, 360), BX(98, 346, 14, 14, 0, 14, { roof: C.crate }) + BX(101, 349, 9, 9, 14, 22, { roof: C.crate, lc: [105, 353] }));
    }
    // fruit stand being smashed + player
    const PL = opt.player || [120, 536];
    if (want('stand')) {
      add(DK(72, 524), BX(30, 500, 42, 24, 0, 12, { roof: C.awn[0], deco: (rp) => { let s = ''; for (let i = 0; i < 7; i++) s += RR(30 + i * 6, 500, 6, 24, 12, null, 'fill="' + C.awn[i % 2] + '"' + (S.ol ? ' ' + S.ol : '')); return s; } }));
    }
    // tram
    if (want('tram')) {
      const tx = opt.tram ? opt.tram[0] : 214, tc = [tx + 90, 432];
      let s = BX(tx, 414, 180, 36, 0, 30, { roof: C.tram, wall: C.tram, win: { cw: 22, rows: 1, attr: 'fill="' + C.tramGlass + '"' + (S.key === 'b' ? ' filter="url(#glow)"' : '') }, edge: S.c.edge ? '#28e0ff' : null, lc: tc });
      s += RR(tx, 429, 180, 6, 30, tc, 'fill="' + C.tramStripe + '"') + RR(tx, 414, 14, 36, 30, tc, 'fill="' + C.tramGlass + '" opacity=".9"');
      s += BX(tx + 50, 421, 22, 22, 30, 35, { roof: C.roofItem, lc: tc, noShadow: true }) + BX(tx + 110, 421, 22, 22, 30, 35, { roof: C.roofItem, lc: tc, noShadow: true });
      const pa = CAM.P(tx + 150, 432, 30, tc), pb = CAM.P(tx + 150, 432, 44, tc);
      s += poly([[pa[0] - 7, pa[1]], [pb[0], pb[1] - 4], [pa[0] + 7, pa[1]], [pb[0], pb[1] + 4]], 'fill="none" stroke="' + (S.key === 'b' ? '#ffb02e' : '#26375a') + '" stroke-width="2"');
      add(DK(tx + 180, 450) + 2, s);
    }
    // car
    if (want('car')) {
      const cx0 = opt.car ? opt.car[0] : 152, cy0 = opt.car ? opt.car[1] : 596, cc = [cx0 + 13, cy0 + 24];
      let s = '';
      if (S.key === 'b') s += poly([[cx0 + 3, cy0 + 2], [cx0 + 11, cy0 + 2], [cx0 + 6, cy0 - 92], [cx0 - 26, cy0 - 92]], 'fill="url(#beam)"') + poly([[cx0 + 15, cy0 + 2], [cx0 + 23, cy0 + 2], [cx0 + 52, cy0 - 92], [cx0 + 20, cy0 - 92]], 'fill="url(#beam)"') + ell(cx0 + 13, cy0 + 46, 22, 16, 'fill="#28e0ff" opacity=".35" filter="url(#blur)"');
      [[-2.5, 6], [24.5, 6], [-2.5, 33], [24.5, 33]].forEach((w) => { s += rect(cx0 + w[0], cy0 + w[1], 4.5, 11, 'rx="1.5" fill="#101018"'); });
      s += BX(cx0, cy0, 26, 48, 0, 10, { roof: C.car, wall: C.car, lc: cc, r: S.round ? 5 : 0 });
      s += BX(cx0 + 3, cy0 + 13, 20, 24, 10, 19, { roof: C.car, wall: C.glass, lc: cc, noShadow: true, r: S.round ? 3 : 0 });
      s += RR(cx0 + 5, cy0 + 15, 16, 7, 19, cc, 'fill="' + C.glass + '"') + RR(cx0 + 5, cy0 + 30, 16, 5, 19, cc, 'fill="' + C.glass + '"') + RR(cx0 + 11, cy0, 4, 48, 10, cc, 'fill="' + C.carStripe + '" opacity=".9"');
      s += RR(cx0 + 2, cy0 + 1, 5, 3, 10, cc, 'fill="#fff6c0"') + RR(cx0 + 19, cy0 + 1, 5, 3, 10, cc, 'fill="#fff6c0"') + RR(cx0 + 2, cy0 + 44, 5, 3, 10, cc, 'fill="#ff3a3a"') + RR(cx0 + 19, cy0 + 44, 5, 3, 10, cc, 'fill="#ff3a3a"');
      add(DK(cx0 + 26, cy0 + 48) + 1, s);
    }
    // player
    if (want('player')) add(DK(PL[0], PL[1] + 8) + 20, person(PL[0], PL[1], { bat: true, sack: true, sc: 1.5 }) + (opt.noswing ? '' : '<path d="M' + f(PL[0] - 10) + ' ' + f(PL[1] - 30) + ' Q' + f(PL[0] - 50) + ' ' + f(PL[1] - 24) + ' ' + f(PL[0] - 46) + ' ' + f(PL[1] + 10) + '" fill="none" stroke="' + (S.pixel ? '#fff2a0' : '#ffffff') + '" stroke-width="3" stroke-linecap="round" stroke-dasharray="' + (S.pixel ? '6 6' : '2 7') + '" opacity=".85"/>'));
    // fx: burst, fruit, bills, cash popup
    if (want('fx')) {
      const b0 = CAM.P(66, 505, 8), p0 = CAM.P(70, 505, 0);
      let s = S.burst(b0[0], b0[1], 17);
      const fr = [[48, 476, 0], [84, 482, 1], [34, 520, 2], [60, 462, 2], [20, 494, 0]];
      fr.forEach((q) => { const p = CAM.P(q[0], q[1], 8); s += circ(p[0], p[1], 4.4, 'fill="' + C.fruit[q[2]] + '"' + (S.ol ? ' ' + S.ol : '')); });
      [[96, 470, 20], [36, 480, -30], [126, 486, 40], [70, 492, 70]].forEach((q) => { const p = CAM.P(q[0], q[1], 10); s += '<g transform="translate(' + f(p[0]) + ' ' + f(p[1]) + ') rotate(' + q[2] + ')">' + rect(-8, -4.5, 16, 9, 'rx="' + (S.round ? 2 : 1) + '" fill="' + C.bill + '" stroke="' + C.billS + '" stroke-width="1.3"') + circ(0, 0, 2.2, 'fill="' + C.billS + '" opacity=".6"') + '</g>'; });
      s += S.pop('+$40', p0[0], p0[1] - 52, 24);
      add(5000, s);
    }
    if (opt.extra) opt.extra({ add, person, S, C, CAM, DK, star, dizzy });
    ITEMS.sort((a, b) => a[0] - b[0]);
    out += ITEMS.map((i) => i[1]).join('');
    return out;
  }

  function hud(x0, y0, w) {
    x0 = x0 || 0; y0 = y0 || 0; w = w || 390;
    const c = S.c, T = S.font, L = x0 + 14, R = x0 + w - 150, t = y0 + 14;
    let s = S.pill(L, t, 140, 38) + S.coinI(L + 21, t + 19, 10) + T(S.pixel ? '$1240' : '$1,240', L + 38, t + 27, 20, c.hudText);
    s += S.pill(R + 10, t, 136, 38) + T('DAY 3', R + 22, t + 16, 10, c.hudSub, { weight: 800 }) + T('2:41', R + 70, t + 27, 20, c.hudText) + S.barI(R + 22, t + 28, 112, 4, 0.62);
    return s;
  }

  function wrap(inner, w, h, extra) {
    const defsAll = '<defs>' + STY.a.defs + STY.b.defs.replace(/<filter id="blur"[\s\S]*?<\/filter>/, '') + STY.c.defs + STY.d.defs.replace(/<filter id="blur"[\s\S]*?<\/filter>/, '') + '</defs>';
    return '<svg xmlns="http://www.w3.org/2000/svg" width="' + w + '" height="' + h + '" viewBox="0 0 ' + (extra && extra.vb ? extra.vb : w + ' ' + h) + '"' + (extra && extra.attrs ? ' ' + extra.attrs : '') + '>' + inner + '</svg>';
  }
  // full phone screen for a style
  function phone(key, opt) {
    opt = opt || {};
    const body = opt.town ? opt.town(key, opt) : scene(key, opt);
    const vb = opt.vb || [0, 0, W, H], sz = opt.size || [vb[2], vb[3]];
    if (typeof opt.top === 'function') opt = Object.assign({}, opt, { top: opt.top() });
    const ov = S.overlay(vb), hu = (opt.nohud ? '' : hud(vb[0], vb[1], vb[2])) + (opt.top || '');
    const defs = '<defs>' + S.defs + '</defs>';
    return '<svg xmlns="http://www.w3.org/2000/svg" width="' + sz[0] + '" height="' + sz[1] + '" viewBox="' + vb.join(' ') + '"' + (S.pixel ? ' shape-rendering="crispEdges"' : '') + '>' + defs + '<rect x="' + (vb[0] - 50) + '" y="' + (vb[1] - 50) + '" width="' + (vb[2] + 100) + '" height="' + (vb[3] + 100) + '" fill="' + S.p.ground + '"/>' + body + ov + hu + '</svg>';
  }
  // a DOM element showing the screen at dw x dh. Pixel style goes through a small canvas.
  const pend = [];
  function view(key, opt, dw, dh) {
    opt = opt || {};
    const svg = phone(key, opt), vb = opt.vb || [0, 0, W, H], sw = (opt.size || vb)[opt.size ? 0 : 2], sh = (opt.size || vb)[opt.size ? 1 : 3];
    const box = document.createElement('div'); box.style.cssText = 'width:' + dw + 'px;height:' + dh + 'px;overflow:hidden;position:relative;flex:none';
    const img = new Image();
    if (STY[key].pixel) {
      const cv = document.createElement('canvas'); cv.width = Math.round(sw / 2); cv.height = Math.round(sh / 2); cv.style.cssText = 'width:100%;height:100%;image-rendering:pixelated;display:block'; box.appendChild(cv);
      pend.push(new Promise((ok) => { img.onload = () => { const x = cv.getContext('2d'); x.imageSmoothingEnabled = false; x.drawImage(img, 0, 0, cv.width, cv.height); ok(); }; }));
      img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg.replace(/ width="[^"]*" height="[^"]*"/, ' width="' + cv.width + '" height="' + cv.height + '"'));
    } else {
      img.style.cssText = 'width:100%;height:100%;display:block'; box.appendChild(img);
      pend.push(new Promise((ok) => { img.onload = ok; }));
      img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
    }
    return box;
  }
  // pixel style: render through a small canvas so the pixels are real
  function mount(key, el, opt) {
    el = el || document.body;
    const svg = phone(key, opt);
    if (STY[key].pixel) {
      const cv = document.createElement('canvas'); cv.width = W / 2; cv.height = H / 2; cv.style.cssText = 'width:' + W + 'px;height:' + H + 'px;image-rendering:pixelated;display:block';
      el.appendChild(cv);
      const img = new Image();
      img.onload = () => { const x = cv.getContext('2d'); x.imageSmoothingEnabled = false; x.drawImage(img, 0, 0, W / 2, H / 2); document.title += ' ready'; };
      img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg.replace('width="' + W + '" height="' + H + '"', 'width="' + W / 2 + '" height="' + H / 2 + '"'));
    } else { const d = document.createElement('div'); d.style.cssText = 'width:' + W + 'px;height:' + H + 'px;overflow:hidden'; d.innerHTML = svg; el.appendChild(d); document.title += ' ready'; }
  }

  window.CO = { shPoly, shCyl, wins, view, ready: () => Promise.all(pend), W, H, STY, CAMS, scene, phone, mount, hud, person, dizzy, BX, CY, RR, poly, rect, circ, ell, line, star, mix, svgText, pixText, add, DK, get S() { return S; }, get CAM() { return CAM; }, setStyle(k) { S = STY[k]; }, setCam(c) { CAM = c; }, wrap };
})();
