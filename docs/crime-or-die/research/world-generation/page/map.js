/**
 * The map on the page: drag, pinch and zoom over the world of `world.js`. It asks for tiles the way a street map on the web does: first a
 * rough one of the whole view, then sharper ones, and only of what is on the screen.
 */
(() => {
  const { World, PATCH, GIANTS, TREES } = WORLD;
  /** Metres along the smallest tile. Every next level is twice as wide. */
  const SMALLEST = 128;
  const LEVELS = 16;
  /** Samples of the ground along one tile, and pixels when plants are drawn on it. */
  const [SAMPLES, PIXELS] = [128, 256];
  /** Tiles that stay in memory. The one that was not used for the longest time goes. */
  const KEEP = 500;
  /** Milliseconds of one picture for new tiles. */
  const BUDGET = 9;
  /** Metres that fit on the screen from left to right, at least and at most. */
  const [CLOSE, FAR] = [70, 2_600_000];
  /** Kilometres from side to side of the world that the game has today, all islands together. */
  const TODAY = 10.3;
  /** From which level on which part of the plants is drawn: all of them, the trees, only the giants. */
  const partAt = (level) => (level <= 1 ? 1 : level <= 3 ? TREES : level === 4 ? GIANTS : 0);

  const byId = (id) => document.getElementById(id);
  const canvas = byId("world");
  const c = canvas.getContext("2d");
  const still = matchMedia("(prefers-reduced-motion: reduce)");

  let world = new World(4821);
  /** Metres: the middle of the view, and how wide it is. */
  let view = { x: 393_216, y: 131_072, wide: 290_000 };
  let tiles = new Map();
  let times = [];
  let asked = false;
  let trip = null;

  const ROOFS = ["#b9a99a", "#8f8797", "#a66a58", "#c7c0b4", "#77808f", "#d2b27a"];
  /** One tile: the ground in few samples, and the houses and plants on top of it. */
  function make(level, i, j) {
    const side = SMALLEST * 2 ** level;
    const [x0, y0] = [i * side, j * side];
    const ground = new OffscreenCanvas(SAMPLES, SAMPLES);
    ground
      .getContext("2d")
      .putImageData(new ImageData(world.colours(x0, y0, side, SAMPLES), SAMPLES), 0, 0);
    const part = partAt(level);
    if (part === 0) return ground;
    const out = new OffscreenCanvas(PIXELS, PIXELS);
    const g = out.getContext("2d");
    g.drawImage(ground, 0, 0, PIXELS, PIXELS);
    const k = PIXELS / side;
    const many = side / PATCH;
    const all = [];
    for (let a = -1; a <= many; a++) {
      for (let b = -1; b <= many; b++) {
        // A crown hangs over the edge of its patch. So the patches round it count too, but only with their trees.
        const isOutside = a < 0 || b < 0 || a === many || b === many;
        const own = world.plants(
          i * many + a,
          j * many + b,
          isOutside ? Math.min(part, TREES) : part,
        );
        for (let n = 0; n < own.length; n += 5) all.push(own.subarray(n, n + 5));
      }
    }
    // From further away the blocks of a town are enough.
    for (const [x, y, w, d, dice] of level <= 2 ? world.houses(x0, y0, side) : []) {
      const [px, py] = [(x - w / 2 - x0) * k, (y - d / 2 - y0) * k];
      g.fillStyle = "#00000055";
      g.fillRect(px + 3 * k, py + 3 * k, w * k, d * k);
      g.fillStyle = ROOFS[Math.floor(dice * ROOFS.length)];
      g.fillRect(px, py, w * k, d * k);
    }
    const isJungle = world.find(x0, y0).land?.theme === "jungle";
    // The low ones first, and by their place, so the tile beside it stacks them the same way.
    all.sort((p, q) => p[2] - q[2] || p[0] - q[0]);
    for (const [x, y, r, dice, hue] of all) {
      const [px, py, pr] = [(x - x0) * k, (y - y0) * k, Math.max(0.6, r * k)];
      const isBloom = isJungle && r > 9 && dice > 0.86;
      const [h, s, l] = isBloom
        ? [dice > 0.93 ? 48 : 292, 62, 52]
        : [hue + (dice - 0.5) * 26, 36, 21 + dice * 13];
      g.fillStyle = `hsl(${h} ${s}% ${l * 0.66}%)`;
      g.beginPath();
      g.arc(px, py, pr, 0, 7);
      g.fill();
      if (pr < 1.5) continue;
      g.fillStyle = `hsl(${h} ${s}% ${l}%)`;
      g.beginPath();
      g.arc(px - pr * 0.16, py - pr * 0.18, pr * 0.72, 0, 7);
      g.fill();
    }
    return out;
  }

  const keyOf = (level, i, j) => `${level} ${i} ${j}`;
  function get(level, i, j) {
    const key = keyOf(level, i, j);
    const tile = tiles.get(key);
    if (!tile) return null;
    // To the end of the row: it was just used.
    tiles.delete(key);
    tiles.set(key, tile);
    return tile;
  }
  function add(level, i, j) {
    const start = performance.now();
    tiles.set(keyOf(level, i, j), make(level, i, j));
    times.push(performance.now() - start);
    if (times.length > 200) times.shift();
    made++;
    if (tiles.size > KEEP) tiles.delete(tiles.keys().next().value);
  }
  let made = 0;

  /** The tiles of one level that are in view, the ones in the middle first. */
  function inView(level, high) {
    const side = SMALLEST * 2 ** level;
    const [x0, y0] = [view.x - view.wide / 2, view.y - high / 2];
    const out = [];
    for (let i = Math.floor(x0 / side); i * side < x0 + view.wide; i++) {
      for (let j = Math.floor(y0 / side); j * side < y0 + high; j++) {
        const off = Math.abs((i + 0.5) * side - view.x) + Math.abs((j + 0.5) * side - view.y);
        out.push({ i, j, off });
      }
    }
    return out.sort((a, b) => a.off - b.off);
  }

  function draw(now) {
    asked = false;
    const [w, h] = [canvas.clientWidth, canvas.clientHeight];
    if (w === 0) return;
    const dense = Math.min(2, devicePixelRatio || 1);
    if (canvas.width !== Math.round(w * dense) || canvas.height !== Math.round(h * dense)) {
      [canvas.width, canvas.height] = [Math.round(w * dense), Math.round(h * dense)];
    }
    if (trip) travel(now);
    const k = canvas.width / view.wide;
    const high = canvas.height / k;
    // The first level that is sharp enough.
    let level = 0;
    while (level < LEVELS - 1 && SMALLEST * 2 ** (level + 1) * k <= PIXELS * dense * 0.75) level++;
    const until = performance.now() + BUDGET;
    let missing = false;
    for (const up of [Math.min(LEVELS - 1, level + 3), level]) {
      for (const { i, j } of inView(up, high)) {
        if (tiles.has(keyOf(up, i, j))) continue;
        if (performance.now() > until) missing = true;
        else add(up, i, j);
      }
    }
    c.imageSmoothingEnabled = true;
    c.fillStyle = "#142a52";
    c.fillRect(0, 0, canvas.width, canvas.height);
    const side = SMALLEST * 2 ** level;
    const isNet = byId("net").checked;
    for (const { i, j } of inView(level, high)) {
      const px = (v) => Math.round((v - view.x) * k + canvas.width / 2);
      const py = (v) => Math.round((v - view.y) * k + canvas.height / 2);
      const [x, y] = [px(i * side), py(j * side)];
      const [wide, tall] = [px((i + 1) * side) - x, py((j + 1) * side) - y];
      // Not there yet: the same piece out of a rough one.
      for (let up = 0; level + up < LEVELS; up++) {
        const times = 2 ** up;
        const [a, b] = [Math.floor(i / times), Math.floor(j / times)];
        const tile = get(level + up, a, b);
        if (!tile) continue;
        const size = tile.width / times;
        const from = [(i - a * times) * size, (j - b * times) * size];
        c.drawImage(tile, ...from, size, size, x, y, wide, tall);
        if (isNet) net(x, y, wide, tall, up);
        break;
      }
    }
    today(k, dense);
    say(level);
    if (missing || trip) ask();
  }
  /** The world that the game has now, as big as it would be here. */
  function today(k, dense) {
    const size = TODAY * 1000 * k;
    if (size > canvas.width * 0.8) return;
    const [x, y] = [12 * dense, canvas.height - 12 * dense - size];
    c.fillStyle = "#f3c96944";
    if (size < canvas.width * 0.2) c.fillRect(x, y, size, size);
    c.strokeStyle = "#f3c969";
    c.lineWidth = 2 * dense;
    c.strokeRect(x, y, size, size);
    c.font = `600 ${14 * dense}px Verdana, sans-serif`;
    c.fillStyle = "#f4f0e4";
    c.shadowColor = "#000";
    c.shadowBlur = 5 * dense;
    c.fillText("The whole world of today", x + size + 8 * dense, canvas.height - 14 * dense);
    c.shadowBlur = 0;
  }
  /** The edge of a tile: yellow when it is sharp, red while it still waits. */
  function net(x, y, wide, tall, up) {
    c.strokeStyle = up === 0 ? "#f3c969" : "#ff8d74";
    c.lineWidth = 2;
    c.strokeRect(x + 1, y + 1, wide - 2, tall - 2);
  }
  const length = (m) =>
    m < 1000
      ? `${Math.round(m)} m`
      : `${(m / 1000).toLocaleString("en", { maximumFractionDigits: m < 20_000 ? 1 : 0 })} km`;
  function say(level) {
    const sorted = [...times].sort((a, b) => a - b);
    const middle = sorted[Math.floor(sorted.length / 2)] ?? 0;
    byId("wide").textContent = length(view.wide);
    byId("tile").textContent = length(SMALLEST * 2 ** level);
    byId("made").textContent = made.toLocaleString("en");
    byId("each").textContent = `${middle.toFixed(1)} ms`;
    const { land } = world.find(view.x, view.y);
    const plan = land && world.known.get(land.key);
    byId("land").textContent = plan ? length(plan.long * 1000) : land ? "…" : "sea";
  }
  function ask() {
    if (asked) return;
    asked = true;
    requestAnimationFrame(draw);
  }

  // --- Going somewhere ---

  const ease = (t) => t * t * (3 - 2 * t);
  function go(to) {
    if (still.matches) {
      view = { ...to };
      trip = null;
    } else trip = { from: { ...view }, to, began: performance.now(), long: 2200 };
    ask();
  }
  function travel(now) {
    const { from, to, began, long } = trip;
    const t = Math.min(1, Math.max(0, now - began) / long);
    // The zoom goes evenly for the eye, and the move follows it, so the goal never leaves the screen.
    const wide = from.wide * (to.wide / from.wide) ** ease(t);
    const s =
      Math.abs(from.wide - to.wide) < 1 ? ease(t) : (from.wide - wide) / (from.wide - to.wide);
    view = { x: from.x + (to.x - from.x) * s, y: from.y + (to.y - from.y) * s, wide };
    if (t === 1) trip = null;
  }
  const planAt = (x, y) => world.plan(world.find(x, y).land);
  const big = () => planAt(393_216, 131_072);
  const farm = () => planAt(16_384, 16_384).place ?? { x: 16_384, y: 16_384, way: 1 };
  /** The highest spot of the big island. */
  const top = () => big().at(big().highs.reduce((a, h, n, all) => (h > all[a] ? n : a), 0));
  const PLACES = {
    all: () => ({ x: 262_144, y: 262_144, wide: 2_000_000 }),
    big: () => ({ x: 393_216, y: 131_072, wide: 290_000 }),
    top: () => ({ x: top()[0], y: top()[1], wide: 46_000 }),
    town: () => ({ x: big().towns[0][0], y: big().towns[0][1], wide: big().towns[0][2] * 4.4 }),
    street: () => {
      const [x, y, r] = big().towns[0];
      return { x: x + r * 0.45, y: y + r * 0.1, wide: 620 };
    },
    land: () => ({ x: 16_384, y: 16_384, wide: 25_000 }),
    farm: () => ({ x: farm().x, y: farm().y, wide: 3600 }),
    trees: () => ({ x: farm().x + farm().way * 1420, y: farm().y - 300, wide: 210 }),
  };
  for (const button of document.querySelectorAll("[data-go]")) {
    button.addEventListener("click", () => go(PLACES[button.dataset.go]()));
  }
  const forget = () => {
    tiles = new Map();
    times = [];
    made = 0;
    world = new World(world.seed);
    ask();
  };
  byId("forget").addEventListener("click", forget);
  byId("other").addEventListener("click", () => {
    world = new World(Math.floor(Math.random() * 1e9));
    forget();
  });
  byId("net").addEventListener("change", ask);

  // --- Hands ---

  function zoom(times, px, py) {
    trip = null;
    const box = canvas.getBoundingClientRect();
    const wide = Math.min(FAR, Math.max(CLOSE, view.wide * times));
    const [ox, oy] = [px - box.left - box.width / 2, py - box.top - box.height / 2];
    const change = (view.wide - wide) / box.width;
    view = { x: view.x + ox * change, y: view.y + oy * change, wide };
    ask();
  }
  for (const [id, times] of [
    ["in", 0.5],
    ["out", 2],
  ]) {
    byId(id).addEventListener("click", () =>
      go({ ...view, wide: Math.min(FAR, Math.max(CLOSE, view.wide * times)) }),
    );
  }
  const fingers = new Map();
  canvas.addEventListener("pointerdown", (e) => {
    canvas.setPointerCapture(e.pointerId);
    fingers.set(e.pointerId, [e.clientX, e.clientY]);
    trip = null;
  });
  canvas.addEventListener("pointermove", (e) => {
    const old = fingers.get(e.pointerId);
    if (!old) return;
    const other = [...fingers].find(([id]) => id !== e.pointerId)?.[1];
    const metres = view.wide / canvas.clientWidth;
    const share = other ? 0.5 : 1;
    view.x -= (e.clientX - old[0]) * metres * share;
    view.y -= (e.clientY - old[1]) * metres * share;
    if (other) {
      const gap = (p) => Math.hypot(p[0] - other[0], p[1] - other[1]) || 1;
      zoom(
        gap(old) / gap([e.clientX, e.clientY]),
        (e.clientX + other[0]) / 2,
        (e.clientY + other[1]) / 2,
      );
    }
    fingers.set(e.pointerId, [e.clientX, e.clientY]);
    ask();
  });
  for (const name of ["pointerup", "pointercancel"])
    canvas.addEventListener(name, (e) => fingers.delete(e.pointerId));
  canvas.addEventListener(
    "wheel",
    (e) => {
      e.preventDefault();
      zoom(1.0016 ** Math.max(-240, Math.min(240, e.deltaY)), e.clientX, e.clientY);
    },
    { passive: false },
  );
  canvas.addEventListener("keydown", (e) => {
    const step = view.wide * 0.15;
    const moves = {
      ArrowLeft: [-step, 0],
      ArrowRight: [step, 0],
      ArrowUp: [0, -step],
      ArrowDown: [0, step],
    };
    const move = moves[e.key];
    if (move) view = { ...view, x: view.x + move[0], y: view.y + move[1] };
    else if (e.key === "+" || e.key === "=") view.wide = Math.max(CLOSE, view.wide * 0.7);
    else if (e.key === "-") view.wide = Math.min(FAR, view.wide * 1.4);
    else return;
    e.preventDefault();
    trip = null;
    ask();
  });
  new ResizeObserver(ask).observe(canvas);
  ask();
})();
