/**
 * Try-out of a world without an end, for the page of the research. It is not the map maker of the game.
 * Each layer only knows the one above it:
 *   1. the atlas: squares in squares, from 524 km down to 16. Dice say where a land lies, and how big it is.
 *   2. the plan of one land: 176 by 176 spots with heights. Rain runs down over them, and that gives the rivers, the lakes, the towns and
 *      the roads. A land of 300 km has as many spots as one of 10, so it takes as long.
 *   3. a tile: a small piece at one zoom. Made when somebody looks at it, and thrown away after that.
 *   4. the plants on a patch of 128 m, from close by.
 * Every answer follows from the seed and the place alone, so the order in which you look never matters.
 */
// biome-ignore lint/correctness/noUnusedVariables: the page uses it, from a script of its own
const WORLD = (() => {
  /** Metres of the biggest square of the atlas: as wide as 4,096 of the smallest tiles. */
  const ROOT = 524_288;
  /** How often a square is a land, and how often empty sea. Otherwise it falls apart in four. */
  const LAND = [0.16, 0.2, 0.26, 0.32, 0.38, 0.4];
  const SEA = [0.04, 0.08, 0.12, 0.16, 0.24, 0.6];
  /** What lies where the page begins, in every world: by level, column and row. */
  const FIXED = new Map(
    Object.entries({
      ...{ "0,0,0": "split", "1,0,0": "split", "2,0,0": "split", "3,0,0": "split" },
      ...{ "4,0,0": "jungle", "4,1,0": "split", "5,2,0": "city", "1,1,0": "mixed" },
    }),
  );
  /** Per theme: how wet and how warm it is, more or less than usual. A mixed land has all of it. */
  const THEMES = {
    mixed: [0, 0],
    jungle: [1.5, 1],
    desert: [-1.5, 1],
    pine: [0.7, -0.75],
    city: [0.25, 0.1],
  };
  /** Spots along one side of a plan. */
  const N = 176;
  /** Metres of one patch, and how many plants stand on the fullest one. */
  const [PATCH, MANY] = [128, 2400];
  /** The part of the plants that is a giant, and the part that is a high tree or a giant. */
  const [GIANTS, TREES] = [0.006, 0.05];

  function hash(seed, a, b) {
    let h = seed ^ Math.imul(a, 0x27d4eb2d) ^ Math.imul(b, 0x165667b1);
    h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
    h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
    return (h ^ (h >>> 16)) >>> 0;
  }
  const unit = (h) => h / 4294967296;
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const mix = (a, b, t) => a + (b - a) * t;
  /** Smooth noise from -1 to 1, with `cell` metres between its corners. */
  function noise(seed, x, y, cell) {
    const gx = x / cell;
    const gy = y / cell;
    const ix = Math.floor(gx);
    const iy = Math.floor(gy);
    const fx = gx - ix;
    const fy = gy - iy;
    const sx = fx * fx * (3 - 2 * fx);
    const sy = fy * fy * (3 - 2 * fy);
    const a = hash(seed, ix, iy);
    const b = hash(seed, ix + 1, iy);
    const c = hash(seed, ix, iy + 1);
    const d = hash(seed, ix + 1, iy + 1);
    const top = a + (b - a) * sx;
    return ((top + (c + (d - c) * sx - top) * sy) / 4294967296) * 2 - 1;
  }

  // --- Layer 1 and the shape of a land ---

  // Every land is turned its own way, so nothing lies along the sides of its square. These two give a spot in its own directions.
  const along = (land, x, y) => (x - land.x) * land.c + (y - land.y) * land.s;
  const across = (land, x, y) => (y - land.y) * land.c - (x - land.x) * land.s;
  /** Bays and points of the coast: waves with fewer metres than `most`, and more than `least`. */
  function bays(land, a, b, most, least) {
    let [sum, size, cell] = [0, 0.5, land.side / 2.6];
    for (let k = 0; cell > least && cell > 120; k++) {
      if (cell <= most) sum += noise(land.seed + k, a, b, cell) * size;
      size *= 0.56;
      cell *= 0.47;
    }
    return sum;
  }
  /** The same for the ridges of mountains. */
  function ridges(land, a, b, most, least) {
    let [sum, size, cell] = [0, 0.55, land.side / 6];
    for (let k = 0; cell > least && cell > 160; k++) {
      if (cell <= most) {
        const ridge = 1 - Math.abs(noise(land.seed + 50 + k, a, b, cell));
        sum += ridge * ridge * size;
      }
      size *= 0.48;
      cell *= 0.45;
    }
    return sum;
  }
  /** High in the middle of a land, and low at the edge of its square. */
  function middle(land, a, b) {
    const u = (a / land.half) * land.tight;
    const v = (b / land.half) * land.tight * land.thin;
    const edge = (u * u + v * v + Math.sqrt(u * u * u * u + v * v * v * v)) / 2;
    return 0.64 - 1.5 * edge * Math.sqrt(edge);
  }
  const rangeAt = (land, a, b) => noise(land.seed + 40, a, b, land.side / 3.4) * 2.1 + land.rough;
  const wetAt = ({ seed, side, wet }, a, b) =>
    noise(seed + 70, a, b, side / 3.3) * 1.25 + noise(seed + 71, a, b, side / 11) * 0.35 + wet;
  const warmAt = ({ seed, side, warm }, a, b) =>
    noise(seed + 72, a, b, side / 2.4) * 0.9 + warm + 0.35;
  /** Metres above the sea, out of the shape of the land and its mountains there. */
  const highOf = (land, base, range, ridge) =>
    base <= 0
      ? 0
      : base * land.low + ridge * clamp(range, 0, 1) * Math.min(1, base * 3.2) * land.high;

  /** Above 0 is land. `step`: metres from one sample to the next. What is smaller than that is left out. */
  function shape(land, x, y, step) {
    const [a, b] = [along(land, x, y), across(land, x, y)];
    return middle(land, a, b) + bays(land, a, b, Number.POSITIVE_INFINITY, step * 2);
  }
  function height(land, x, y, step, base) {
    if (base <= 0) return 0;
    const [a, b] = [along(land, x, y), across(land, x, y)];
    const range = rangeAt(land, a, b);
    const ridge = range > 0 ? ridges(land, a, b, Number.POSITIVE_INFINITY, step * 2) : 0;
    return highOf(land, base, range, ridge);
  }

  /**
   * All that changes slowly, for one tile. It is worked out on every eighth sample only, and a smooth curve gives what lies in between.
   * From close by that is nearly everything.
   */
  const [EVERY, FIELDS] = [8, 5];
  class Net {
    constructor(land, x0, y0, step, n) {
      this.wide = Math.ceil(n / EVERY) + 4;
      const { wide } = this;
      /** Waves longer than this are in the net. */
      this.split = step * EVERY * 3;
      this.values = new Float64Array(wide * wide * FIELDS);
      this.row = new Float64Array(wide * FIELDS);
      this.got = new Float64Array(FIELDS);
      for (let k = 0; k < wide * wide; k++) {
        const x = x0 + (((k % wide) - 1) * EVERY + 0.5) * step;
        const y = y0 + ((Math.floor(k / wide) - 1) * EVERY + 0.5) * step;
        const [a, b] = [along(land, x, y), across(land, x, y)];
        const range = rangeAt(land, a, b);
        const own = [
          middle(land, a, b) + bays(land, a, b, Number.POSITIVE_INFINITY, this.split),
          range,
          range > -0.3 ? ridges(land, a, b, Number.POSITIVE_INFINITY, this.split) : 0,
          wetAt(land, a, b),
          warmAt(land, a, b),
        ];
        this.values.set(own, k * FIELDS);
      }
    }
    /** First a whole row of samples, and then every sample in it. */
    goTo(j) {
      const { wide, values, row } = this;
      const [at, w] = [Math.floor(j / EVERY), curve((j % EVERY) / EVERY)];
      for (let k = 0; k < wide * FIELDS; k++) {
        const from = at * wide * FIELDS + k;
        const down = wide * FIELDS;
        row[k] =
          values[from] * w[0] +
          values[from + down] * w[1] +
          values[from + down * 2] * w[2] +
          values[from + down * 3] * w[3];
      }
    }
    at(i) {
      const { row, got } = this;
      const [from, w] = [Math.floor(i / EVERY) * FIELDS, curve((i % EVERY) / EVERY)];
      for (let f = 0; f < FIELDS; f++) {
        const k = from + f;
        got[f] =
          row[k] * w[0] +
          row[k + FIELDS] * w[1] +
          row[k + FIELDS * 2] * w[2] +
          row[k + FIELDS * 3] * w[3];
      }
      return got;
    }
  }
  /** How much four values in a row count for a spot between the middle two. */
  const CURVES = Array.from({ length: EVERY }, (_, k) => {
    const t = k / EVERY;
    return [
      ((2 - t) * t - 1) * t * 0.5,
      (t * t * (3 * t - 5) + 2) * 0.5,
      ((4 - 3 * t) * t + 1) * t * 0.5,
      (t - 1) * t * t * 0.5,
    ];
  });
  const curve = (t) => CURVES[Math.round(t * EVERY)];

  class World {
    constructor(seed) {
      this.seed = seed | 0;
      this.squares = new Map();
      this.known = new Map();
      this.last = null;
      /** Only to measure what a `Net` saves. */
      this.nets = true;
      /** How many plans were made, and how long all of them took, in ms. */
      this.plans = 0;
      this.planMs = 0;
    }

    /** The square with this spot that does not fall apart any further. Its `land` is null when it is empty sea. */
    find(x, y) {
      const l = this.last;
      if (l && x >= l.x0 && y >= l.y0 && x < l.x0 + l.side && y < l.y0 + l.side) return l;
      let side = ROOT;
      for (let level = 0; ; level++) {
        const [i, j] = [Math.floor(x / side), Math.floor(y / side)];
        const own = this.square(level, i, j, side);
        if (!own.split) {
          this.last = own;
          return own;
        }
        side /= 2;
      }
    }
    square(level, i, j, side) {
      const key = ((i + 1_048_576) * 2_097_152 + j + 1_048_576) * 8 + level;
      const old = this.squares.get(key);
      if (old) return old;
      const seed = hash(this.seed + level * 7, i, j) | 0;
      const roll = unit(hash(seed, 1, 1));
      const sure = FIXED.get(`${level},${i},${j}`);
      const isLand = sure ? sure !== "split" : roll < LAND[level];
      const isSea = !sure && !isLand && roll < LAND[level] + SEA[level];
      const split = !isLand && !isSea && level < 5;
      const made = { x0: i * side, y0: j * side, side, split, land: null };
      if (isLand) {
        const dice = unit(hash(seed, 2, 2));
        const small = dice < 0.3 ? "jungle" : dice < 0.5 ? "desert" : dice < 0.75 ? "pine" : "city";
        const theme = sure ?? (level < 3 ? "mixed" : small);
        const km = side / 1000;
        const turned = unit(hash(seed, 3, 3)) * Math.PI;
        // Not every land fills its square, and who is smaller lies somewhere in it. So nobody sees the squares.
        const tight = sure ? 1.02 : 1.02 + unit(hash(seed, 5, 5)) * (level < 3 ? 0.3 : 0.6);
        const room = (1 - 1.02 / tight) * side;
        const at = (n, k) => (n + 0.5) * side + (unit(hash(seed, 6, k)) - 0.5) * room;
        made.land = {
          ...{ c: Math.cos(turned), s: Math.sin(turned) },
          thin: 1 + unit(hash(seed, 4, 4)) ** 2 * 0.9,
          ...{ key, seed, theme, side, half: side / 2, x: at(i, 1), y: at(j, 2) },
          tight: theme === "jungle" && sure ? 1.66 : tight,
          isFirst: sure === "jungle",
          low: 30 + km * 0.9,
          high: Math.min(3400, 130 + km * 9),
          rough: theme === "jungle" ? -0.35 : 0,
          wet: THEMES[theme][0],
          warm: THEMES[theme][1],
        };
      }
      this.squares.set(key, made);
      return made;
    }

    // --- Layer 2 ---

    plan(land) {
      const old = this.known.get(land.key);
      if (old) return old;
      const start = performance.now();
      const made = new Plan(land);
      this.known.set(land.key, made);
      this.plans++;
      this.planMs += performance.now() - start;
      return made;
    }

    // --- Layer 3 ---

    /** The ground of a square piece of the world, `n` by `n` samples as RGBA. */
    colours(x0, y0, side, n) {
      const out = new Uint8ClampedArray(n * n * 4);
      const step = side / n;
      const first = this.find(x0, y0);
      const isOne = first.side >= side;
      if (isOne && !first.land) {
        for (let k = 0; k < n * n; k++) paint(out, k, 20, 42, 82);
        return out;
      }
      // One sample more on two sides, for how steep it is.
      const wide = n + 1;
      const bases = new Float64Array(wide * wide);
      const highs = new Float64Array(wide * wide);
      const lands = isOne ? null : new Array(wide * wide);
      const net = isOne && this.nets ? new Net(first.land, x0, y0, step, n) : null;
      for (let j = 0; j < wide; j++) {
        net?.goTo(j);
        for (let i = 0; i < wide; i++) {
          const [x, y] = [x0 + (i + 0.5) * step, y0 + (j + 0.5) * step];
          const k = j * wide + i;
          if (net) {
            const { land } = first;
            const [low, range, ridge] = net.at(i);
            const [a, b] = [along(land, x, y), across(land, x, y)];
            bases[k] = low + bays(land, a, b, net.split, step * 2);
            const more = range > 0 && bases[k] > 0 ? ridges(land, a, b, net.split, step * 2) : 0;
            highs[k] = highOf(land, bases[k], range, ridge + more);
            continue;
          }
          const land = isOne ? first.land : this.find(x, y).land;
          if (lands) lands[k] = land;
          bases[k] = land ? shape(land, x, y, step) : -1;
          highs[k] = land ? height(land, x, y, step, bases[k]) : 0;
        }
      }
      // Mountains look flat from far away, so there they get more shade.
      const shade = 1.5 * (Math.max(step, 8) / 30) ** 0.62;
      const spot = new Spot();
      for (let j = 0; j < n; j++) {
        net?.goTo(j);
        for (let i = 0; i < n; i++) {
          const k = j * wide + i;
          const land = lands ? lands[k] : first.land;
          const base = bases[k];
          // Another land beside it says nothing about the coast of this one.
          const dx = lands && lands[k + 1] !== land ? 0 : bases[k + 1] - base;
          const dy = lands && lands[k + wide] !== land ? 0 : bases[k + wide] - base;
          // How far the coast is: the shape goes to 0 there, and this is how fast.
          const off = (base / (Math.sqrt(dx * dx + dy * dy) + 1e-9)) * step;
          const to = j * n + i;
          if (!land || base <= 0) {
            const t = clamp(1 + off / Math.max(320, step * 1.6), 0, 1) ** 2;
            paint(out, to, 20 + 26 * t, 42 + 64 * t, 82 + 44 * t);
            continue;
          }
          const [x, y] = [x0 + (i + 0.5) * step, y0 + (j + 0.5) * step];
          const high = highs[k];
          const got = net?.at(i);
          this.look(spot, land, x, y, step, high, off, got?.[3], got?.[4]);
          const slope = ((high - highs[k + 1]) * 0.8 + (high - highs[k + wide]) * 0.6) / step;
          const light = spot.flat ? 1 : clamp(1 - slope * shade, 0.58, 1.34);
          paint(out, to, spot.r * light, spot.g * light, spot.b * light);
        }
      }
      return out;
    }
    /** What lies on one spot of a land, and its colour. `wet`, `warm`: when somebody knows those already. */
    look(spot, land, x, y, step, high, off, wet, warm) {
      spot.flat = false;
      spot.wild = false;
      if (off < Math.max(46, step * 0.75)) return spot.set(214, 194, 142);
      const isPlanned = step < land.side / 90;
      if (isPlanned) {
        const plan = this.plan(land);
        if (plan.place && inPlace(plan.place, x, y)) return field(spot, plan.place, x, y, step);
        if (plan.isRiver(x, y, step)) {
          spot.flat = true;
          return land.theme === "jungle" ? spot.set(122, 98, 62) : spot.set(50, 98, 142);
        }
        if (plan.isLake(x, y)) {
          spot.flat = true;
          return land.theme === "jungle" ? spot.set(52, 82, 84) : spot.set(46, 92, 134);
        }
        const near = plan.town(x, y);
        if (near < 1) return street(spot, x, y, step, near);
        if (plan.onRoad(x, y, step)) {
          spot.flat = true;
          return spot.set(222, 206, 166);
        }
        if (near < 3.1 && high < land.high * 0.3 && acre(spot, land, x, y, step, near)) return spot;
      }
      const [a, b] = [along(land, x, y), across(land, x, y)];
      wild(spot, land, x, y, step, high, wet ?? wetAt(land, a, b), warm ?? warmAt(land, a, b));
      return spot;
    }

    // --- Layer 4 ---

    /**
     * The plants of one patch: x, y, radius, dice and hue of each. Nothing of it is stored. The biggest come first, so from further away
     * you only ask for those: `part` of all.
     */
    plants(i, j, part = 1) {
      const [x0, y0] = [i * PATCH, j * PATCH];
      const { land } = this.find(x0 + 1, y0 + 1);
      if (!land) return new Float32Array(0);
      // The slow questions are asked on a rough net of 16 by 16, and not for every plant.
      const net = 16;
      const step = PATCH / net;
      const [thick, hues] = [new Float32Array(net * net), new Float32Array(net * net)];
      const spot = new Spot();
      for (let k = 0; k < net * net; k++) {
        const [x, y] = [x0 + ((k % net) + 0.5) * step, y0 + (Math.floor(k / net) + 0.5) * step];
        const base = shape(land, x, y, step);
        const more = shape(land, x + step, y, step) - base;
        const off = (base / (Math.abs(more) * 1.4 + 1e-9)) * step;
        if (base <= 0) continue;
        this.look(spot, land, x, y, step, height(land, x, y, step, base), off);
        if (!spot.wild) continue;
        thick[k] = spot.thick;
        hues[k] = spot.hue;
      }
      const count = Math.round(MANY * part);
      const out = new Float32Array(count * 5);
      let n = 0;
      const own = hash(land.seed, i, j);
      for (let k = 0; k < count; k++) {
        const h = hash(own, k, 3);
        const [a, b] = [(h & 0xffff) / 65536, (h >>> 16) / 65536];
        const at = Math.floor(b * net) * net + Math.floor(a * net);
        const dice = unit(hash(own, k, 5));
        if (dice >= thick[at]) continue;
        const again = unit(hash(own, k, 7));
        const isBig = k < MANY * TREES;
        out[n] = x0 + a * PATCH;
        out[n + 1] = y0 + b * PATCH;
        out[n + 2] = k < MANY * GIANTS ? 9 + again * 5 : isBig ? 4 + again * 4 : 0.7 + again * 1.6;
        out[n + 3] = again;
        out[n + 4] = hues[at];
        n += 5;
      }
      return out.subarray(0, n);
    }
    /** The houses of a town in a square piece: x, y, wide, deep and dice of each. */
    houses(x0, y0, side) {
      const { land } = this.find(x0 + 1, y0 + 1);
      const out = [];
      if (!land) return out;
      const plan = this.plan(land);
      for (let i = Math.floor(x0 / BLOCK.wide) - 1; i * BLOCK.wide < x0 + side; i++) {
        for (let j = Math.floor(y0 / BLOCK.deep) - 1; j * BLOCK.deep < y0 + side; j++) {
          const [cx, cy] = [(i + 0.5) * BLOCK.wide, (j + 0.5) * BLOCK.deep];
          const near = plan.town(cx, cy);
          if (near >= 0.97 || plan.near(plan.lists, cx, cy, 0.34, 20) < 40) continue;
          for (let k = 0; k < 8; k++) {
            const h = hash(land.seed + k, i, j);
            if ((h & 15) < 2) continue;
            const [a, b] = [k % 4, k >> 2];
            const [w, d] = [13 + (h & 7) * 0.7, 15 + ((h >> 3) & 7)];
            const x = i * BLOCK.wide + BLOCK.road + 11 + a * 20;
            out.push([x, j * BLOCK.deep + BLOCK.road + 14 + b * 26, w, d, unit(h)]);
          }
        }
      }
      return out;
    }
  }
  const BLOCK = { wide: 96, deep: 72, road: 12 };

  /** What `look` says about a spot. One for a whole tile, so no memory is asked for each sample. */
  class Spot {
    r = 0;
    g = 0;
    b = 0;
    /** No hill shade: water, a road, a street. */
    flat = false;
    /** Something may grow here, how full it is from 0 to 1, and in which hue. */
    wild = false;
    thick = 0;
    hue = 110;
    set(r, g, b) {
      this.r = r;
      this.g = g;
      this.b = b;
      return this;
    }
  }
  function paint(out, k, r, g, b) {
    out[k * 4] = r;
    out[k * 4 + 1] = g;
    out[k * 4 + 2] = b;
    out[k * 4 + 3] = 255;
  }
  /** From dry to wet, and the same for a cold land. */
  const [DRY, GRASS, WET] = [
    [208, 176, 116],
    [132, 150, 78],
    [44, 104, 52],
  ];
  const [TUNDRA, PINE, ROCK, SNOW] = [
    [146, 148, 124],
    [70, 106, 86],
    [128, 118, 108],
    [236, 240, 246],
  ];
  function wild(spot, land, x, y, step, high, wet, mild) {
    const { seed } = land;
    const up = high / land.high;
    const warm = mild - up * 1.5;
    const w = clamp(wet * 0.5 + 0.5, 0, 1);
    const cold = clamp(0.5 - warm * 1.6, 0, 1);
    // Patches in the green, for who is close enough to see them.
    const patches =
      step < 200 ? 1 + noise(seed + 73, x, y, 900) * 0.16 + noise(seed + 74, x, y, 240) * 0.1 : 1;
    const [a, b, t] = w < 0.5 ? [DRY, GRASS, w * 2] : [GRASS, WET, w * 2 - 1];
    const rock = clamp((up - 0.5) * 5, 0, 1);
    const snow = clamp((up - 0.68) * 6, 0, 1) * clamp(0.6 - warm * 0.5, 0, 1);
    const grain =
      step > 1.2 ? (unit(hash(seed, Math.floor(x / 14), Math.floor(y / 14))) - 0.5) * 16 : 0;
    const of = (k) => {
      const green = mix(mix(a[k], b[k], t), mix(TUNDRA[k], PINE[k], w), cold);
      return mix(mix(green, ROCK[k], rock), SNOW[k], snow) * patches + grain;
    };
    spot.set(of(0), of(1), of(2));
    spot.wild = true;
    spot.thick = clamp(w * w * 1.1 - rock - snow, 0.012, 1);
    spot.hue = mix(mix(74, 116, w), 158, cold);
  }
  /** Blocks with streets, lighter in the middle of the town. */
  function street(spot, x, y, step, near) {
    spot.flat = true;
    const isRoad =
      step < 26 &&
      (x - Math.floor(x / BLOCK.wide) * BLOCK.wide < BLOCK.road ||
        y - Math.floor(y / BLOCK.deep) * BLOCK.deep < BLOCK.road);
    if (isRoad) return spot.set(84, 80, 100);
    const v = 168 - near * 34;
    return spot.set(v, v - 6, v + 14);
  }
  /** Fields round a town, each with a crop of its own. False: here it stays wild. */
  function acre(spot, land, x, y, step, near) {
    const size = 260;
    // From far away single fields only flicker.
    const isFar = step > 130;
    const h = isFar ? 0x7fff : hash(land.seed + 90, Math.floor(x / size), Math.floor(y / size));
    if (!isFar && (h & 255) / 255 < (near - 1) / 2.3) return false;
    if (isFar && near > 2.2) return false;
    const pick = (h >>> 8) & 3;
    if (pick === 0) spot.set(196, 178, 96);
    else if (pick === 1) spot.set(146, 164, 82);
    else if (pick === 2) spot.set(122, 148, 74);
    else spot.set(160, 158, 88);
    return true;
  }
  const inPlace = (p, x, y) => Math.abs(x - p.x) < p.w / 2 && Math.abs(y - p.y) < p.h / 2;
  /** The plantation: plots with strips of forest between them, and rows once you are close enough to see them. */
  function field(spot, p, x, y, step) {
    const wrap = (v, size) => v - Math.floor(v / size) * size;
    const [u, v] = [wrap(x - p.x, 330), wrap(y - p.y, 260)];
    spot.flat = true;
    if (u < 8 || v < 8) return spot.set(150, 116, 76);
    if (u < 22 || v < 22) return spot.set(44, 98, 50);
    return step < 3 && Math.floor(v / 4) % 2 === 0
      ? spot.set(126, 104, 66)
      : spot.set(104, 156, 70);
  }

  /** The lowest first. Made for whole numbers that each come in with a height. */
  class Heap {
    ids = [];
    keys = [];
    push(id, key) {
      const { ids, keys } = this;
      let k = ids.length;
      while (k > 0) {
        const up = (k - 1) >> 1;
        if (keys[up] <= key) break;
        ids[k] = ids[up];
        keys[k] = keys[up];
        k = up;
      }
      ids[k] = id;
      keys[k] = key;
    }
    pop() {
      const { ids, keys } = this;
      const first = ids[0];
      const [id, key] = [ids.pop(), keys.pop()];
      const n = ids.length;
      if (n > 0) {
        let k = 0;
        for (;;) {
          let c = k * 2 + 1;
          if (c >= n) break;
          if (c + 1 < n && keys[c + 1] < keys[c]) c++;
          if (keys[c] >= key) break;
          ids[k] = ids[c];
          keys[k] = keys[c];
          k = c;
        }
        ids[k] = id;
        keys[k] = key;
      }
      return first;
    }
    get size() {
      return this.ids.length;
    }
  }
  const AROUND = [1, -1, N, -N, N + 1, N - 1, 1 - N, -N - 1];
  const isSlant = (k) => k > 3;

  class Plan {
    constructor(land) {
      this.land = land;
      const { side, half } = land;
      this.cell = side / N;
      [this.x0, this.y0] = [land.x - half, land.y - half];
      const all = N * N;
      const highs = new Float32Array(all);
      const isLand = new Uint8Array(all);
      let [count, left, right, top, low] = [0, N, 0, N, 0];
      for (let c = 0; c < all; c++) {
        const [i, j] = [c % N, Math.floor(c / N)];
        const [x, y] = [this.x0 + (i + 0.5) * this.cell, this.y0 + (j + 0.5) * this.cell];
        const base = shape(land, x, y, this.cell);
        if (base <= 0 || i === 0 || j === 0 || i === N - 1 || j === N - 1) continue;
        isLand[c] = 1;
        // A little dice, so a flat piece still has a way down.
        const dice = unit(hash(land.seed + 60, i, j)) * 0.4 + 0.1;
        highs[c] = height(land, x, y, this.cell, base) + dice;
        count++;
        [left, right] = [Math.min(left, i), Math.max(right, i)];
        [top, low] = [Math.min(top, j), Math.max(low, j)];
      }
      /** Kilometres from side to side, the longest way. */
      this.long = (Math.max(right - left, low - top, 0) * this.cell) / 1000;
      this.lists = new Map();
      this.runs = this.drain(highs, isLand, count);
      this.towns = this.settle(highs, isLand, count);
      this.roads = new Map();
      this.connect(highs, isLand);
      this.place = land.isFirst ? this.farm() : null;
    }
    /** The middle of a spot, a bit beside it, so nothing looks like a net. */
    at(c) {
      const h = hash(this.land.seed + 61, c, 0);
      const [i, j] = [c % N, Math.floor(c / N)];
      const [a, b] = [(h & 0xffff) / 65536 - 0.5, (h >>> 16) / 65536 - 0.5];
      return [this.x0 + (i + 0.5 + a * 0.7) * this.cell, this.y0 + (j + 0.5 + b * 0.7) * this.cell];
    }
    /** Water goes up from the sea, always to the lowest spot first. So every spot knows its way down, and no river ends in a hole. */
    drain(highs, isLand, count) {
      const all = N * N;
      const down = new Int32Array(all).fill(-1);
      const level = Float32Array.from(highs);
      const seen = new Uint8Array(all);
      const heap = new Heap();
      for (let c = 0; c < all; c++) {
        if (isLand[c]) continue;
        seen[c] = 1;
        const [i, j] = [c % N, Math.floor(c / N)];
        if (i === 0 || j === 0 || i === N - 1 || j === N - 1) continue;
        if (isLand[c + 1] || isLand[c - 1] || isLand[c + N] || isLand[c - N]) heap.push(c, 0);
      }
      const order = [];
      while (heap.size > 0) {
        const c = heap.pop();
        if (isLand[c]) order.push(c);
        for (const d of AROUND) {
          const to = c + d;
          if (seen[to]) continue;
          seen[to] = 1;
          down[to] = c;
          level[to] = Math.max(level[to], level[c] + 0.001);
          heap.push(to, level[to]);
        }
      }
      // Rain on every spot, and all of it runs down. What comes from above is added first.
      const rain = new Float32Array(all);
      for (let n = order.length - 1; n >= 0; n--) {
        const c = order[n];
        rain[c] += 1;
        if (isLand[down[c]]) rain[down[c]] += rain[c];
      }
      const { side, theme } = this.land;
      const most = order.reduce((a, c) => Math.max(a, rain[c]), 1);
      const least = Math.max(26, count * (theme === "desert" ? 0.02 : 0.0045));
      const widest = 26 + side / 1500;
      let best = -1;
      for (const c of order) {
        if (rain[c] < least) continue;
        const half = Math.max(5, widest * Math.sqrt(rain[c] / most));
        this.add(this.lists, this.at(c), this.at(down[c]), half);
        // Somewhere halfway the biggest river: for a place that wants to lie beside it.
        if (rain[c] > most * 0.35 && rain[c] < most * 0.6 && (best < 0 || rain[c] > rain[best]))
          best = c;
      }
      this.level = level;
      this.highs = highs;
      this.beside = best;
      return rain;
    }
    /** Keeps a piece of a river or a road where somebody close by finds it. */
    add(lists, [ax, ay], [bx, by], half) {
      const more = half + this.cell * 0.5;
      const cell = (v, from) => clamp(Math.floor((v - from) / this.cell), 0, N - 1);
      const [i0, i1] = [Math.min(ax, bx) - more, Math.max(ax, bx) + more];
      const [j0, j1] = [Math.min(ay, by) - more, Math.max(ay, by) + more];
      for (let i = cell(i0, this.x0); i <= cell(i1, this.x0); i++) {
        for (let j = cell(j0, this.y0); j <= cell(j1, this.y0); j++) {
          const list = lists.get(j * N + i);
          if (list) list.push(ax, ay, bx, by, half);
          else lists.set(j * N + i, [ax, ay, bx, by, half]);
        }
      }
    }
    settle(highs, isLand, count) {
      const { land, runs, cell } = this;
      if (land.theme === "jungle") return [];
      const km = land.side / 1000;
      const most = land.theme === "city" ? 2 : clamp(Math.round(km / 20), 1, 20);
      const spots = [];
      for (let c = 0; c < N * N; c += 1 + (hash(land.seed + 62, c, 0) & 7)) {
        if (!isLand[c] || highs[c] > land.high * 0.22 || this.level[c] - highs[c] > 1) continue;
        const atSea = !isLand[c + 2] || !isLand[c - 2] || !isLand[c + N * 2] || !isLand[c - N * 2];
        const river = Math.min(1, runs[c] / (count * 0.02));
        spots.push([unit(hash(land.seed + 63, c, 0)) + (atSea ? 0.5 : 0) + river * 0.6, c]);
      }
      spots.sort((a, b) => b[0] - a[0]);
      const towns = [];
      const { side, theme } = land;
      const biggest =
        theme === "city" ? Math.min(3600, side * 0.13) : Math.min(5600, 900 + side * 0.022);
      for (const [, c] of spots) {
        if (towns.length >= most) break;
        const [x, y] = this.at(c);
        const isClose = ([p, q]) => Math.hypot(p - x, q - y) < Math.max(land.side / 11, cell * 7);
        if (towns.some(isClose)) continue;
        const part = towns.length === 0 ? 1 : 0.28 + 0.4 * unit(hash(land.seed + 64, c, 0));
        towns.push([x, y, biggest * part, c]);
      }
      return towns;
    }
    /** Roads grow out of all towns at once. Where two of them meet, that is the best way between those towns. */
    connect(highs, isLand) {
      const { towns, runs, cell } = this;
      if (towns.length < 2) return;
      const all = N * N;
      const far = new Float32Array(all).fill(Number.POSITIVE_INFINITY);
      const from = new Int32Array(all).fill(-1);
      const of = new Int16Array(all).fill(-1);
      const heap = new Heap();
      towns.forEach(([, , , c], n) => {
        far[c] = 0;
        of[c] = n;
        heap.push(c, 0);
      });
      const links = [];
      const isDone = new Uint8Array(all);
      while (heap.size > 0) {
        const c = heap.pop();
        if (isDone[c]) continue;
        isDone[c] = 1;
        AROUND.forEach((d, k) => {
          const to = c + d;
          if (!isLand[to] || this.level[to] - highs[to] > 1) return;
          const long = isSlant(k) ? Math.SQRT2 : 1;
          const steep = Math.abs(highs[to] - highs[c]) / cell;
          const cost = far[c] + long * (1 + steep * 26 + (runs[to] > 200 ? 1.5 : 0));
          if (isDone[to] && of[to] !== of[c]) links.push([cost + far[to], c, to]);
          if (cost >= far[to]) return;
          far[to] = cost;
          from[to] = c;
          of[to] = of[c];
          heap.push(to, cost);
        });
      }
      links.sort((a, b) => a[0] - b[0]);
      const group = towns.map((_, n) => n);
      const top = (n) => {
        let g = n;
        while (group[g] !== g) g = group[g];
        return g;
      };
      for (const [, a, b] of links) {
        const [p, q] = [top(of[a]), top(of[b])];
        if (p === q) continue;
        group[p] = q;
        this.add(this.roads, this.at(a), this.at(b), 9);
        for (const end of [a, b]) {
          for (let c = end; from[c] >= 0; c = from[c])
            this.add(this.roads, this.at(c), this.at(from[c]), 9);
        }
      }
    }
    /** The plantation lies beside the biggest river. */
    farm() {
      if (this.beside < 0) return null;
      const [x, y] = this.at(this.beside);
      // On the side of the middle of the land, so it never ends up in the sea.
      const way = this.land.x > x ? 1 : -1;
      return { x: x + way * 1250, y: y + 200, w: 2000, h: 1300, way };
    }

    /** Metres to the closest piece in a list, less than 0 on it. Lines bend a bit, in bends that are smaller and smaller. */
    near(lists, x, y, bend, step) {
      const { cell, land } = this;
      // Most spots have nothing in reach, however much it bends.
      const at = Math.floor((y - this.y0) / cell) * N + Math.floor((x - this.x0) / cell);
      if (!lists.has(at)) return 1e9;
      const big = cell * 1.3;
      let [px, py] = [x, y];
      if (step < cell) {
        px += noise(land.seed + 80, x, y, big) * cell * bend;
        py += noise(land.seed + 81, x, y, big) * cell * bend;
      }
      if (step < cell * 0.2 && cell > 300) {
        px += noise(land.seed + 82, x, y, big * 0.3) * cell * bend * 0.3;
        py += noise(land.seed + 83, x, y, big * 0.3) * cell * bend * 0.3;
      }
      const [i, j] = [Math.floor((px - this.x0) / cell), Math.floor((py - this.y0) / cell)];
      const list = lists.get(j * N + i);
      if (!list) return 1e9;
      // A line that is thinner than one sample still shows, as long as it is not much thinner.
      const wide = step * 0.6;
      let least = 1e9;
      for (let k = 0; k < list.length; k += 5) {
        const half = list[k + 4];
        if (half < step * 0.02) continue;
        const [ax, ay] = [list[k], list[k + 1]];
        const [ex, ey] = [list[k + 2] - ax, list[k + 3] - ay];
        const t = clamp(((px - ax) * ex + (py - ay) * ey) / (ex * ex + ey * ey || 1), 0, 1);
        const [qx, qy] = [ax + ex * t - px, ay + ey * t - py];
        least = Math.min(least, Math.sqrt(qx * qx + qy * qy) - Math.max(half, wide));
      }
      return least;
    }
    isRiver(x, y, step) {
      return this.near(this.lists, x, y, 0.34, step) < 0;
    }
    /** Where the water had to rise before it could run on. */
    isLake(x, y) {
      const { cell, land, level, highs } = this;
      const at = (v, from) => clamp((v - from) / cell - 0.5, 0, N - 1.001);
      const [gx, gy] = [at(x, this.x0), at(y, this.y0)];
      const c = Math.floor(gy) * N + Math.floor(gx);
      const deep = (k) => Math.min(30, level[k] - highs[k]);
      const [p, q, r, s] = [deep(c), deep(c + 1), deep(c + N), deep(c + N + 1)];
      if (p < 1 && q < 1 && r < 1 && s < 1) return false;
      const [fx, fy] = [gx - Math.floor(gx), gy - Math.floor(gy)];
      const least = 6 + noise(land.seed + 87, x, y, cell * 0.5) * 5;
      return mix(mix(p, q, fx), mix(r, s, fx), fy) > least;
    }
    onRoad(x, y, step) {
      return step < this.land.side / 380 && this.near(this.roads, x, y, 0.2, step) < 0;
    }
    /** How far out of the middle of the closest town: less than 1 is in it. */
    town(x, y) {
      let least = 99;
      for (const [tx, ty, r] of this.towns) {
        const d = Math.hypot(x - tx, y - ty);
        if (d > r * 4) continue;
        const { seed } = this.land;
        const wave =
          noise(seed + 85, x, y, r * 0.7) * 0.22 + noise(seed + 86, x, y, r * 0.2) * 0.07;
        least = Math.min(least, d / r + wave);
      }
      return least;
    }
  }
  return { World, ROOT, PATCH, GIANTS, TREES };
})();
