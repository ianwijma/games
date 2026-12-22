/* Crime or Die: final phone controls (decisions 139, 142, 144 to 148). Drawing source for
   screen-hud-landscape, screen-hud-portrait, screen-hud-driving and screen-weapon-wheel.
   Needs co.js and town.js. Words use a plain bold font (the pixel font draws W, M and N alike).
   Numbers: 4 players. Day-1 quota $5,000 + 3 x 25% = $8,750; step 10% = $875 a day; day 3 = $10,500 (decisions 33, 82, 115). */
const INK = "#07050a",
  GOLD = "#ffd45e",
  PANEL = "#2a2234",
  EDGE = "#5a6078",
  TXT = "#fff2a0",
  SUB = "#c4b4d0",
  RED = "#e8503a",
  BLU = "#4a9aff",
  GRN = "#6ab04a",
  CYN = "#40e0ff";
const FONT = "'Trebuchet MS','DejaVu Sans',Verdana,sans-serif";
const f1 = (n) => Math.round(n * 10) / 10;
const rect = (x, y, w, h, at) =>
  '<rect x="' +
  f1(x) +
  '" y="' +
  f1(y) +
  '" width="' +
  f1(w) +
  '" height="' +
  f1(h) +
  '" ' +
  (at || "") +
  "/>";
const circ = (x, y, r, at) =>
  '<circle cx="' + f1(x) + '" cy="' + f1(y) + '" r="' + f1(r) + '" ' + (at || "") + "/>";
const line = (x1, y1, x2, y2, at) =>
  '<line x1="' +
  f1(x1) +
  '" y1="' +
  f1(y1) +
  '" x2="' +
  f1(x2) +
  '" y2="' +
  f1(y2) +
  '" ' +
  (at || "") +
  "/>";
const poly = (pts, at) =>
  '<polygon points="' +
  pts.map((p) => f1(p[0]) + "," + f1(p[1])).join(" ") +
  '" ' +
  (at || "") +
  "/>";
const H = (s, x, y, size, fill, a) =>
  '<text x="' +
  f1(x) +
  '" y="' +
  f1(y) +
  '" font-family="' +
  FONT +
  '" font-weight="800" font-size="' +
  size +
  '" fill="' +
  (fill || TXT) +
  '" text-anchor="' +
  (a || "start") +
  '" stroke="' +
  INK +
  '" stroke-width="' +
  f1(size * 0.14) +
  '" paint-order="stroke" stroke-linejoin="round">' +
  s +
  "</text>";
const panel = (x, y, w, h, fl) =>
  rect(
    x,
    y,
    w,
    h,
    'rx="8" fill="' + (fl || PANEL) + '" fill-opacity=".94" stroke="' + EDGE + '" stroke-width="3"',
  );
const arrowH = (x, y, dx, dy, s, fill) => {
  const px = -dy,
    py = dx;
  return poly(
    [
      [x + dx * s, y + dy * s],
      [x - dx * s * 0.2 + px * s * 0.7, y - dy * s * 0.2 + py * s * 0.7],
      [x - dx * s * 0.2 - px * s * 0.7, y - dy * s * 0.2 - py * s * 0.7],
    ],
    'fill="' + (fill || "#fff") + '"',
  );
};

/* ---------- compact HUD (decision 144) ---------- */
const heart = (cx, cy, s) =>
  '<path d="M' +
  cx +
  "," +
  f1(cy + s * 0.95) +
  " C" +
  f1(cx - s * 1.7) +
  "," +
  f1(cy - s * 0.1) +
  " " +
  f1(cx - s * 0.7) +
  "," +
  f1(cy - s * 1.35) +
  " " +
  cx +
  "," +
  f1(cy - s * 0.4) +
  " C" +
  f1(cx + s * 0.7) +
  "," +
  f1(cy - s * 1.35) +
  " " +
  f1(cx + s * 1.7) +
  "," +
  f1(cy - s * 0.1) +
  " " +
  cx +
  "," +
  f1(cy + s * 0.95) +
  ' Z" fill="' +
  RED +
  '" stroke="' +
  INK +
  '" stroke-width="2.5" stroke-linejoin="round"/>';
const shield = (cx, cy, s) =>
  poly(
    [
      [cx - s * 0.9, cy - s * 0.7],
      [cx, cy - s],
      [cx + s * 0.9, cy - s * 0.7],
      [cx + s * 0.9, cy + s * 0.15],
      [cx, cy + s],
      [cx - s * 0.9, cy + s * 0.15],
    ],
    'fill="' + BLU + '" stroke="' + INK + '" stroke-width="2.5" stroke-linejoin="round"',
  );
const sack = (cx, cy, s) =>
  '<path d="M' +
  (cx - s * 0.8) +
  "," +
  (cy + s * 0.9) +
  " C" +
  (cx - s * 1.2) +
  "," +
  (cy - s * 0.1) +
  " " +
  (cx - s * 0.4) +
  "," +
  (cy - s * 0.4) +
  " " +
  (cx - s * 0.4) +
  "," +
  (cy - s * 0.8) +
  " L" +
  (cx + s * 0.4) +
  "," +
  (cy - s * 0.8) +
  " C" +
  (cx + s * 0.4) +
  "," +
  (cy - s * 0.4) +
  " " +
  (cx + s * 1.2) +
  "," +
  (cy - s * 0.1) +
  " " +
  (cx + s * 0.8) +
  "," +
  (cy + s * 0.9) +
  ' Z" fill="#a5622f" stroke="' +
  INK +
  '" stroke-width="2.5"/>' +
  H("$", cx, cy + s * 0.55, s * 1.1, "#f6ead0", "middle");
const gun = (cx, cy, s) =>
  rect(
    cx - s,
    cy - s * 0.55,
    s * 2,
    s * 0.6,
    'fill="#d8d0c0" stroke="' + INK + '" stroke-width="2.5"',
  ) +
  poly(
    [
      [cx - s * 0.85, cy + s * 0.05],
      [cx - s * 0.3, cy + s * 0.05],
      [cx - s * 0.45, cy + s * 0.95],
      [cx - s * 0.95, cy + s * 0.95],
    ],
    'fill="#a89888" stroke="' + INK + '" stroke-width="2.5" stroke-linejoin="round"',
  ) +
  rect(cx + s * 0.9, cy - s * 0.45, s * 0.3, s * 0.35, 'fill="#8a8078"');
const siren = (cx, cy, on, col) => {
  let s = "";
  if (on) {
    s += circ(cx, cy - 2, 13, 'fill="' + col + '" fill-opacity=".3"');
    [-55, 0, 55].forEach((a) => {
      const r = (a * Math.PI) / 180;
      s += line(
        cx + Math.sin(r) * 11,
        cy - 3 - Math.cos(r) * 11,
        cx + Math.sin(r) * 16,
        cy - 3 - Math.cos(r) * 16,
        'stroke="' + col + '" stroke-width="3"',
      );
    });
  }
  return (
    s +
    '<path d="M' +
    (cx - 8) +
    "," +
    (cy + 3) +
    " A8,8 0 0 1 " +
    (cx + 8) +
    "," +
    (cy + 3) +
    ' Z" fill="' +
    (on ? col : "#1a1424") +
    '" stroke="' +
    (on ? INK : EDGE) +
    '" stroke-width="2.5"/>' +
    rect(cx - 10, cy + 3, 20, 6, 'fill="#3a3646" stroke="' + INK + '" stroke-width="2"')
  );
};
const heatCompact = (x, y, w, n) => {
  let s = panel(x, y, w, 32);
  const g = (w - 36) / 4;
  for (let i = 0; i < 5; i++) s += siren(x + 18 + i * g, y + 17, i < n, i % 2 ? BLU : RED);
  return s;
};
const minimap = (x, y, w, h) => {
  const ix = x + 6,
    iy = y + 6,
    iw = w - 12,
    ih = h - 12;
  return (
    panel(x, y, w, h, "#1c2652") +
    rect(ix, iy, iw * 0.5, ih, 'fill="#34443c"') +
    rect(ix + iw * 0.58, iy, iw * 0.42, ih, 'fill="#4e4658"') +
    rect(ix + iw * 0.5, iy + ih * 0.1, iw * 0.08, ih * 0.9, 'fill="#27406a"') +
    line(ix, iy + ih * 0.55, ix + iw, iy + ih * 0.55, 'stroke="#c8c0e0" stroke-width="3"') +
    poly(
      [
        [ix + iw * 0.38, iy + ih * 0.46],
        [ix + iw * 0.38 + 7, iy + ih * 0.46 + 12],
        [ix + iw * 0.38 - 7, iy + ih * 0.46 + 12],
      ],
      'fill="#ffe070" stroke="' + INK + '" stroke-width="2"',
    ) +
    rect(ix + iw * 0.7, iy + ih * 0.3, 6, 6, 'fill="' + RED + '"') +
    rect(ix + iw * 0.25, iy + ih * 0.78, 6, 6, 'fill="' + BLU + '"')
  );
};
const phoneClock = (x, y, w, h) =>
  rect(x, y, w, h, 'rx="11" fill="#16384a" stroke="' + CYN + '" stroke-width="3.5"') +
  rect(x + w / 2 - 9, y + 5, 18, 4, 'rx="2" fill="' + CYN + '"') +
  H("DAY 3", x + w / 2, y + 26, 12, SUB, "middle") +
  H("2:41", x + w / 2, y + 48, 19, TXT, "middle") +
  circ(x + w / 2, y + h - 8, 3, 'fill="' + CYN + '"');
const QUOTA = 10500,
  BANKED = 1240,
  CARRIED = 480; // 4 players, day 3
const cashOne = (x, y, w) =>
  panel(x, y, w, 72) +
  sack(x + 20, y + 22, 11) +
  H("$" + CARRIED, x + 40, y + 31, 28, TXT) +
  H("BANKED 1,240/10,500", x + 10, y + 50, 12.5, "#f4efe6") +
  rect(x + 10, y + 56, w - 20, 10, 'fill="#0d0a12" stroke="' + INK + '" stroke-width="2"') +
  rect(x + 12, y + 58, ((w - 24) * BANKED) / QUOTA, 6, 'fill="' + GRN + '"') +
  rect(
    x + 12 + ((w - 24) * BANKED) / QUOTA,
    y + 58,
    ((w - 24) * CARRIED) / QUOTA,
    6,
    'fill="#e8c83a"',
  );
const hpBar = (x, y, w, arm, hp) => {
  const bx = x + 52,
    bw = w - 62;
  return (
    panel(x, y, w, 30) +
    heart(x + 15, y + 15, 7) +
    shield(x + 35, y + 15, 8) +
    rect(bx, y + 6, bw, 18, 'fill="#0d0a12" stroke="' + INK + '" stroke-width="2"') +
    rect(bx + 2, y + 8, (bw - 4) * hp, 14, 'fill="#d8402e"') +
    rect(bx + 2, y + 8, (bw - 4) * arm, 14, 'fill="' + BLU + '"') +
    rect(bx + 2, y + 8, (bw - 4) * arm, 4, 'fill="#fff" fill-opacity=".3"') +
    rect(bx + 2 + (bw - 4) * arm - 2, y + 8, 2, 14, 'fill="#fff" fill-opacity=".7"')
  );
};
const ammoChip = (x, y) =>
  panel(x, y, 96, 34, "#33283e") +
  gun(x + 26, y + 15, 12) +
  H("12", x + 86, y + 25, 22, TXT, "end");
const comboChip = (x, y, w) =>
  rect(x, y, w, 34, 'rx="17" fill="#3a2a10" stroke="' + GOLD + '" stroke-width="3"') +
  H("COMBO", x + 12, y + 23, 15, GOLD) +
  H("x2", x + w - 12, y + 25, 24, "#fff", "end");
const topHud = (land) =>
  land
    ? cashOne(10, 10, 176) +
      hpBar(10, 88, 176, 0.5, 1) +
      minimap(654, 10, 110, 68) +
      phoneClock(774, 10, 60, 68) +
      heatCompact(654, 86, 180, 3)
    : cashOne(10, 10, 176) +
      hpBar(10, 88, 176, 0.5, 1) +
      minimap(196, 10, 116, 68) +
      phoneClock(320, 10, 60, 68) +
      heatCompact(196, 86, 184, 3);

/* ---------- icons ---------- */
const IC = {
  gun: (x, y, s) => gun(x, y, s),
  fist: (x, y, s) =>
    rect(
      x - s * 0.75,
      y - s * 0.45,
      s * 1.5,
      s * 1.0,
      'rx="' + s * 0.3 + '" fill="#f0c090" stroke="' + INK + '" stroke-width="2.5"',
    ) +
    [-0.3, 0.05, 0.4]
      .map((d) =>
        line(
          x + d * s,
          y - s * 0.4,
          x + d * s,
          y + s * 0.05,
          'stroke="' + INK + '" stroke-width="2"',
        ),
      )
      .join("") +
    rect(
      x - s * 0.95,
      y,
      s * 0.5,
      s * 0.6,
      'rx="' + s * 0.2 + '" fill="#f0c090" stroke="' + INK + '" stroke-width="2.5"',
    ),
  bat: (x, y, s) =>
    line(
      x - s * 0.9,
      y + s * 0.9,
      x + s * 0.9,
      y - s * 0.9,
      'stroke="' + INK + '" stroke-width="' + (s * 0.55 + 5) + '" stroke-linecap="round"',
    ) +
    line(
      x - s * 0.9,
      y + s * 0.9,
      x + s * 0.9,
      y - s * 0.9,
      'stroke="#c08a50" stroke-width="' + s * 0.5 + '" stroke-linecap="round"',
    ),
  wheelI: (x, y, s) => {
    let r = "";
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4;
      r += circ(
        x + Math.cos(a) * s * 0.85,
        y + Math.sin(a) * s * 0.85,
        s * 0.22,
        'fill="#fff" stroke="' + INK + '" stroke-width="1.5"',
      );
    }
    return r + circ(x, y, s * 0.3, 'fill="' + GOLD + '"');
  },
  brake: (x, y, s) =>
    rect(
      x - s * 0.7,
      y - s * 0.9,
      s * 1.4,
      s * 1.8,
      'rx="4" fill="#fff" stroke="' + INK + '" stroke-width="2"',
    ) +
    [-0.4, 0, 0.4]
      .map((d) =>
        line(x - s * 0.45, y + d * s, x + s * 0.45, y + d * s, 'stroke="#8a2a2a" stroke-width="3"'),
      )
      .join(""),
};
const WI = {
  fists: (x, y, s) => IC.fist(x, y, s),
  bat: (x, y, s) => IC.bat(x, y, s),
  pistol: (x, y, s) => gun(x, y, s),
  smg: (x, y, s) =>
    rect(
      x - s,
      y - s * 0.3,
      s * 1.7,
      s * 0.5,
      'rx="2" fill="#c8c0b0" stroke="' + INK + '" stroke-width="2"',
    ) +
    rect(
      x - s * 0.15,
      y + s * 0.2,
      s * 0.35,
      s * 0.85,
      'fill="#8a8078" stroke="' + INK + '" stroke-width="2"',
    ) +
    rect(
      x - s * 1.3,
      y - s * 0.2,
      s * 0.35,
      s * 0.55,
      'fill="#8a5a30" stroke="' + INK + '" stroke-width="2"',
    ),
  shotgun: (x, y, s) =>
    rect(
      x - s * 0.3,
      y - s * 0.2,
      s * 1.5,
      s * 0.3,
      'fill="#c8c0b0" stroke="' + INK + '" stroke-width="2"',
    ) +
    poly(
      [
        [x - s * 1.2, y - s * 0.35],
        [x - s * 0.3, y - s * 0.2],
        [x - s * 0.3, y + s * 0.15],
        [x - s * 1.0, y + s * 0.5],
      ],
      'fill="#a5622f" stroke="' + INK + '" stroke-width="2" stroke-linejoin="round"',
    ),
  molotov: (x, y, s) =>
    poly(
      [
        [-0.3, -0.3],
        [0.3, -0.3],
        [0.5, 0.2],
        [0.5, 0.95],
        [-0.5, 0.95],
        [-0.5, 0.2],
      ].map((p) => [x + p[0] * s, y + p[1] * s]),
      'fill="#4a8a5a" stroke="' + INK + '" stroke-width="2" stroke-linejoin="round"',
    ) +
    poly(
      [
        [-0.25, -0.35],
        [0, -1.05],
        [0.25, -0.35],
      ].map((p) => [x + p[0] * s, y + p[1] * s]),
      'fill="#ffb02e" stroke="' + INK + '" stroke-width="1.5"',
    ),
  rocket: (x, y, s) =>
    rect(
      x - s * 1.0,
      y - s * 0.28,
      s * 1.5,
      s * 0.56,
      'rx="3" fill="#6a7a5a" stroke="' + INK + '" stroke-width="2"',
    ) +
    poly(
      [
        [x + s * 0.5, y - s * 0.28],
        [x + s * 1.1, y],
        [x + s * 0.5, y + s * 0.28],
      ],
      'fill="#d8472f" stroke="' + INK + '" stroke-width="2" stroke-linejoin="round"',
    ) +
    poly(
      [
        [x - s, y - s * 0.28],
        [x - s * 1.3, y - s * 0.7],
        [x - s * 0.6, y - s * 0.28],
      ],
      'fill="#8a8078" stroke="' + INK + '" stroke-width="1.5"',
    ),
  flame: (x, y, s) =>
    rect(
      x - s * 1.0,
      y - s * 0.45,
      s * 0.7,
      s * 0.9,
      'rx="4" fill="#8a8a98" stroke="' + INK + '" stroke-width="2"',
    ) +
    rect(
      x - s * 0.3,
      y - s * 0.1,
      s * 0.9,
      s * 0.2,
      'fill="#c8c0b0" stroke="' + INK + '" stroke-width="2"',
    ) +
    poly(
      [
        [x + s * 0.6, y - s * 0.3],
        [x + s * 1.25, y],
        [x + s * 0.6, y + s * 0.3],
      ],
      'fill="#ffb02e" stroke="' + INK + '" stroke-width="1.5" stroke-linejoin="round"',
    ),
};
const WEAPONS = [
  ["fists", "FISTS", 1],
  ["bat", "BAT", 1],
  ["pistol", "PISTOL", 1],
  ["smg", "SMG", 1],
  ["shotgun", "SHOTGUN", 0],
  ["molotov", "MOLOTOV", 0],
  ["rocket", "ROCKET", 0],
  ["flame", "FLAMER", 0],
];
const lock = (x, y) =>
  rect(x - 7, y - 2, 14, 11, 'rx="2" fill="#c8c0b0" stroke="' + INK + '" stroke-width="2"') +
  '<path d="M' +
  (x - 4) +
  "," +
  (y - 2) +
  ' v-4 a4,4 0 0 1 8,0 v4" fill="none" stroke="#c8c0b0" stroke-width="2.5"/>';
/* the weapon wheel: ring of 8 slots, slot `sel` chosen, thumb trail from (fx,fy). k scales the slots. */
function weaponWheel(cx, cy, R, sel, fx, fy, k) {
  k = k || 1;
  let s =
    circ(cx, cy, R + 58 * k, 'fill="#07050a" fill-opacity=".62"') +
    circ(cx, cy, R, 'fill="none" stroke="#5a6078" stroke-width="3" stroke-dasharray="3 7"');
  const pos = WEAPONS.map((w, i) => {
    const a = ((-90 + i * 45) * Math.PI) / 180;
    return [cx + R * Math.cos(a), cy + R * Math.sin(a)];
  });
  WEAPONS.forEach((w, i) => {
    const [x, y] = pos[i],
      on = i === sel,
      ok = w[2];
    s += circ(
      x,
      y,
      30 * k,
      'fill="' +
        (on ? "#5a4a1a" : ok ? "#3a3646" : "#17121f") +
        '" stroke="' +
        (on ? GOLD : ok ? "#8a8aa0" : "#3a3646") +
        '" stroke-width="' +
        (on ? 6 : 3) +
        '"',
    );
    s +=
      '<g opacity="' +
      (ok ? 1 : 0.35) +
      '">' +
      WI[w[0]](x, y - 3 * k, 14 * k) +
      "</g>" +
      (ok ? "" : lock(x + 17 * k, y - 21 * k));
    s += H(w[1], x, y + 49 * k, 13 * Math.max(k, 0.9), ok ? "#fff" : "#b0a6c0", "middle");
  });
  const p = pos[sel];
  s +=
    '<polyline points="' +
    f1(fx) +
    "," +
    f1(fy) +
    " " +
    f1(cx) +
    "," +
    f1(cy + 10) +
    " " +
    f1(p[0]) +
    "," +
    f1(p[1]) +
    '" fill="none" stroke="#fff2a0" stroke-width="5" stroke-dasharray="3 9" stroke-linecap="round"/>' +
    circ(p[0], p[1], 13, 'fill="#fff2a0" fill-opacity=".85" stroke="' + INK + '" stroke-width="3"');
  return s + H(WEAPONS[sel][1], cx, cy + 8, 24 * Math.max(k, 0.8), GOLD, "middle");
}

/* ---------- controls ---------- */
const stick = (x, y, R, kx, ky) =>
  circ(x, y, R, 'fill="' + INK + '" fill-opacity=".5" stroke="#c8c0b0" stroke-width="5"') +
  circ(
    x + (kx || 0),
    y + (ky || 0),
    R * 0.48,
    'fill="#c8c0b0" stroke="' + INK + '" stroke-width="4"',
  );
/* the aim ring around a shoot button (decision 147): push the thumb past it to fire */
const aimRing = (x, y, R) =>
  circ(
    x,
    y,
    R,
    'fill="' +
      INK +
      '" fill-opacity=".28" stroke="' +
      GOLD +
      '" stroke-width="5" stroke-dasharray="12 8"',
  );
const shootBtn = (x, y, r) =>
  circ(x, y, r, 'fill="#b83222" fill-opacity=".96" stroke="' + INK + '" stroke-width="5"') +
  gun(x, y - r * 0.22, r * 0.36) +
  H("SHOOT", x, y + r * 0.68, r * 0.3, "#fff", "middle");
const handBtn = (x, y, r) =>
  circ(x, y, r, 'fill="#8a2a2a" fill-opacity=".96" stroke="' + INK + '" stroke-width="5"') +
  IC.brake(x, y - r * 0.4, r * 0.28) +
  H("HAND", x, y + r * 0.3, r * 0.3, "#fff", "middle") +
  H("BRAKE", x, y + r * 0.66, r * 0.3, "#fff", "middle");
const hints = (x, y, r, dirs) =>
  dirs
    .map((d) => {
      const v = { U: [0, -1], R: [1, 0], D: [0, 1], L: [-1, 0] }[d];
      return arrowH(x + v[0] * (r + 13), y + v[1] * (r + 13), v[0], v[1], 8, GOLD);
    })
    .join("");
const wheelBtn = (x, y, r, dirs) =>
  hints(x, y, r, dirs || []) +
  circ(x, y, r, 'fill="#3a3a50" fill-opacity=".96" stroke="' + INK + '" stroke-width="5"') +
  IC.wheelI(x, y - r * 0.18, r * 0.36) +
  H("WHEEL", x, y + r * 0.72, 11.5, "#fff", "middle");
/* a fingertip past the ring; the line shows the push. Sits beside the button so the icon stays visible. */
const fingertip = (x, y) =>
  circ(x, y, 22, 'fill="#f0c090" fill-opacity=".9" stroke="' + INK + '" stroke-width="4"') +
  '<path d="M' +
  (x - 10) +
  "," +
  (y - 4) +
  ' q10,-10 20,0" fill="none" stroke="#fff" stroke-opacity=".55" stroke-width="4" stroke-linecap="round"/>';
const pushLine = (x, y, tx, ty) =>
  line(
    x,
    y,
    tx,
    ty,
    'stroke="' + INK + '" stroke-width="12" stroke-opacity=".6" stroke-linecap="round"',
  ) + line(x, y, tx, ty, 'stroke="' + GOLD + '" stroke-width="6" stroke-linecap="round"');
const aimLine = (x1, y1, x2, y2) =>
  line(
    x1,
    y1,
    x2,
    y2,
    'stroke="' + INK + '" stroke-width="11" stroke-opacity=".6" stroke-linecap="round"',
  ) +
  line(
    x1,
    y1,
    x2,
    y2,
    'stroke="#fff2a0" stroke-width="5" stroke-dasharray="3 10" stroke-linecap="round"',
  );
const unit = (a) => [Math.cos((a * Math.PI) / 180), Math.sin((a * Math.PI) / 180)];
/* one aimable button: ring, button, thumb pushed past the ring at angle `a` (degrees, 0 = right, -90 = up) */
function aimable(x, y, r, R, a, btn) {
  const u = unit(a),
    tx = x + u[0] * (R + 26),
    ty = y + u[1] * (R + 26);
  return (
    aimRing(x, y, R) +
    btn(x, y, r) +
    pushLine(x + u[0] * r * 0.5, y + u[1] * r * 0.5, tx, ty) +
    fingertip(tx, ty)
  );
}

/* ---------- layouts ---------- */
const CB = {
  land: {
    stick: [104, 310, 58],
    main: [736, 290, 48],
    ring: 74,
    wheel: [610, 332, 30],
    chip: [700, 164],
    combo: [200, 150],
    ang: -35,
  },
  port: {
    stick: [80, 726, 56],
    main: [306, 732, 48],
    ring: 74,
    wheel: [190, 800, 30],
    chip: [110, 626],
    combo: [222, 470],
    ang: -70,
  },
};
/* on foot (decision 147) */
function onFoot(land, pl) {
  const L = CB[land ? "land" : "port"],
    u = unit(L.ang);
  let s = topHud(land) + comboChip(L.combo[0], L.combo[1], 128) + ammoChip(L.chip[0], L.chip[1]);
  s += aimLine(pl[0] + u[0] * 30, pl[1] + u[1] * 30, pl[0] + u[0] * 190, pl[1] + u[1] * 190);
  s +=
    stick(...L.stick) +
    wheelBtn(...L.wheel, []) +
    aimable(L.main[0], L.main[1], L.main[2], L.ring, L.ang, shootBtn);
  return s;
}
/* driving (decision 148): big button = handbrake, small shoot button with its own aim ring, wheel swipes up weapons, left exit, right nitro, down horn */
const CD = {
  land: {
    stick: [104, 310, 58],
    main: [764, 300, 50],
    shoot: [636, 318, 38],
    ring: 58,
    wheel: [772, 190, 28],
    chip: [552, 196],
    combo: [200, 150],
    ang: -60,
  },
  port: {
    stick: [80, 726, 56],
    main: [314, 744, 50],
    shoot: [198, 772, 38],
    ring: 58,
    wheel: [322, 636, 28],
    chip: [196, 536],
    combo: [222, 470],
    ang: -60,
  },
};
function driving(land, car) {
  const L = CD[land ? "land" : "port"],
    u = unit(L.ang);
  let s = topHud(land) + comboChip(L.combo[0], L.combo[1], 128) + ammoChip(L.chip[0], L.chip[1]);
  s += aimLine(car[0] + u[0] * 40, car[1] + u[1] * 40, car[0] + u[0] * 200, car[1] + u[1] * 200);
  s +=
    stick(L.stick[0], L.stick[1], L.stick[2], 30, -22) +
    wheelBtn(L.wheel[0], L.wheel[1], L.wheel[2], ["U", "L", "R", "D"]) +
    handBtn(L.main[0], L.main[1], L.main[2]) +
    aimable(L.shoot[0], L.shoot[1], L.shoot[2], L.ring, L.ang, shootBtn);
  return s;
}
/* a plain top-down car for the driving pictures, centred at x,y, nose to the right */
const carSvg = (x, y) =>
  '<g transform="translate(' +
  x +
  "," +
  y +
  ')">' +
  rect(-34, -18, 68, 36, 'rx="8" fill="#a83322" stroke="' + INK + '" stroke-width="4"') +
  rect(-14, -13, 30, 26, 'rx="5" fill="#17171f" stroke="' + INK + '" stroke-width="3"') +
  rect(-30, -2, 60, 4, 'fill="#c8b878" fill-opacity=".85"') +
  rect(28, -14, 6, 8, 'fill="#fff6c0"') +
  rect(28, 6, 6, 8, 'fill="#fff6c0"') +
  "</g>";

const BG = {
  land: { vb: [-250, -340, 844, 390], town: CO.town, zoom: 1, bs: 3, nohud: true },
  port: { vb: [-60, -480, 390, 844], town: CO.town, zoom: 1, bs: 3, nohud: true },
};
/* one phone screen: scene plus drawing. pl = where the player is on screen. */
function screen(land, svg) {
  const w = land ? 844 : 390,
    h = land ? 390 : 844;
  const d = document.createElement("div");
  d.style.cssText =
    "position:relative;flex:none;width:" + w + "px;height:" + h + "px;overflow:hidden";
  d.appendChild(CO.view("r2", BG[land ? "land" : "port"], w, h));
  d.insertAdjacentHTML(
    "beforeend",
    '<svg style="position:absolute;left:0;top:0" width="' +
      w +
      '" height="' +
      h +
      '" viewBox="0 0 ' +
      w +
      " " +
      h +
      '" xmlns="http://www.w3.org/2000/svg">' +
      svg +
      "</svg>",
  );
  return d;
}
