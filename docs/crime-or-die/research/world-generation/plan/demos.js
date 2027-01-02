/** Two things to try on the page: how the page hangs today, and how pieces of the jungle and cut paths go round between two friends. */

// --- The hang ---
(() => {
  const car = document.getElementById("car");
  const word = document.getElementById("hang-word");
  /** Milliseconds that the page was busy with each part of Dusk City, as measured in Chrome on the PC. */
  const NOW = [144, 156, 330, 31, 100, 40, 98, 33, 116, 46, 61, 829];
  /** The same city, made ready by a helper. What is left is the traffic, in bites. */
  const AFTER = [5, 3, 3, 2, 2, 1, 1, 1, ...Array.from({ length: 27 }, () => 16)];
  const TRIP = 3600;
  let run = 0;
  /** Keeps the page busy, as the game does. */
  const busy = (ms) => {
    const end = performance.now() + ms;
    while (performance.now() < end);
  };
  function drive(parts, name) {
    const own = ++run;
    const start = performance.now();
    const todo = [...parts];
    let last = start;
    let longest = 0;
    let due = start + 500;
    word.textContent = `${name}: driving…`;
    const step = () => {
      if (own !== run) return;
      const t = performance.now();
      longest = Math.max(longest, t - last);
      last = t;
      const part = Math.min(1, (t - start) / TRIP);
      car.style.left = `calc((100% - 64px) * ${part})`;
      if (todo.length > 0 && t >= due) {
        busy(todo.shift());
        due = performance.now() + (parts === NOW ? 90 : 0);
      }
      if (part < 1) requestAnimationFrame(step);
      else word.textContent = `${name}: the longest hang was ${(longest / 1000).toFixed(2)} s.`;
    };
    requestAnimationFrame(step);
  }
  document.getElementById("hang-now").onclick = () => drive(NOW, "As it is now");
  document.getElementById("hang-then").onclick = () => drive(AFTER, "With the helper");
})();

// --- Two friends in the jungle ---
(() => {
  const PATCH = 128;
  /** Metres at which a piece is asked for, and at which it is forgotten again. */
  const [ASK, DROP] = [330, 620];
  /** Metres from a friend at which their device hears what changed in a piece. */
  const HEAR = 260;
  /** Metres in a second: they run, and the film goes twelve times as fast. */
  const SPEED = 7 * 12;
  /** Cells of 2 m along one piece, and half the width of a cut path. */
  const [CELLS, HALF] = [64, 1.25];
  /** What one felled plant costs in the list of today, and how many plants stand on one cell in dense jungle. */
  const [ENTRY, PLANTS] = [34, 0.6];

  const byId = (id) => document.getElementById(id);
  const canvas = byId("jungle");
  const c = canvas.getContext("2d");
  const host = new Map();
  /** What is cut in each piece, and what of that the friend knows. One bit for each cell. */
  const [cut, known] = [new Map(), new Map()];
  let [sent, felled] = [0, 0];
  let you;
  let friend;
  let scale = 0.4;
  let size = [0, 0];
  let isRunning = false;
  let last = 0;
  let nextHear = 0;

  const unit = (a, b) => {
    let h = Math.imul(a, 0x27d4eb2d) ^ Math.imul(b, 0x165667b1);
    h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
    h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  };
  /** From 0 to 1: how dense the jungle is. */
  function dense(x, y) {
    const [gx, gy] = [x / 210, y / 210];
    const [i, j] = [Math.floor(gx), Math.floor(gy)];
    const [u, v] = [gx - i, gy - j].map((t) => t * t * (3 - 2 * t));
    const top = unit(i, j) * (1 - u) + unit(i + 1, j) * u;
    return top * (1 - v) + (unit(i, j + 1) * (1 - u) + unit(i + 1, j + 1) * u) * v;
  }
  const river = (x) => 380 + Math.sin(x / 260) * 120 + Math.sin(x / 97) * 30;
  const isWet = (x, y) => Math.abs(y - river(x)) < 26;

  /** One piece of the jungle from above. Follows from its place alone. */
  function paint(i, j) {
    const out = document.createElement("canvas");
    out.width = PATCH;
    out.height = PATCH;
    const g = out.getContext("2d");
    for (let a = 0; a < PATCH; a += 8) {
      for (let b = 0; b < PATCH; b += 8) {
        const [x, y] = [i * PATCH + a + 4, j * PATCH + b + 4];
        const d = dense(x, y);
        g.fillStyle = isWet(x, y) ? "#3f6f78" : `hsl(${128 - d * 30} 38% ${18 + d * 9}%)`;
        g.fillRect(a, b, 8, 8);
      }
    }
    for (let k = 0; k < 90; k++) {
      const own = k + i * 977 + j * 7919;
      const [a, b, dice] = [unit(own, 1) * PATCH, unit(own, 2) * PATCH, unit(own, 3)];
      if (isWet(i * PATCH + a, j * PATCH + b)) continue;
      const d = dense(i * PATCH + a, j * PATCH + b);
      g.fillStyle = dice > 0.985 ? "#d9b84a" : `hsl(${134 - d * 34} 42% ${21 + dice * 17}%)`;
      g.beginPath();
      g.arc(a, b, 3 + dice * 7, 0, 7);
      g.fill();
    }
    return out;
  }
  const bitsOf = (map, key) => {
    const own = map.get(key) ?? new Uint8Array((CELLS * CELLS) / 8);
    map.set(key, own);
    return own;
  };
  function cutAt(x, y) {
    for (let dx = -HALF; dx <= HALF; dx += HALF) {
      for (let dy = -HALF; dy <= HALF; dy += HALF) {
        const [a, b] = [Math.floor((x + dx) / 2), Math.floor((y + dy) / 2)];
        const bits = bitsOf(cut, `${Math.floor(a / CELLS)},${Math.floor(b / CELLS)}`);
        const n = (((b % CELLS) + CELLS) % CELLS) * CELLS + (((a % CELLS) + CELLS) % CELLS);
        if (bits[n >> 3] & (1 << (n & 7))) continue;
        bits[n >> 3] |= 1 << (n & 7);
        felled += PLANTS;
      }
    }
  }
  /** How many bytes these are once they are packed. */
  async function packed(bytes) {
    try {
      const stream = new Blob([bytes]).stream().pipeThrough(new CompressionStream("deflate-raw"));
      return (await new Response(stream).arrayBuffer()).byteLength;
    } catch {
      return 150;
    }
  }
  /** The friend hears what is new in the pieces close to them. Only that, and only now and then. */
  function hear() {
    for (const [key, bits] of cut) {
      const [i, j] = key.split(",").map(Number);
      if (gap(friend, i, j) > HEAR) continue;
      const has = bitsOf(known, key);
      const fresh = bits.map((b, n) => b & ~has[n]);
      if (fresh.every((b) => b === 0)) continue;
      has.set(bits);
      packed(fresh).then((n) => {
        sent += n;
        tell();
      });
    }
  }
  const gap = (p, i, j) =>
    Math.hypot(
      Math.max(i * PATCH - p.x, 0, p.x - (i + 1) * PATCH),
      Math.max(j * PATCH - p.y, 0, p.y - (j + 1) * PATCH),
    );
  /** The next piece that somebody needs, the closest first. */
  function wanted() {
    let best = null;
    for (const p of [you, friend]) {
      for (let i = Math.floor((p.x - ASK) / PATCH); i <= Math.floor((p.x + ASK) / PATCH); i++) {
        for (let j = Math.floor((p.y - ASK) / PATCH); j <= Math.floor((p.y + ASK) / PATCH); j++) {
          const far = gap(p, i, j);
          if (far >= ASK || host.has(`${i},${j}`)) continue;
          if (!best || far < best.far) best = { i, j, far };
        }
      }
    }
    return best;
  }

  const kb = (n) => (n < 1000 ? `${Math.round(n)} bytes` : `${(n / 1000).toFixed(1)} KB`);
  function tell() {
    byId("f-pieces").textContent = String(host.size);
    byId("f-sent").textContent = kb(sent);
    byId("f-list").textContent = kb(Math.round(felled) * ENTRY);
  }
  function draw(now) {
    const [w, h] = size;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.fillStyle = "#0b1428";
    c.fillRect(0, 0, w, h);
    c.scale(scale, scale);
    let fading = false;
    for (const [key, { at, picture }] of host) {
      const [i, j] = key.split(",").map(Number);
      c.globalAlpha = Math.min(1, (now - at) / 350);
      fading ||= c.globalAlpha < 1;
      c.drawImage(picture, i * PATCH, j * PATCH, PATCH + 0.5, PATCH + 0.5);
    }
    c.globalAlpha = 1;
    c.strokeStyle = "#ffffff1f";
    c.lineWidth = 1 / scale;
    c.beginPath();
    for (let x = 0; x < w / scale; x += PATCH) {
      c.moveTo(x, 0);
      c.lineTo(x, h / scale);
    }
    for (let y = 0; y < h / scale; y += PATCH) {
      c.moveTo(0, y);
      c.lineTo(w / scale, y);
    }
    c.stroke();
    // A path is white until the friend knows it, and gold after that.
    const wide = Math.max(4, 3 / scale);
    for (const [key, bits] of cut) {
      const [i, j] = key.split(",").map(Number);
      const has = known.get(key);
      for (let n = 0; n < CELLS * CELLS; n++) {
        if (!(bits[n >> 3] & (1 << (n & 7)))) continue;
        c.fillStyle = has && has[n >> 3] & (1 << (n & 7)) ? "#f3c969" : "#ffffff";
        c.fillRect(i * PATCH + (n % CELLS) * 2, j * PATCH + Math.floor(n / CELLS) * 2, wide, wide);
      }
    }
    const r = 9 / scale;
    c.font = `700 ${17 / scale}px Verdana, sans-serif`;
    c.textAlign = "center";
    for (const [p, name, colour] of [
      [friend, "Friend", "#ff9a84"],
      [you, "You", "#9fd0ff"],
    ]) {
      c.fillStyle = colour;
      c.strokeStyle = "#0b1428";
      c.lineWidth = 4 / scale;
      c.beginPath();
      c.arc(p.x, p.y, r, 0, 7);
      c.stroke();
      c.fill();
      c.strokeText(name, p.x, p.y - r * 1.7);
      c.fillText(name, p.x, p.y - r * 1.7);
    }
    return fading;
  }
  /** One step for somebody who is on their way. False: they are there. */
  function walk(p, seconds, isCutting) {
    let left = SPEED * seconds;
    while (left > 0 && p.way.length > 0) {
      const [x, y] = p.way[0];
      const far = Math.hypot(x - p.x, y - p.y);
      const step = Math.min(2, left, far);
      if (far < 0.5) {
        p.way.shift();
        continue;
      }
      // Nobody walks dead straight through a jungle.
      const sway = Math.sin((p.x + p.y) / 31) * 0.5 * Math.min(1, far / 60);
      const dir = Math.atan2(y - p.y, x - p.x) + sway;
      p.x += Math.cos(dir) * step;
      p.y += Math.sin(dir) * step;
      left -= step;
      if (isCutting && !isWet(p.x, p.y)) cutAt(p.x, p.y);
    }
    return p.way.length > 0;
  }
  function frame(now) {
    const seconds = Math.min(0.05, (now - last) / 1000);
    last = now;
    const moves = [walk(you, seconds, true), walk(friend, seconds, false)].some(Boolean);
    for (const key of [...host.keys()]) {
      const [i, j] = key.split(",").map(Number);
      if (gap(you, i, j) > DROP && gap(friend, i, j) > DROP) host.delete(key);
    }
    // At most two at a time, as in the plan.
    let found = null;
    for (let k = 0; k < 2; k++) {
      found = wanted();
      if (found) host.set(`${found.i},${found.j}`, { at: now, picture: paint(found.i, found.j) });
    }
    if (now > nextHear) {
      nextHear = now + 400;
      hear();
    }
    const fading = draw(now);
    tell();
    isRunning = moves || found !== null || fading;
    if (isRunning) requestAnimationFrame(frame);
    else hear();
  }
  function go() {
    if (isRunning) return;
    isRunning = true;
    last = performance.now();
    requestAnimationFrame(frame);
  }
  const wide = () => size[0] / scale;
  const high = () => size[1] / scale;
  function begin() {
    for (const all of [host, cut, known]) all.clear();
    [sent, felled] = [0, 0];
    you = { x: wide() * 0.1, y: high() * 0.8, way: [] };
    friend = { x: wide() * 0.9, y: high() * 0.2, way: [] };
    go();
  }
  function fit() {
    const dense = Math.min(2, devicePixelRatio || 1);
    size = [Math.round(canvas.clientWidth * dense), Math.round(canvas.clientHeight * dense)];
    [canvas.width, canvas.height] = size;
    // About twenty pieces from left to right, and on a phone fourteen.
    scale = size[0] / (PATCH * (canvas.clientWidth < 600 ? 14 : 20));
    begin();
  }
  byId("f-walk").onclick = () => {
    you.way = [
      [wide() * 0.3, high() * 0.5],
      [wide() * 0.5, high() * 0.75],
      [friend.x - 40, friend.y + 30],
    ];
    go();
  };
  byId("f-visit").onclick = () => {
    friend.way = [
      [wide() * 0.45, high() * 0.6],
      [wide() * 0.14, high() * 0.72],
    ];
    go();
  };
  byId("f-apart").onclick = () => {
    you.way = [[wide() * 0.08, high() * 0.9]];
    friend.way = [[wide() * 0.94, high() * 0.1]];
    go();
  };
  byId("f-again").onclick = begin;
  canvas.addEventListener("click", (e) => {
    const box = canvas.getBoundingClientRect();
    you.way = [
      [
        ((e.clientX - box.left) / box.width) * wide(),
        ((e.clientY - box.top) / box.height) * high(),
      ],
    ];
    go();
  });
  const STEPS = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
  canvas.addEventListener("keydown", (e) => {
    const step = STEPS[e.key];
    if (!step) return;
    e.preventDefault();
    const within = (v, most) => Math.max(20, Math.min(most - 20, v));
    you.way = [[within(you.x + step[0] * 90, wide()), within(you.y + step[1] * 90, high())]];
    go();
  });
  let before = 0;
  new ResizeObserver(() => {
    // The bar of a phone comes and goes while you scroll. That is no reason to begin again.
    if (canvas.clientWidth === before) return;
    before = canvas.clientWidth;
    fit();
  }).observe(canvas);
})();
